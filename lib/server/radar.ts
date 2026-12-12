import {
  cropLabels,
  findings,
  radarDemoZoneSchema,
  type DistrictSummary,
  type RadarPoint,
  type RadarSnapshot,
  type Weather,
} from "@/lib/domain";
import { nearbySearchMeters, windMonitoringFindings } from "@/lib/radar-wind";
import { Prisma } from "../../generated/prisma/client";
import { db, type DatabaseTransaction } from "./db";
import { demoSurveyId, jurySeedId } from "./jury-demo";

export async function bumpRevision(client: DatabaseTransaction) {
  await client.radarState.update({ where: { onlyRow: true }, data: { revision: { increment: 1 } } });
}

export async function createAlert(
  client: DatabaseTransaction,
  alert: {
    districtId: string;
    title: string;
    body: string;
    crop?: string;
    finding?: string;
    authorId?: string;
    id?: string;
    surveyId?: string;
    clarificationId?: string;
    recipientId?: string;
  },
) {
  const [saved] = await client.$queryRaw<{ id: string }[]>`
    INSERT INTO alerts (district_id, crop, finding, author_id, title, body, request_id, survey_id, clarification_id)
    VALUES (${alert.districtId}, ${alert.crop ?? null}::crop, ${alert.finding ?? null}::finding, ${alert.authorId ?? null},
      ${alert.title}, ${alert.body}, ${alert.id ?? null}::uuid, ${alert.surveyId ?? null}::uuid,
      ${alert.clarificationId ?? null}::uuid)
    ON CONFLICT (author_id, request_id) DO NOTHING
    RETURNING id
  `;
  if (!saved) return false;
  if (alert.recipientId) {
    await client.alertRecipient.create({ data: { alertId: saved.id, ownerId: alert.recipientId } });
  } else {
    await client.$executeRaw`
      INSERT INTO alert_recipients (alert_id, owner_id)
      SELECT DISTINCT ${saved.id}::uuid, p.owner_id FROM plots p JOIN "user" u ON u.id = p.owner_id
      WHERE p.district_id = ${alert.districtId} AND u.role = 'farmer' AND NOT u.banned
    `;
  }
  await client.$executeRaw`
    INSERT INTO push_jobs (alert_id, endpoint, owner_id)
    SELECT a.alert_id, s.endpoint, s.owner_id
    FROM alert_recipients a JOIN push_subscriptions s USING (owner_id)
    WHERE a.alert_id = ${saved.id}::uuid
  `;
  return true;
}

const summaryColumns = Prisma.sql`d.id, d.name, c.crop::text AS crop, c.finding::text AS finding, c.count, c.clustered`;

function activeJuryWindow(at: Date) {
  return Prisma.sql`
    SELECT seed.created_at, survey.due_at
    FROM activity_logs seed JOIN surveys survey ON survey.id = ${demoSurveyId}::uuid
    WHERE seed.id = ${jurySeedId}::uuid AND ${at}::timestamptz < survey.due_at
  `;
}

function activeRadarReport(at: Date) {
  return Prisma.sql`
    status = 'verified' AND finding NOT IN ('unknown', 'healthy')
    AND observed_at <= ${at}::timestamptz
    AND (
      observed_at >= ${at}::timestamptz - INTERVAL '7 days'
      OR (is_demo AND EXISTS (
        SELECT 1 FROM (${activeJuryWindow(at)}) jury
        WHERE reports.observed_at BETWEEN jury.created_at - INTERVAL '7 days' AND jury.created_at
      ))
    )
  `;
}

const monitoringRadius = { mild: 150, moderate: 300, severe: 500 } as const;
const windPairs = Prisma.join(
  windMonitoringFindings.map(({ crop, finding }) => Prisma.sql`(${crop}::crop, ${finding}::finding)`),
);

type RadarPointRow = Omit<RadarPoint, "radiusMeters" | "windObservations" | "demoZone"> & {
  windObservations: NonNullable<RadarPoint["windObservations"]> | null;
  storedDemoZone: unknown;
};

export async function radarPoints({ demoOnly = false, at = new Date() } = {}): Promise<RadarPoint[]> {
  const rows = await db().$queryRaw<RadarPointRow[]>`
    WITH recent AS (
      SELECT id, district_id, crop, finding, severity, geom, observed_at, demo_zone
      FROM reports
      WHERE ${activeRadarReport(at)} ${demoOnly ? Prisma.sql`AND is_demo` : Prisma.empty}
    ), wind_locations AS (
      SELECT DISTINCT crop, finding, geom, geom::geography AS location
      FROM recent
      WHERE (crop, finding) IN (${windPairs})
    )
    SELECT r.id, r.district_id AS "districtId", d.name AS "districtName",
      r.crop::text, r.finding::text, r.severity::text, r.demo_zone AS "storedDemoZone",
      ST_X(r.geom) AS longitude, ST_Y(r.geom) AS latitude,
      CASE WHEN (r.crop, r.finding) IN (${windPairs}) THEN (
        SELECT jsonb_build_object(
          'nearbyCount', count(*)::int,
          'farthestMeters', round(max(ST_Distance(r.geom::geography, w.location)))::int
        )
        FROM wind_locations w
        WHERE w.crop = r.crop AND w.finding = r.finding AND w.geom <> r.geom
          AND ST_DWithin(r.geom::geography, w.location, ${nearbySearchMeters})
      ) END AS "windObservations"
    FROM recent r JOIN districts d ON d.id = r.district_id
    ORDER BY r.observed_at DESC, r.id
  `;
  return rows.map(({ windObservations, storedDemoZone, ...point }) => {
    const demoZone =
      windObservations && storedDemoZone ? radarDemoZoneSchema.safeParse(storedDemoZone).data : undefined;
    return {
      ...point,
      radiusMeters: monitoringRadius[point.severity ?? "mild"],
      ...(windObservations ? { windObservations } : {}),
      ...(demoZone ? { demoZone } : {}),
    };
  });
}

export async function radarSnapshot(): Promise<RadarSnapshot> {
  const [row] = await db().$queryRaw<(Omit<RadarSnapshot, "demoActiveUntil"> & { demoActiveUntil: Date | null })[]>`
    WITH days AS (SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date - 27 AS first_day),
    weeks AS (SELECT first_day + week * 7 AS start_day FROM days CROSS JOIN generate_series(0, 3) AS week),
    weekly_counts AS (
      SELECT start_day AS "startOn", start_day + 6 AS "endOn", count(r.id)::int AS count
      FROM weeks w LEFT JOIN reports r ON r.status = 'verified' AND r.finding NOT IN ('unknown', 'healthy')
        AND r.observed_at >= (w.start_day::timestamp AT TIME ZONE 'Asia/Jakarta')
        AND r.observed_at < ((w.start_day + 7)::timestamp AT TIME ZONE 'Asia/Jakarta')
        AND r.observed_at <= now()
      GROUP BY start_day
    )
    SELECT updated_at AS "updatedAt", (
      SELECT COALESCE(jsonb_agg(summary ORDER BY id, crop::crop, finding::finding), '[]'::jsonb)
      FROM (SELECT ${summaryColumns} FROM radar_counts c JOIN districts d ON d.id = c.district_id) summary
    ) AS summaries, (SELECT jsonb_agg(week ORDER BY "startOn") FROM weekly_counts week) AS trend,
      (SELECT due_at FROM (${activeJuryWindow(new Date())}) jury) AS "demoActiveUntil"
    FROM radar_state WHERE only_row
  `;
  const { demoActiveUntil, ...snapshot } = row;
  return demoActiveUntil ? { ...snapshot, demoActiveUntil: demoActiveUntil.toISOString() } : snapshot;
}

export async function recomputeRadar(
  client: DatabaseTransaction,
  { corrected = false, notify = true, at = new Date() }: { corrected?: boolean; notify?: boolean; at?: Date } = {},
) {
  await client.$queryRaw`SELECT 1 FROM radar_state WHERE only_row FOR UPDATE`;
  const previous = await client.$queryRaw<DistrictSummary[]>`
    SELECT ${summaryColumns} FROM radar_counts c JOIN districts d ON d.id = c.district_id
    ORDER BY d.id, c.crop::text, c.finding::text
  `;
  const current = await client.$queryRaw<DistrictSummary[]>`
    WITH recent AS (
      SELECT district_id, crop, finding,
        ST_ClusterDBSCAN(ST_Transform(geom, 32748), 500, 3)
          OVER (PARTITION BY crop, finding ORDER BY id) AS cluster
      FROM reports
      WHERE ${activeRadarReport(at)}
    )
    SELECT d.id, d.name, r.crop::text AS crop, r.finding::text AS finding,
      count(*)::int AS count, bool_or(cluster IS NOT NULL) AS clustered
    FROM recent r JOIN districts d ON d.id = r.district_id
    GROUP BY d.id, d.name, r.crop, r.finding
    ORDER BY d.id, r.crop::text, r.finding::text
  `;
  if (JSON.stringify(previous) === JSON.stringify(current)) return false;

  if (notify) await notifyRadarChanges(client, previous, current, corrected);
  await client.radarCount.deleteMany();
  if (current.length) {
    await client.radarCount.createMany({
      data: current.map(({ id, crop, finding, count, clustered }) => ({
        districtId: id,
        crop,
        finding,
        count,
        clustered,
      })),
    });
  }
  await client.$executeRaw`UPDATE radar_state SET revision = revision + 1, updated_at = clock_timestamp() WHERE only_row`;
  return true;
}

async function notifyRadarChanges(
  client: DatabaseTransaction,
  previous: DistrictSummary[],
  current: DistrictSummary[],
  corrected: boolean,
) {
  const active = new Set(previous.filter((row) => row.clustered).map((row) => `${row.id}:${row.crop}:${row.finding}`));
  for (const row of current) {
    if (!row.clustered || active.has(`${row.id}:${row.crop}:${row.finding}`)) continue;
    await createAlert(client, {
      districtId: row.id,
      crop: row.crop,
      finding: row.finding,
      title: `Klaster ${cropLabels[row.crop]} terverifikasi`,
      body: `Ada klaster ${findings[row.finding].toLowerCase()} pada tanaman ${cropLabels[row.crop]} di ${row.name}. Periksa tanaman di petak pantauan Anda.`,
    });
  }
  if (corrected) {
    const stillActive = new Set(
      current.filter((row) => row.clustered).map((row) => `${row.id}:${row.crop}:${row.finding}`),
    );
    const affected = new Map(
      previous
        .filter((row) => row.clustered && !stillActive.has(`${row.id}:${row.crop}:${row.finding}`))
        .map((row) => [row.id, row.name]),
    );
    for (const [districtId, name] of affected)
      await createAlert(client, {
        districtId,
        title: "Koreksi data radar",
        body: `Petugas memperbarui hasil verifikasi di ${name}. Buka radar untuk melihat status klaster terkini.`,
      });
  }
}

export async function getWeather(): Promise<Weather | null> {
  const weather = await db().localWeather.findUnique({
    where: { onlyRow: true },
    select: { observedAt: true, fetchedAt: true, windSpeed: true, windDirection: true, humidity: true },
  });
  return (
    weather && { ...weather, observedAt: weather.observedAt.toISOString(), fetchedAt: weather.fetchedAt.toISOString() }
  );
}
