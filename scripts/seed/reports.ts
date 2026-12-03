import { createHash } from "node:crypto";
import sharp from "sharp";
import type { DatabaseTransaction } from "../../lib/server/db";
import { juryPlots, plots, reports } from "../seed-data";
import { ago, demoId, farmer, officer } from "./shared";

const photoPaths = {
  rice: "public/sawah-cikampek.webp",
  chili: "public/education/thumbnails/chili-observation.webp",
  corn: "public/education/thumbnails/corn-observation.webp",
} as const;

export async function prepareReportPhotos() {
  const [rice, chili, corn] = await Promise.all(
    Object.values(photoPaths).map((path) =>
      sharp(path).resize(900, 520, { fit: "inside" }).jpeg({ quality: 82 }).toBuffer(),
    ),
  );
  return { rice, chili, corn };
}

export async function seedPlots(client: DatabaseTransaction) {
  const samples = [
    ...plots.map(([districtId, name], index) => ({ districtId, name, key: 100 + index, offset: [0, 0] as const })),
    ...juryPlots.map(([districtId, name, offset = [0, 0]], index) => ({ districtId, name, key: 540 + index, offset })),
  ];
  for (const { districtId, name, key, offset: [east, north] } of samples) {
    await client.$executeRaw`
      INSERT INTO plots (id, owner_id, district_id, geom, name)
      SELECT ${demoId(key)}::uuid, ${farmer.id}, id, ST_Transform(
        ST_Translate(ST_Transform(ST_PointOnSurface(geom), 32748), ${east}, ${north}), 4326
      ), ${`Demo · ${name}`}
      FROM districts WHERE id = ${districtId}
      ON CONFLICT (id) DO NOTHING
    `;
  }
}

export async function seedReports(
  client: DatabaseTransaction,
  photos: Awaited<ReturnType<typeof prepareReportPhotos>>,
) {
  for (const report of reports) {
    const id = demoId(report.key);
    const crop = report.crop ?? "rice";
    const ownerId = farmer.id;
    const [east, north] = report.offsetMeters ?? [0, 0];
    const [previousEast, previousNorth] = report.previousOffsetMeters ?? [null, null];
    const revision = report.corrected ? 2 : report.status === "pending" ? 0 : 1;
    const reviewer = revision ? officer.id : null;
    const reviewNote =
      report.status === "rejected"
        ? "Demo: unggah ulang dengan foto yang lebih jelas."
        : revision
          ? "Demo: pemeriksaan lapangan selesai."
          : null;
    const reviewedAt = ago(report.hoursAgo - 1);
    const offset = ((report.key % 5) - 2) * 0.00035;
    const digest = createHash("sha256").update(`vektor-demo:${id}`).digest("hex");
    if (report.offsetMeters) {
      const [check] = await client.$queryRaw<{ covered: boolean }[]>`
        SELECT ST_Covers(geom, ST_Transform(
          ST_Translate(ST_Transform(ST_PointOnSurface(geom), 32748), ${east}, ${north}), 4326
        )) AS covered FROM districts WHERE id = ${report.district}
      `;
      if (!check?.covered) throw new Error(`Titik demo ${report.key} berada di luar kecamatan ${report.district}.`);
    }
    const [saved] = await client.$queryRaw<{ id: string }[]>`
      WITH district AS (
        SELECT id, geom, ST_PointOnSurface(geom) AS anchor FROM districts WHERE id = ${report.district}
      ), sample AS (
        SELECT id, geom, anchor, CASE WHEN ${Boolean(report.offsetMeters)} THEN
          ST_Transform(ST_Translate(ST_Transform(anchor, 32748), ${east}, ${north}), 4326)
          ELSE ST_Translate(anchor, ${offset}::double precision, 0) END AS point,
          ST_Transform(ST_Translate(ST_Transform(anchor, 32748),
            ${previousEast}::double precision, ${previousNorth}::double precision), 4326) AS previous_point
        FROM district
      )
      INSERT INTO reports (id, client_id, owner_id, payload_digest, district_id, geom,
        observed_at, submitted_at, notes, crop, finding, status, severity, reviewer_id, review_note, reviewed_at,
        review_revision, ai_prediction, is_demo, demo_zone)
      SELECT ${id}::uuid, ${id}::uuid, ${ownerId}, ${digest}, id,
        CASE WHEN ST_Covers(geom, point) THEN point ELSE anchor END,
        ${ago(report.hoursAgo).toISOString()}::timestamptz, ${ago(report.hoursAgo - 0.5).toISOString()}::timestamptz,
        ${`Demo: ${report.notes} Foto hanya ilustrasi.`}, ${crop}::crop, ${report.finding}::finding, ${report.status}::report_status,
        ${report.severity ?? null}::severity, ${reviewer}, ${reviewNote},
        ${revision ? reviewedAt.toISOString() : null}::timestamptz, ${revision}::integer,
        ${report.aiPrediction ? JSON.stringify(report.aiPrediction) : null}::jsonb, true,
        ${report.demoZone ? JSON.stringify(report.demoZone) : null}::jsonb
      FROM sample
      ON CONFLICT (id) DO UPDATE SET geom = EXCLUDED.geom, observed_at = EXCLUDED.observed_at,
        submitted_at = EXCLUDED.submitted_at, reviewed_at = EXCLUDED.reviewed_at, is_demo = true
      WHERE reports.owner_id = EXCLUDED.owner_id AND reports.review_revision = EXCLUDED.review_revision
        AND reports.status = EXCLUDED.status AND reports.payload_digest = EXCLUDED.payload_digest
        AND reports.district_id = EXCLUDED.district_id AND reports.crop = EXCLUDED.crop AND reports.finding = EXCLUDED.finding
        AND (
          ST_Equals(reports.geom, EXCLUDED.geom) OR
          (reports.is_demo AND EXISTS (SELECT 1 FROM sample WHERE ST_Equals(reports.geom, sample.previous_point)))
        )
      RETURNING id
    `;
    if (!saved) continue;

    await client.reportPhoto.upsert({
      where: { reportId: id },
      create: { reportId: id, image: Uint8Array.from(photos[crop]) },
      update: {},
    });
    for (let index = 1; index <= revision; index++) {
      const initial = index < revision;
      const recordedAt = initial ? ago(report.hoursAgo - 0.75) : reviewedAt;
      await client.reportReviewHistory.upsert({
        where: { reportId_revision: { reportId: id, revision: index } },
        create: {
          reportId: id,
          revision: index,
          reviewerId: reviewer,
          recordedAt,
          status: report.status,
          crop,
          finding: report.finding,
          severity: initial ? "mild" : (report.severity ?? null),
          note: initial ? "Demo: pemeriksaan pertama dicatat sebagai ringan." : reviewNote,
          reason: report.corrected && !initial ? "Demo: tingkat temuan diperbarui setelah kunjungan ulang." : null,
        },
        update: { recordedAt },
      });
    }
  }
}
