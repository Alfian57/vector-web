import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "bun:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { db } from "../../lib/server/db";
import { demoSurveyId, jurySeedId } from "../../lib/server/jury-demo";
import { demoId } from "../../scripts/seed/shared";
import { assertReleaseDatabaseTarget, assertReleaseSchema } from "../../scripts/check-release-schema";
import { assertSafeTestDatabase } from "./helpers/test-kit";

function makeClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 4, connectionTimeoutMillis: 3000 }),
  });
}

function splitSqlStatements(sql: string) {
  return sql
    .split(/;\s*\r?\n/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0 && chunk !== "BEGIN" && chunk !== "COMMIT");
}

async function runMigrateScript(databaseUrl: string) {
  const child = Bun.spawn([process.execPath, "scripts/migrate.ts"], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    throw new Error(`scripts/migrate.ts failed (${exitCode}):\n${stdout}\n${stderr}`);
  }
}

async function runSeedScript(envOverrides: Record<string, string | undefined>, script = "scripts/seed.ts", args: string[] = []) {
  const child = Bun.spawn([process.execPath, script, ...args], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...envOverrides },
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { exitCode, stdout, stderr };
}

describe("P1.7 database migrations, legacy upgrade, and demo seed guard", () => {
  const info = assertSafeTestDatabase();
  const baseUrl = new URL(info.url);
  const adminClient = db();

  const freshDbName = "vektor_mig_fresh";
  const legacyDbName = "vektor_mig_legacy";
  const seedDbName = "vektor_test_seed";
  const juryDbName = "vektor_test_jury";
  const schemaDriftDbName = "vektor_schema_drift";

  const dbUrlFor = (name: string) => {
    const next = new URL(baseUrl.href);
    next.pathname = `/${name}`;
    return next.href;
  };

  afterAll(async () => {
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${freshDbName}" WITH (FORCE)`).catch(() => {});
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${legacyDbName}" WITH (FORCE)`).catch(() => {});
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${seedDbName}" WITH (FORCE)`).catch(() => {});
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${juryDbName}" WITH (FORCE)`).catch(() => {});
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${schemaDriftDbName}" WITH (FORCE)`).catch(() => {});
    await adminClient.$disconnect();
  });

  test("applies migrations cleanly to an empty PostGIS database and is idempotent", async () => {
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${freshDbName}" WITH (FORCE)`);
    await adminClient.$executeRawUnsafe(`CREATE DATABASE "${freshDbName}"`);

    const freshUrl = dbUrlFor(freshDbName);
    await runMigrateScript(freshUrl);
    await runMigrateScript(freshUrl);

    const fresh = makeClient(freshUrl);
    try {
      await assertReleaseDatabaseTarget(fresh, { connectionString: freshUrl });
      await assertReleaseSchema(fresh);
      expect(await fresh.district.count()).toBe(30);
      expect(await fresh.radarState.count()).toBe(1);

      const applied = await fresh.$queryRaw<{ migration_name: string }[]>`
        SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name
      `;
      expect(applied.map((row) => row.migration_name)).toEqual([
        "001_pilot",
        "002_aid_allocations",
        "003_pilot_corrections",
        "004_prisma_adoption",
        "005_whatsapp_accounts",
        "006_education_admin_logs",
        "007_user_avatars",
        "008_education_thumbnails",
        "009_plant_ai",
        "010_radar_demo_reports",
        "011_radar_demo_zones",
        "012_repair_radar_demo_schema",
      ]);

      const postgisCols = await fresh.$queryRaw<{ table_name: string; column_name: string; udt_name: string }[]>`
        SELECT table_name, column_name, udt_name
        FROM information_schema.columns
        WHERE table_schema = 'public' AND udt_name = 'geometry'
        ORDER BY table_name, column_name
      `;
      expect(postgisCols).toEqual([
        { table_name: "districts", column_name: "geom", udt_name: "geometry" },
        { table_name: "plots", column_name: "geom", udt_name: "geometry" },
        { table_name: "reports", column_name: "geom", udt_name: "geometry" },
      ]);
    } finally {
      await fresh.$disconnect();
    }
  });

  test("upgrades a legacy 001+002 schema database while preserving sample rows and backfilling history", async () => {
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${legacyDbName}" WITH (FORCE)`);
    await adminClient.$executeRawUnsafe(`CREATE DATABASE "${legacyDbName}"`);

    const legacyUrl = dbUrlFor(legacyDbName);
    const legacy = makeClient(legacyUrl);

    const legacyUserId = randomUUID();
    const legacyOfficerId = randomUUID();
    const legacyVerifiedReportId = randomUUID();
    const legacyPendingReportId = randomUUID();
    const legacyAllocId = randomUUID();
    const legacyDeliveryId = randomUUID();
    const legacyAlertId = randomUUID();

    try {
      for (const file of [
        "prisma/migrations/001_pilot/migration.sql",
        "prisma/migrations/002_aid_allocations/migration.sql",
      ]) {
        const sql = readFileSync(file, "utf8");
        for (const stmt of splitSqlStatements(sql)) {
          await legacy.$executeRawUnsafe(stmt);
        }
      }

      // Legacy migration ledger recording 001 & 002 before Prisma adoption
      await legacy.$executeRawUnsafe(`CREATE TABLE schema_migrations (name text PRIMARY KEY)`);
      await legacy.$executeRawUnsafe(
        `INSERT INTO schema_migrations (name) VALUES ('001-pilot.sql'), ('002-aid-allocations.sql')`,
      );

      // Seed representative legacy data on old schema
      await legacy.$executeRaw`
        INSERT INTO districts (id, name, geom)
        VALUES ('32-15-13', 'Cikampek', ST_Multi(ST_GeomFromText('POLYGON((107.4 -6.4, 107.5 -6.4, 107.5 -6.3, 107.4 -6.3, 107.4 -6.4))', 4326)))
      `;
      await legacy.$executeRaw`
        INSERT INTO "user" (id, name, email, "emailVerified", role)
        VALUES
          (${legacyUserId}, 'Petani Lama', 'lama@example.test', true, 'farmer'),
          (${legacyOfficerId}, 'PPL Lama', 'ppl-lama@example.test', true, 'officer')
      `;
      await legacy.$executeRaw`
        INSERT INTO reports (id, client_id, owner_id, payload_digest, district_id, geom, observed_at, notes, finding, status, severity, reviewer_id, review_note, reviewed_at)
        VALUES
          (${legacyVerifiedReportId}::uuid, ${randomUUID()}::uuid, ${legacyUserId}, 'digest-1', '32-15-13',
            ST_SetSRID(ST_MakePoint(107.45, -6.35), 4326), now() - INTERVAL '1 day', 'Laporan lama terverifikasi',
            'blast'::finding, 'verified'::report_status, 'mild'::severity, ${legacyOfficerId}, 'Terverifikasi lama', now() - INTERVAL '12 hours'),
          (${legacyPendingReportId}::uuid, ${randomUUID()}::uuid, ${legacyUserId}, 'digest-2', '32-15-13',
            ST_SetSRID(ST_MakePoint(107.46, -6.36), 4326), now() - INTERVAL '2 hours', 'Laporan lama pending',
            'unknown'::finding, 'pending'::report_status, NULL, NULL, NULL, NULL)
      `;
      await legacy.$executeRaw`
        INSERT INTO follow_ups (district_id, kind, status, note, author_id)
        VALUES ('32-15-13', 'outreach', 'planned', 'Tindak lanjut lama', ${legacyOfficerId})
      `;
      await legacy.$executeRaw`
        INSERT INTO aid_allocations (id, district_id, item, quantity, unit, note, author_id)
        VALUES (${legacyAllocId}::uuid, '32-15-13', 'Perangkap lama', 25, 'unit', 'Catatan lama', ${legacyOfficerId})
      `;
      await legacy.$executeRaw`
        INSERT INTO aid_deliveries (allocation_id, id, quantity, recipient, note, author_id)
        VALUES (${legacyAllocId}::uuid, ${legacyDeliveryId}::uuid, 10, 'Poktan Lama', 'Tahap 1', ${legacyOfficerId})
      `;
      await legacy.$executeRaw`
        INSERT INTO alerts (id, district_id, title, body, author_id)
        VALUES (${legacyAlertId}::uuid, '32-15-13', 'Peringatan lama', 'Isi lama', ${legacyOfficerId})
      `;

      // Run upgrade migration script
      await runMigrateScript(legacyUrl);
      await assertReleaseSchema(legacy);

      // Verify migrations baselined + applied
      const applied = await legacy.$queryRaw<{ migration_name: string }[]>`
        SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name
      `;
      expect(applied.map((row) => row.migration_name)).toEqual([
        "001_pilot",
        "002_aid_allocations",
        "003_pilot_corrections",
        "004_prisma_adoption",
        "005_whatsapp_accounts",
        "006_education_admin_logs",
        "007_user_avatars",
        "008_education_thumbnails",
        "009_plant_ai",
        "010_radar_demo_reports",
        "011_radar_demo_zones",
        "012_repair_radar_demo_schema",
      ]);
      // Verify legacy data preserved and backfilled cleanly
      expect(await legacy.district.count()).toBe(30);
      const preservedUser = await legacy.user.findUniqueOrThrow({ where: { id: legacyUserId } });
      expect(preservedUser).toMatchObject({
        email: "lama@example.test",
        phoneNumber: null,
        phoneNumberVerified: false,
      });

      const verifiedReport = await legacy.report.findUniqueOrThrow({ where: { id: legacyVerifiedReportId } });
      const pendingReport = await legacy.report.findUniqueOrThrow({ where: { id: legacyPendingReportId } });
      expect(verifiedReport.reviewRevision).toBe(1);
      expect(pendingReport.reviewRevision).toBe(0);

      const reviewHistory = await legacy.reportReviewHistory.findMany({ where: { reportId: legacyVerifiedReportId } });
      expect(reviewHistory).toHaveLength(1);
      expect(reviewHistory[0]).toMatchObject({
        revision: 1,
        status: "verified",
        finding: "disease_leaf_blast",
        severity: "mild",
      });

      const followUpHistory = await legacy.followUpEntry.findMany({ where: { districtId: "32-15-13" } });
      expect(followUpHistory).toHaveLength(1);
      expect(followUpHistory[0]).toMatchObject({ note: "Tindak lanjut lama", status: "planned" });

      const preservedAlloc = await legacy.aidAllocation.findUniqueOrThrow({ where: { id: legacyAllocId } });
      expect(preservedAlloc.originalInput).toMatchObject({
        districtId: "32-15-13",
        item: "Perangkap lama",
        quantity: 25,
        unit: "unit",
      });

      const preservedDelivery = await legacy.aidDelivery.findUniqueOrThrow({
        where: { allocationId_id: { allocationId: legacyAllocId, id: legacyDeliveryId } },
      });
      expect(preservedDelivery.originalInput).toMatchObject({ recipient: "Poktan Lama", quantity: 10 });

      expect(await legacy.alert.count({ where: { id: legacyAlertId } })).toBe(1);

      const preservedReportCount = await legacy.report.count();
      await legacy.$executeRawUnsafe(
        "ALTER TABLE public.alerts DROP COLUMN survey_id, DROP COLUMN clarification_id",
      );
      await legacy.$executeRawUnsafe(
        "ALTER TABLE public.reports DROP COLUMN evidence_revision, DROP COLUMN resubmitted_at",
      );
      await legacy.$executeRawUnsafe(
        "DROP TABLE public.report_clarifications, public.survey_reports, public.surveys CASCADE",
      );
      await legacy.$executeRawUnsafe(
        "DELETE FROM public._prisma_migrations WHERE migration_name = '012_repair_radar_demo_schema'",
      );

      // The forward repair must rebuild the missing objects without replacing existing records.
      await runMigrateScript(legacyUrl);
      await assertReleaseSchema(legacy);
      expect(await legacy.report.count()).toBe(preservedReportCount);
      expect(await legacy.user.findUnique({ where: { id: legacyUserId } })).toMatchObject({
        email: "lama@example.test",
      });
    } finally {
      await legacy.$disconnect();
    }
  });

  test("blocks deployment on a wrong target or schema drift after migration is recorded", async () => {
    await adminClient.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${schemaDriftDbName}" WITH (FORCE)`);
    await adminClient.$executeRawUnsafe(`CREATE DATABASE "${schemaDriftDbName}"`);
    const driftUrl = dbUrlFor(schemaDriftDbName);
    await runMigrateScript(driftUrl);

    const drift = makeClient(driftUrl);
    try {
      await expect(
        assertReleaseDatabaseTarget(drift, {
          connectionString: dbUrlFor("different_database"),
        }),
      ).rejects.toMatchObject({ code: "DATABASE_TARGET_MISMATCH", objects: ["DATABASE_URL"] });

      await assertReleaseSchema(drift);
      await drift.$executeRawUnsafe("ALTER TABLE public.report_clarifications RENAME TO report_clarifications_drift");
      await expect(assertReleaseSchema(drift)).rejects.toMatchObject({
        code: "SCHEMA_DRIFT",
        objects: expect.arrayContaining(["report_clarifications"]),
      });
      await drift.$executeRawUnsafe("ALTER TABLE public.report_clarifications_drift RENAME TO report_clarifications");

      await drift.$executeRawUnsafe("ALTER TABLE public.reports DROP COLUMN demo_zone");
      await expect(assertReleaseSchema(drift)).rejects.toMatchObject({
        code: "SCHEMA_DRIFT",
        objects: expect.arrayContaining(["reports.demo_zone"]),
      });
      await drift.$executeRawUnsafe("ALTER TABLE public.reports ADD COLUMN demo_zone text");
      await assertReleaseSchema(drift);
    } finally {
      await drift.$disconnect();
    }
  });

  test("uses one seeder for setup and manual runs while preserving edited data", async () => {
    const rejected = await runSeedScript({ DATABASE_URL: info.url, VEKTOR_TEST_SEED_URL: "" });
    expect(rejected.exitCode).not.toBe(0);
    expect(rejected.stderr).toContain("5433");

    const remoteUrl = "postgresql://vektor:blocked@example.invalid:5433/vektor";
    const remote = await runSeedScript({ DATABASE_URL: remoteUrl, VEKTOR_TEST_SEED_URL: remoteUrl });
    expect(remote.exitCode).not.toBe(0);
    expect(remote.stderr).toContain("5433");

    await adminClient.$executeRawUnsafe(`CREATE DATABASE "${seedDbName}"`);
    const seedUrl = dbUrlFor(seedDbName);
    const env = { DATABASE_URL: seedUrl, VEKTOR_TEST_SEED_URL: seedUrl };
    const run = async (script: string) => {
      const result = await runSeedScript(env, script);
      expect(result.exitCode, result.stderr).toBe(0);
      return result.stdout;
    };

    expect(await run("scripts/setup-db.ts")).toContain("59 laporan");
    expect(await run("scripts/setup-db.ts")).toContain("Seed otomatis dilewati.");

    const seeded = makeClient(seedUrl);
    try {
      const accounts = await seeded.user.findMany({
        select: { email: true, role: true, emailVerified: true },
        orderBy: { email: "asc" },
      });
      expect(accounts).toEqual([
        { email: "admin@gmail.com", role: "admin", emailVerified: true },
        { email: "petani@gmail.com", role: "farmer", emailVerified: true },
        { email: "petugas@gmail.com", role: "officer", emailVerified: true },
      ]);
      const accountId = "vektor-demo-farmer-petani";
      expect(await seeded.user.findUnique({ where: { id: accountId } })).toMatchObject({
        phoneNumber: "+62895363116378", phoneNumberVerified: true,
      });
      await seeded.user.update({ where: { id: accountId }, data: { phoneNumberVerified: false } });
      await seeded.account.update({ where: { id: accountId }, data: { password: "hash-diubah-oleh-tes" } });
      const corrected = await seeded.report.findFirstOrThrow({
        where: { ownerId: accountId, finding: "disease_powdery_mildew" },
        orderBy: { id: "asc" },
      });
      await seeded.report.update({
        where: { id: corrected.id },
        data: { reviewNote: "Koreksi PPL", reviewRevision: 2 },
      });

      expect(await run("scripts/seed.ts")).toContain("59 laporan");
      expect(await run("scripts/seed.ts")).toContain("59 laporan");

      const account = await seeded.account.findUniqueOrThrow({ where: { id: accountId } });
      expect(account.password).toBe("hash-diubah-oleh-tes");
      expect(await seeded.user.findUnique({ where: { id: accountId } })).toMatchObject({
        phoneNumber: "+62895363116378", phoneNumberVerified: true,
      });
      expect(await seeded.report.findUnique({ where: { id: corrected.id } })).toMatchObject({
        reviewNote: "Koreksi PPL",
        reviewRevision: 2,
      });
      expect(await seeded.educationArticle.count({ where: { status: "published" } })).toBe(6);
      expect(await seeded.educationArticle.count({ where: { status: "draft" } })).toBe(1);
      expect(await seeded.educationArticle.count({ where: { thumbnailImageId: { not: null } } })).toBe(7);
      expect(await seeded.educationImage.count()).toBe(7);
      expect(await seeded.report.count()).toBe(59);
      expect(await seeded.report.count({ where: { isDemo: true } })).toBe(59);
      expect(await seeded.plot.count({ where: { ownerId: accountId } })).toBe(8);
      expect(await seeded.plot.count()).toBe(8);
      expect(await seeded.report.count({ where: { ownerId: accountId } })).toBe(59);
      expect(await seeded.survey.count()).toBe(1);
      expect(await seeded.surveyReport.count()).toBe(1);
      expect(await seeded.reportClarification.count()).toBe(1);
      expect(await seeded.alertRecipient.count({ where: { ownerId: accountId } })).toBe(8);
      expect(await seeded.aidAllocation.count()).toBe(4);
      expect(await seeded.aidDelivery.count()).toBe(5);
      expect(await seeded.aidDelivery.count({ where: { voidedAt: { not: null } } })).toBe(1);
      const clusters = await seeded.$queryRaw<
        { finding: string; points: number; distinctPoints: number; covered: boolean }[]
      >`
        SELECT r.finding::text, count(*)::int AS points, count(DISTINCT ST_AsEWKB(r.geom))::int AS "distinctPoints",
          bool_and(ST_Covers(d.geom, r.geom)) AS covered
        FROM reports r JOIN districts d ON d.id = r.district_id
        WHERE r.is_demo AND r.status = 'verified'
          AND r.observed_at BETWEEN now() - INTERVAL '7 days' AND now()
          AND ((r.district_id = '32-15-20' AND r.crop = 'corn' AND r.finding = 'disease_common_rust')
            OR (r.district_id = '32-15-06' AND r.crop = 'chili' AND r.finding = 'disease_powdery_mildew'))
        GROUP BY r.finding ORDER BY r.finding::text
      `;
      expect(clusters).toEqual([
        { finding: "disease_common_rust", points: 5, distinctPoints: 5, covered: true },
        { finding: "disease_powdery_mildew", points: 4, distinctPoints: 4, covered: true },
      ]);
    } finally {
      await seeded.$disconnect();
    }
  });

  test("initializes the jury database once and keeps its original demo points for 14 days", async () => {
    const rejected = await runSeedScript({
      DATABASE_URL: "postgresql://vector_web:invalid@postgres-db:5432/vector_web",
      VEKTOR_ALLOW_REMOTE_DEMO_SEED: "1",
    }, "scripts/setup-db.ts", ["--jury"]);
    expect(rejected.exitCode).not.toBe(0);
    expect(rejected.stderr).toContain("vector_web_jury");

    await adminClient.$executeRawUnsafe(`CREATE DATABASE "${juryDbName}"`);
    const seedUrl = dbUrlFor(juryDbName);
    const env = { DATABASE_URL: seedUrl, VEKTOR_TEST_SEED_URL: seedUrl };
    const initial = await runSeedScript(env, "scripts/setup-db.ts", ["--jury"]);
    expect(initial.exitCode, initial.stderr).toBe(0);
    expect(initial.stdout).toContain("59 laporan");

    const jury = makeClient(seedUrl);
    try {
      expect(await jury.user.findMany({
        select: { role: true, phoneNumber: true, phoneNumberVerified: true }, orderBy: { role: "asc" },
      })).toEqual([
        { role: "admin", phoneNumber: "+6285367271303", phoneNumberVerified: true },
        { role: "farmer", phoneNumber: "+62895363116378", phoneNumberVerified: true },
        { role: "officer", phoneNumber: "+6282377341268", phoneNumberVerified: true },
      ]);
      const marker = await jury.activityLog.findUniqueOrThrow({ where: { id: jurySeedId } });
      const { dueAt } = await jury.survey.findUniqueOrThrow({ where: { id: demoSurveyId } });
      expect(dueAt.getTime() - marker.createdAt.getTime()).toBe(14 * 86_400_000);

      const ordinaryId = demoId(4);
      await jury.report.update({ where: { id: ordinaryId }, data: { isDemo: false, reviewNote: "Catatan juri" } });
      await jury.user.update({ where: { id: "vektor-demo-farmer-petani" }, data: { name: "Nama hasil penilaian" } });
      const again = await runSeedScript(env, "scripts/setup-db.ts", ["--jury"]);
      expect(again.exitCode, again.stderr).toBe(0);
      expect(again.stdout).toContain("Perubahan juri dipertahankan");
      expect(await jury.report.count()).toBe(59);
      expect(await jury.report.findUnique({ where: { id: ordinaryId } })).toMatchObject({ isDemo: false, reviewNote: "Catatan juri" });
      expect(await jury.user.findUnique({ where: { id: "vektor-demo-farmer-petani" } })).toMatchObject({ name: "Nama hasil penilaian" });
      expect(await jury.activityLog.findUnique({ where: { id: jurySeedId } })).toMatchObject({ createdAt: marker.createdAt });

      const probe = await runSeedScript(env, "tests/integration/helpers/jury-radar-probe.ts", [
        new Date(marker.createdAt.getTime() + 21 * 3_600_000).toISOString(),
        new Date(dueAt.getTime() - 1_000).toISOString(),
        dueAt.toISOString(),
      ]);
      expect(probe.exitCode, probe.stderr).toBe(0);
      const result = JSON.parse(probe.stdout) as {
        demoActiveUntil?: string;
        observations: Array<{ points: string[]; cluster: { count: number; clustered: boolean } | null }>;
      };
      expect(result.demoActiveUntil).toBe(dueAt.toISOString());
      const [first, last, expired] = result.observations;
      expect(first.points).toContain(ordinaryId);
      expect(last.points).not.toContain(ordinaryId);
      expect(last.points).toEqual(first.points.filter((id) => id !== ordinaryId));
      expect(first.cluster).toEqual({ count: 5, clustered: true });
      expect(last.cluster).toEqual(first.cluster);
      expect(expired).toEqual({ points: [], cluster: null });
    } finally {
      await jury.$disconnect();
    }
  });
});
