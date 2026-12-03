import { createHash } from "node:crypto";
import { maxPhotoBytes, type Account } from "@/lib/domain";
import { dashboardPageSize } from "@/lib/pagination";
import { clarificationResponseInput, type ClarificationInput } from "@/lib/report-clarifications";
import { db, transaction, type DatabaseTransaction } from "./db";
import { RequestError } from "./http";
import { readLimitedMultipartForm } from "./multipart";
import { bumpRevision, createAlert } from "./radar";
import { normalizeReportPhoto, privateReportPhoto } from "./report-photo";

export async function lockReport(client: DatabaseTransaction, id: string) {
  await client.$queryRaw`SELECT id FROM reports WHERE id = ${id}::uuid FOR UPDATE`;
  const report = await client.report.findUnique({
    where: { id },
    select: { ownerId: true, status: true, evidenceRevision: true, districtId: true },
  });
  if (!report) throw new RequestError(404, "Laporan tidak ditemukan.");
  return report;
}

function reportAccess(account: Account, reportId: string) {
  return account.role === "officer" ? { id: reportId } : { id: reportId, ownerId: account.id };
}

export async function listClarifications(account: Account, reportId: string, page: number) {
  const database = db();
  if (!(await database.report.count({ where: reportAccess(account, reportId) }))) {
    throw new RequestError(404, "Laporan tidak ditemukan.");
  }
  const rows = await database.$queryRaw<{
    id: string; message: string; requestedAt: Date; respondedAt: Date | null; responseNote: string | null; hasPhoto: boolean;
  }[]>`
    SELECT id, message, requested_at AT TIME ZONE 'UTC' AS "requestedAt",
      responded_at AT TIME ZONE 'UTC' AS "respondedAt",
      response_note AS "responseNote", response_photo IS NOT NULL AS "hasPhoto"
    FROM report_clarifications WHERE report_id = ${reportId}::uuid
    ORDER BY requested_at DESC, id DESC LIMIT ${dashboardPageSize + 1} OFFSET ${page * dashboardPageSize}
  `;
  return { entries: rows.slice(0, dashboardPageSize), hasMore: rows.length > dashboardPageSize };
}

export async function clarificationPhoto(account: Account, reportId: string, id: string) {
  const row = await db().reportClarification.findFirst({
    where: { id, report: reportAccess(account, reportId) },
    select: { responsePhoto: true },
  });
  if (!row?.responsePhoto) throw new RequestError(404, "Foto tidak ditemukan.");
  return privateReportPhoto(row.responsePhoto);
}

export async function requestClarification(reportId: string, officerId: string, input: ClarificationInput) {
  return transaction(async (client) => {
    const report = await lockReport(client, reportId);
    const existing = await client.reportClarification.findUnique({ where: { id: input.id } });
    if (existing) {
      if (existing.reportId !== reportId || existing.officerId !== officerId || existing.message !== input.message) {
        throw new RequestError(409, "ID permintaan sudah digunakan.");
      }
      return false;
    }
    if (report.status !== "pending" || report.evidenceRevision !== input.evidenceRevision) {
      throw new RequestError(409, "Laporan sudah berubah. Buka kembali detail terbaru.");
    }
    if (await client.reportClarification.count({ where: { reportId, respondedAt: null } })) {
      throw new RequestError(409, "Laporan masih menunggu kelengkapan dari petani.");
    }
    const inserted = await client.reportClarification.createMany({
      data: { id: input.id, reportId, officerId, message: input.message },
      skipDuplicates: true,
    });
    if (!inserted.count) throw new RequestError(409, "ID permintaan sudah digunakan.");
    await createAlert(client, {
      districtId: report.districtId,
      authorId: officerId,
      clarificationId: input.id,
      recipientId: report.ownerId,
      title: "PPL meminta kelengkapan laporan",
      body: "Buka laporan untuk melihat keterangan atau foto yang diminta.",
    });
    await bumpRevision(client);
    return true;
  });
}

export async function respondToClarification(reportId: string, ownerId: string, request: Request) {
  const form = await readLimitedMultipartForm(request, maxPhotoBytes + 20_000);
  const { requestId, note } = clarificationResponseInput.parse({
    requestId: form.get("requestId"), note: form.get("note") ?? "",
  });
  const photo = form.get("photo");
  if (photo !== null && (!(photo instanceof File) || photo.size === 0 || photo.size > maxPhotoBytes)) {
    throw new RequestError(422, "Pilih foto yang valid.");
  }
  if (!note && !photo) throw new RequestError(422, "Tambahkan catatan atau foto.");
  if (!(await db().report.count({ where: { id: reportId, ownerId } }))) {
    throw new RequestError(404, "Laporan tidak ditemukan.");
  }
  const rawPhoto = photo ? Buffer.from(await photo.arrayBuffer()) : null;
  const hash = createHash("sha256").update(JSON.stringify(note));
  if (rawPhoto) hash.update(rawPhoto);
  const responseDigest = hash.digest("hex");
  const responsePhoto = rawPhoto ? await normalizeReportPhoto(rawPhoto) : null;
  await transaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.ownerId !== ownerId) throw new RequestError(404, "Laporan tidak ditemukan.");
    const clarification = await client.reportClarification.findUnique({
      where: { id: requestId, reportId },
      select: { respondedAt: true, responseDigest: true },
    });
    if (!clarification) throw new RequestError(404, "Permintaan kelengkapan tidak ditemukan.");
    if (clarification.respondedAt && clarification.responseDigest === responseDigest) return;
    if (clarification.respondedAt || report.status !== "pending") {
      throw new RequestError(409, "Permintaan sudah berubah. Buka kembali laporan.");
    }
    await client.$executeRaw`
      WITH replied AS (
        UPDATE report_clarifications SET responded_at = clock_timestamp(), response_digest = ${responseDigest},
          response_note = ${note || null}, response_photo = ${responsePhoto}::bytea
        WHERE id = ${requestId}::uuid RETURNING responded_at
      )
      UPDATE reports SET evidence_revision = evidence_revision + 1, resubmitted_at = replied.responded_at
      FROM replied WHERE reports.id = ${reportId}::uuid
    `;
    await bumpRevision(client);
  });
}
