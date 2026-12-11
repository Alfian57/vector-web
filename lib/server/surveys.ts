import { Prisma } from "../../generated/prisma/client";
import { dashboardPageSize } from "@/lib/pagination";
import {
  surveyDraftRejectedCode,
  officerSurveyCopySchema,
  surveyProgressSchema,
  type OfficerSurveyCopy,
  type SurveyInput,
  type SurveyProgress,
} from "@/lib/surveys";
import { cropLabels, findings, normalizeFinding, type Crop, type Finding, type ReportInput } from "@/lib/domain";
import { db, transaction, type DatabaseTransaction } from "./db";
import { RequestError } from "./http";
import { bumpRevision, createAlert } from "./radar";

type SurveyRow = {
  id: string;
  districtId: string;
  districtName: string;
  crop: Crop;
  finding: Finding;
  targetPlots: number;
  dueAt: Date;
  createdAt: Date;
  closedAt: Date | null;
  authorId: string;
  closedBy: string | null;
  closeNote: string | null;
  closure: unknown;
};

const surveyColumns = Prisma.sql`
  s.id, s.district_id AS "districtId", d.name AS "districtName", s.crop::text, s.finding::text,
  s.target_plots AS "targetPlots", s.due_at AT TIME ZONE 'UTC' AS "dueAt",
  s.created_at AT TIME ZONE 'UTC' AS "createdAt", s.closed_at AT TIME ZONE 'UTC' AS "closedAt",
  s.author_id AS "authorId", s.closed_by AS "closedBy", s.close_note AS "closeNote", s.closure
`;

function surveySummary({ id, districtId, districtName, crop, finding, targetPlots, dueAt, closedAt }: SurveyRow) {
  return { id, districtId, districtName, crop, finding, targetPlots, dueAt, closedAt };
}

export async function listSurveys(page: number, cluster?: { districtId: string; crop: Crop; finding: Finding }) {
  const filter = cluster ? Prisma.sql`
    WHERE s.district_id = ${cluster.districtId} AND s.crop = ${cluster.crop}::crop
      AND s.finding = ${normalizeFinding(cluster.finding)}::finding AND s.closed_at IS NULL
  ` : Prisma.empty;
  const rows = await db().$queryRaw<SurveyRow[]>`
    SELECT ${surveyColumns} FROM surveys s JOIN districts d ON d.id = s.district_id ${filter}
    ORDER BY s.created_at DESC, s.id DESC
    LIMIT ${dashboardPageSize + 1} OFFSET ${page * dashboardPageSize}
  `;
  return { entries: rows.slice(0, dashboardPageSize).map(surveySummary), hasMore: rows.length > dashboardPageSize };
}

export async function prepareOfficerSurveyCopy(sessionExpiresAt: Date): Promise<OfficerSurveyCopy> {
  const savedAt = new Date();
  const validUntil = new Date(Math.min(savedAt.getTime() + 72 * 60 * 60 * 1000, sessionExpiresAt.getTime()));
  if (validUntil <= savedAt) throw new RequestError(401, "Masuk kembali untuk menyimpan survei.");
  const rows = await db().$queryRaw<Array<SurveyRow & { plots: unknown }>>`
    SELECT ${surveyColumns}, COALESCE(invited.plots, '[]'::jsonb) AS plots
    FROM surveys s JOIN districts d ON d.id = s.district_id
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'longitude', ST_X(p.geom), 'latitude', ST_Y(p.geom)
      ) ORDER BY p.name, p.id) AS plots
      FROM alerts a
      JOIN alert_recipients ar ON ar.alert_id = a.id
      JOIN plots p ON p.owner_id = ar.owner_id AND p.district_id = s.district_id
      WHERE a.survey_id = s.id
    ) invited ON true
    WHERE s.closed_at IS NULL
    ORDER BY s.created_at DESC, s.id DESC
  `;
  return officerSurveyCopySchema.parse({
    savedAt: savedAt.toISOString(),
    validUntil: validUntil.toISOString(),
    surveys: rows.map((row) => ({ ...surveySummary(row), dueAt: row.dueAt.toISOString(), closedAt: null, plots: row.plots })),
  });
}

async function findSurvey(client: DatabaseTransaction, id: string): Promise<SurveyRow | undefined> {
  const [survey] = await client.$queryRaw<SurveyRow[]>`
    SELECT ${surveyColumns} FROM surveys s JOIN districts d ON d.id = s.district_id WHERE s.id = ${id}::uuid
  `;
  return survey;
}

function checkSurveyReplay(row: SurveyRow, authorId: string, input: SurveyInput, finding: Finding) {
  if (row.authorId !== authorId || row.districtId !== input.districtId || row.crop !== input.crop || row.finding !== finding ||
      row.targetPlots !== input.targetPlots || row.dueAt.getTime() !== Date.parse(input.dueAt)) {
    throw new RequestError(409, "ID survei sudah digunakan untuk isian lain.");
  }
  return { id: row.id, created: false };
}

export async function createSurvey(authorId: string, input: SurveyInput) {
  const { id, districtId, crop, targetPlots } = input;
  const finding = normalizeFinding(input.finding);
  const dueAt = new Date(input.dueAt);
  return transaction(async (client) => {
    const existingRequest = await findSurvey(client, id);
    if (existingRequest) return checkSurveyReplay(existingRequest, authorId, input, finding);
    const active = await client.survey.findFirst({ where: { districtId, crop, finding, closedAt: null } });
    if (active) return { id: active.id, created: false };
    if (dueAt.getTime() <= Date.now()) throw new RequestError(422, "Tenggat harus setelah waktu sekarang.");

    const [created] = await client.$queryRaw<{ id: string; districtName: string }[]>`
      WITH inserted AS (
        INSERT INTO surveys (id, district_id, crop, finding, target_plots, due_at, author_id)
        SELECT ${id}::uuid, district_id, crop, finding, ${targetPlots}, ${input.dueAt}::timestamptz, ${authorId}
        FROM radar_counts
        WHERE district_id = ${districtId} AND crop = ${crop}::crop AND finding = ${finding}::finding AND clustered
          AND ${input.dueAt}::timestamptz > now()
        ON CONFLICT DO NOTHING
        RETURNING id, district_id
      )
      SELECT inserted.id, d.name AS "districtName" FROM inserted JOIN districts d ON d.id = inserted.district_id
    `;
    if (!created) {
      const replay = await findSurvey(client, id);
      if (replay) return checkSurveyReplay(replay, authorId, input, finding);
      const winner = await client.survey.findFirst({ where: { districtId, crop, finding, closedAt: null } });
      if (winner) return { id: winner.id, created: false };
      throw new RequestError(422, "Pilih klaster yang masih aktif dan tenggat yang akan datang.");
    }
    await createAlert(client, {
      districtId, authorId, surveyId: id,
      title: `Undangan survei ${cropLabels[crop]}`,
      body: `PPL mengajak Anda memeriksa petak di ${created.districtName} menyusul temuan ${findings[finding].toLowerCase()}.`,
    });
    await bumpRevision(client);
    return { id, created: true };
  });
}

async function surveyProgress(client: DatabaseTransaction, id: string): Promise<SurveyProgress> {
  const [progress] = await client.$queryRaw<SurveyProgress[]>`
    WITH verified AS (
      SELECT DISTINCT ON (sr.plot_id) r.finding, s.finding AS target
      FROM survey_reports sr JOIN reports r ON r.id = sr.report_id JOIN surveys s ON s.id = sr.survey_id
      WHERE s.id = ${id}::uuid AND r.status = 'verified' AND r.crop = s.crop
      ORDER BY sr.plot_id, r.observed_at DESC, r.id DESC
    )
    SELECT count(*)::int AS verified,
      (count(*) FILTER (WHERE finding = target))::int AS "targetFinding",
      (count(*) FILTER (WHERE finding = 'healthy'))::int AS healthy,
      (count(*) FILTER (WHERE finding <> target AND finding <> 'healthy'))::int AS "otherFinding",
      (SELECT count(*)::int FROM survey_reports sr JOIN reports r ON r.id = sr.report_id
        WHERE sr.survey_id = ${id}::uuid AND r.status = 'pending') AS "pendingReports"
    FROM verified
  `;
  return surveyProgressSchema.parse(progress);
}

export async function findOfficerSurvey(id: string, page: number) {
  const database = db();
  const row = await findSurvey(database, id);
  if (!row) throw new RequestError(404, "Survei tidak ditemukan.");
  const [observations, progress] = await Promise.all([
    database.$queryRaw<{
      reportId: string; plotName: string; observedAt: Date; finding: string;
      status: "pending" | "verified" | "rejected";
    }[]>`
      SELECT r.id AS "reportId", sr.plot_name AS "plotName", r.observed_at AT TIME ZONE 'UTC' AS "observedAt",
        r.finding::text, r.status::text
      FROM survey_reports sr JOIN reports r ON r.id = sr.report_id
      WHERE sr.survey_id = ${id}::uuid
      ORDER BY (r.status = 'pending') DESC, r.observed_at DESC, r.id DESC
      LIMIT ${dashboardPageSize + 1} OFFSET ${page * dashboardPageSize}
    `,
    row.closure ? surveyProgressSchema.parse(row.closure) : surveyProgress(database, id),
  ]);
  return {
    ...surveySummary(row), closeNote: row.closeNote, progress,
    observations: observations.slice(0, dashboardPageSize),
    hasMore: observations.length > dashboardPageSize,
  };
}

export async function lockSurvey(client: DatabaseTransaction, id: string) {
  await client.$queryRaw`SELECT id FROM surveys WHERE id = ${id}::uuid FOR UPDATE`;
  return findSurvey(client, id);
}

export async function closeSurvey(id: string, officerId: string, note: string) {
  return transaction(async (client) => {
    const survey = await lockSurvey(client, id);
    if (!survey) throw new RequestError(404, "Survei tidak ditemukan.");
    if (survey.closedAt) {
      if (survey.closedBy !== officerId || survey.closeNote !== note) throw new RequestError(409, "Survei sudah ditutup.");
      return;
    }
    const closure = await surveyProgress(client, id);
    await client.$executeRaw`
      UPDATE surveys SET closed_at = clock_timestamp(), closed_by = ${officerId}, close_note = ${note},
        closure = ${JSON.stringify(closure)}::jsonb WHERE id = ${id}::uuid
    `;
    await bumpRevision(client);
  });
}

export async function findFarmerSurvey(id: string, ownerId: string) {
  const database = db();
  const [row] = await database.$queryRaw<SurveyRow[]>`
    SELECT ${surveyColumns} FROM surveys s JOIN districts d ON d.id = s.district_id
    JOIN alerts a ON a.survey_id = s.id JOIN alert_recipients r ON r.alert_id = a.id
    WHERE s.id = ${id}::uuid AND r.owner_id = ${ownerId}
  `;
  if (!row) throw new RequestError(404, "Undangan survei tidak ditemukan.");
  const plots = await database.$queryRaw<{ id: string; name: string; longitude: number; latitude: number }[]>`
    SELECT id, name, ST_X(geom) AS longitude, ST_Y(geom) AS latitude
    FROM plots WHERE owner_id = ${ownerId} AND district_id = ${row.districtId} ORDER BY name, id
  `;
  return { ...surveySummary(row), plots };
}

export async function surveySubmissionPlot(
  client: DatabaseTransaction,
  survey: Awaited<ReturnType<typeof lockSurvey>>,
  input: ReportInput,
  ownerId: string,
) {
  if (!survey || !input.plotId) {
    throw new RequestError(422, "Survei atau petak tidak tersedia.", surveyDraftRejectedCode);
  }
  if (survey.closedAt) throw new RequestError(409, "Survei sudah ditutup.", surveyDraftRejectedCode);
  const observedAt = Date.parse(input.observedAt);
  const firstMinute = Math.floor(survey.createdAt.getTime() / 60_000) * 60_000;
  if (survey.crop !== input.crop || observedAt < firstMinute || observedAt > survey.dueAt.getTime()) {
    throw new RequestError(422, "Periksa komoditas dan waktu pengamatan survei.", surveyDraftRejectedCode);
  }
  const [plot] = await client.$queryRaw<{ id: string; name: string; longitude: number; latitude: number }[]>`
    SELECT p.id, p.name, ST_X(p.geom) AS longitude, ST_Y(p.geom) AS latitude FROM plots p
    WHERE p.id = ${input.plotId}::uuid AND p.owner_id = ${ownerId} AND p.district_id = ${survey.districtId}
      AND EXISTS (SELECT 1 FROM alerts a JOIN alert_recipients ar ON ar.alert_id = a.id
        WHERE a.survey_id = ${survey.id}::uuid AND ar.owner_id = ${ownerId})
    FOR KEY SHARE OF p
  `;
  if (!plot) throw new RequestError(422, "Petak atau undangan tidak tersedia untuk akun ini.", surveyDraftRejectedCode);
  return { ...plot, districtId: survey.districtId };
}
