import { createHash } from "node:crypto";
import {
  findLabel,
  cropSchema,
  isFindingForCrop,
  legacyFindingFor,
  maxPhotoBytes,
  normalizeFinding,
  reportInput,
  type Account,
  type Position,
  type Report,
  type Page,
  type ReviewCorrection,
  type ReviewEntry,
  type ReviewInput,
} from "@/lib/domain";
import { Prisma } from "../../generated/prisma/client";
import { db, transaction, type DatabaseTransaction } from "./db";
import { readBoundedBody, RequestError } from "./http";
import { verifyPredictionProof } from "./plant-ai";
import { bumpRevision, recomputeRadar } from "./radar";
import { normalizeReportPhoto } from "./report-photo";
import { dashboardPageSize } from "@/lib/pagination";

const reportColumns = Prisma.sql`r.id, ST_X(r.geom) AS longitude, ST_Y(r.geom) AS latitude,
  r.observed_at AS "observedAt", r.crop::text AS crop, r.finding::text, r.ai_prediction AS "aiPrediction", r.notes, r.status::text, r.severity::text,
  r.review_note AS "reviewNote", r.review_revision AS "reviewRevision",
  d.id AS "districtId", d.name AS "districtName"`;

export async function locateDistrict(client: DatabaseTransaction, point: Position) {
  const [district] = await client.$queryRaw<{ id: string; name: string }[]>`
    SELECT id, name FROM districts
    WHERE ST_Covers(geom, ST_SetSRID(ST_MakePoint(${point.longitude}, ${point.latitude}), 4326))
    ORDER BY id LIMIT 1
  `;
  if (!district) throw new RequestError(422, "Pilih lokasi di wilayah uji Karawang.");
  return district;
}

export async function listReports(account: Account, params: URLSearchParams, staff: boolean) {
  const status = params.get("status");
  const finding = params.get("finding");
  const crop = params.get("crop");
  const page = Number(params.get("page") ?? "0");
  if (
    !Number.isInteger(page) ||
    page < 0 ||
    page > 10000 ||
    (status && !["pending", "verified", "rejected"].includes(status)) ||
    (finding && !findLabel.safeParse(finding).success) ||
    (crop && !cropSchema.safeParse(crop).success)
  ) {
    throw new RequestError(422, "Filter laporan tidak valid.");
  }
  const reportsPerPage = dashboardPageSize;
  const database = db();
  const ownerId = staff ? null : account.id;
  const canonicalFinding = finding ? normalizeFinding(findLabel.parse(finding)) : null;
  const totalPromise = database.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total
      FROM reports r
      WHERE (${ownerId}::text IS NULL OR r.owner_id = ${ownerId})
        AND (${status || null}::report_status IS NULL OR r.status = ${status || null}::report_status)
        AND (${canonicalFinding}::finding IS NULL OR r.finding = ${canonicalFinding}::finding)
        AND (${crop || null}::crop IS NULL OR r.crop = ${crop || null}::crop)
    `
    .then((rows) => rows[0]?.total)
    .catch(() => undefined);
  const [rows, total] = await Promise.all([
    database.$queryRaw<Report[]>`
      SELECT ${reportColumns}
      FROM reports r JOIN districts d ON d.id = r.district_id
      WHERE (${ownerId}::text IS NULL OR r.owner_id = ${ownerId})
        AND (${status || null}::report_status IS NULL OR r.status = ${status || null}::report_status)
        AND (${canonicalFinding}::finding IS NULL OR r.finding = ${canonicalFinding}::finding)
        AND (${crop || null}::crop IS NULL OR r.crop = ${crop || null}::crop)
      ORDER BY r.submitted_at DESC, r.id DESC
      LIMIT ${reportsPerPage + 1} OFFSET ${page * reportsPerPage}
    `,
    totalPromise,
  ]);
  return {
    reports: rows.slice(0, reportsPerPage),
    hasMore: rows.length > reportsPerPage,
    totalPages: total === undefined ? undefined : Math.ceil(Number(total) / reportsPerPage),
    ...(staff && total !== undefined ? { totalReports: Number(total) } : {}),
  };
}

export async function findOfficerReport(id: string) {
  const [report] = await db().$queryRaw<(Omit<Report, "observedAt"> & { observedAt: Date })[]>`
    SELECT ${reportColumns}
    FROM reports r JOIN districts d ON d.id = r.district_id
    WHERE r.id = ${id}::uuid
  `;
  return report ? { ...report, observedAt: report.observedAt.toISOString() } : undefined;
}

export async function createReport(request: Request, owner: Account) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxPhotoBytes + 20_000) throw new RequestError(413, "Ukuran foto terlalu besar.");

  if (!request.body || !request.headers.get("content-type")?.startsWith("multipart/form-data;")) {
    throw new RequestError(422, "Sertakan data laporan dan foto.");
  }
  const body = await readBoundedBody(request.body, maxPhotoBytes + 20_000, "Ukuran foto terlalu besar.");
  const form = await new Response(body, { headers: request.headers }).formData().catch(() => null);
  if (!form) throw new RequestError(422, "Sertakan data laporan dan foto.");
  const payload = form.get("report");
  const photo = form.get("photo");
  if (typeof payload !== "string" || !(photo instanceof File) || !photo.size || photo.size > maxPhotoBytes) {
    throw new RequestError(422, "Sertakan data laporan dan foto yang valid.");
  }
  const parsedInput = reportInput.parse(JSON.parse(payload));
  const input = { ...parsedInput, finding: normalizeFinding(parsedInput.finding) };
  if (!isFindingForCrop(input.crop, input.finding))
    throw new RequestError(422, "Temuan tidak sesuai dengan komoditas.");
  if (Date.parse(input.observedAt) > Date.now()) {
    throw new RequestError(422, "Waktu pengamatan tidak boleh berada di masa depan.");
  }
  const image = Buffer.from(await photo.arrayBuffer());
  const legacyInput = {
    longitude: input.longitude,
    latitude: input.latitude,
    id: input.id,
    observedAt: input.observedAt,
    finding: legacyFindingFor(input.finding),
    notes: input.notes,
  };
  const digest = createHash("sha256").update(JSON.stringify(input)).update(image).digest("hex");
  const legacyDigest = createHash("sha256").update(JSON.stringify(legacyInput)).update(image).digest("hex");
  const jpeg = await normalizeReportPhoto(image);
  const aiProof = form.get("aiProof");
  const aiPrediction = typeof aiProof === "string" ? verifyPredictionProof(aiProof, image, owner.id) : null;

  return transaction(async (client) => {
    const district = await locateDistrict(client, input);
    const [saved] = await client.$queryRaw<{ id: string }[]>`
      INSERT INTO reports (client_id, owner_id, payload_digest, district_id, geom, observed_at, crop, finding, ai_prediction, notes)
      VALUES (${input.id}::uuid, ${owner.id}, ${digest}, ${district.id},
        ST_SetSRID(ST_MakePoint(${input.longitude}, ${input.latitude}), 4326),
        ${input.observedAt}::timestamptz, ${input.crop}::crop, ${input.finding}::finding,
        ${aiPrediction ? JSON.stringify(aiPrediction) : null}::jsonb, ${input.notes})
      ON CONFLICT (owner_id, client_id) DO NOTHING RETURNING id
    `;
    if (saved) {
      await client.reportPhoto.create({ data: { reportId: saved.id, image: jpeg } });
      await bumpRevision(client);
      return { id: saved.id, created: true };
    }
    const existing = await client.report.findUniqueOrThrow({
      where: { ownerId_clientId: { ownerId: owner.id, clientId: input.id } },
      select: { id: true, payloadDigest: true },
    });
    if (existing.payloadDigest !== digest && existing.payloadDigest !== legacyDigest)
      throw new RequestError(409, "ID laporan sudah digunakan.");
    return { id: existing.id, created: false };
  });
}

export async function reportPhoto(account: Account, id: string) {
  const row = await db().reportPhoto.findUnique({
    where: { reportId: id, report: account.role === "officer" ? undefined : { ownerId: account.id } },
    select: { image: true },
  });
  if (!row) throw new RequestError(404, "Foto tidak ditemukan.");
  return new Response(new Uint8Array(row.image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function listReportReviews(id: string, page: number): Promise<Page<ReviewEntry>> {
  const database = db();
  const [rows, total] = await Promise.all([
    database.$queryRaw<ReviewEntry[]>`
      SELECT h.revision AS "reviewRevision", h.status::text, h.crop::text AS crop, h.finding::text, h.severity::text, h.note AS "reviewNote",
        h.reason, u.name AS reviewer, h.recorded_at AS "recordedAt"
      FROM report_review_history h LEFT JOIN "user" u ON u.id = h.reviewer_id
      WHERE h.report_id = ${id}::uuid ORDER BY h.revision DESC
        LIMIT ${dashboardPageSize + 1} OFFSET ${page * dashboardPageSize}
    `,
    database.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total FROM report_review_history WHERE report_id = ${id}::uuid
    `,
  ]);
  return {
    entries: rows.slice(0, dashboardPageSize),
    hasMore: rows.length > dashboardPageSize,
    totalPages: Math.ceil(Number(total[0]?.total ?? 0) / dashboardPageSize),
  };
}

export async function reviewReport(id: string, reviewer: Account, review: ReviewInput | ReviewCorrection) {
  const verified =
    review.status === "verified" ? { crop: review.crop, finding: normalizeFinding(review.finding) } : null;
  if (verified && !isFindingForCrop(verified.crop, verified.finding)) {
    throw new RequestError(422, "Temuan tidak sesuai dengan komoditas.");
  }
  await transaction(async (client) => {
    const revision = "revision" in review ? review.revision : null;
    const count = await client.$executeRaw`
      UPDATE reports SET status = ${review.status}::report_status, reviewer_id = ${reviewer.id},
        review_note = ${review.note}, reviewed_at = clock_timestamp(),
        crop = COALESCE(${verified?.crop ?? null}::crop, crop),
        finding = COALESCE(${verified?.finding ?? null}::finding, finding),
        severity = ${review.status === "verified" ? review.severity : null}::severity, review_revision = review_revision + 1
      WHERE id = ${id}::uuid
        AND ((${revision}::int IS NULL AND status = 'pending') OR (status <> 'pending' AND review_revision = ${revision}::int))
    `;
    if (!count) {
      if (!(await client.report.count({ where: { id } }))) throw new RequestError(404, "Laporan tidak ditemukan.");
      throw new RequestError(
        409,
        revision === null ? "Laporan sudah ditinjau." : "Keputusan laporan sudah berubah. Buka kembali detail terbaru.",
      );
    }
    await client.$executeRaw`
      INSERT INTO report_review_history (report_id, revision, status, crop, finding, severity, note, reason, reviewer_id, recorded_at)
      SELECT id, review_revision, status, crop, finding, severity, review_note, ${"reason" in review ? review.reason : null}, reviewer_id, reviewed_at FROM reports WHERE id = ${id}::uuid
    `;
    if (!(await recomputeRadar(client, { corrected: revision !== null }))) await bumpRevision(client);
  });
}
