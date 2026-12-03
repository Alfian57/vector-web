import { hashPassword } from "better-auth/crypto";
import { db } from "../lib/server/db";
import { logSystemEvent } from "../lib/server/logger";
import { bumpRevision, recomputeRadar } from "../lib/server/radar";
import { seedAccounts, prepareSeedAvatars } from "./seed/accounts";
import { seedEducation, educationArticles, prepareEducationThumbnails } from "./seed/education";
import { prepareReportPhotos, seedPlots, seedReports } from "./seed/reports";
import { seedInbox } from "./seed/inbox";
import { seedFollowUps } from "./seed/follow-ups";
import { seedSurveyAndClarification } from "./seed/surveys";
import { seedAid } from "./seed/aid";
import { demoAccounts, demoPassword } from "./seed/shared";
import { districts, reports, plots, juryPlots, allocations } from "./seed-data";

function requireSeedDatabase() {
  const connection = process.env.DATABASE_URL?.trim();
  const url = URL.parse(connection ?? "");
  if (url?.protocol === "postgresql:" || url?.protocol === "postgres:") {
    const loopback = ["localhost", "127.0.0.1"].includes(url.hostname);
    const local =
      url.pathname === "/vektor" &&
      ((loopback && url.port === "5433") || (url.hostname === "db" && url.port === "5432"));
    const isolated =
      loopback &&
      ["/vektor_test", "/vektor_test_seed"].includes(url.pathname) &&
      url.port !== "5433" &&
      process.env.VEKTOR_TEST_SEED_URL === connection;
    const explicitlyAllowedProduction =
      process.env.VEKTOR_ALLOW_REMOTE_DEMO_SEED === "1" &&
      url.hostname === "postgres-db" &&
      url.port === "5432" &&
      url.username === "vector_web" &&
      Boolean(url.password) &&
      url.pathname === "/vector_web";
    if (local || isolated || explicitlyAllowedProduction) return;
  }
  throw new Error(
    "Seeder memerlukan database VEKTOR lokal pada port 5433, layanan db di Compose, atau opt-in deployment production yang valid.",
  );
}

export async function seedDemo({ onlyIfEmpty = false } = {}) {
  requireSeedDatabase();
  const prisma = db();
  try {
    const seeded = await prisma.$transaction(
      async (client) => {
        await client.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(280582)`;
        if (onlyIfEmpty && (await client.user.findFirst({ select: { id: true } }))) return false;

        const districtIds = Object.values(districts);
        if ((await client.district.count({ where: { id: { in: districtIds } } })) !== districtIds.length) {
          throw new Error("Batas kecamatan belum lengkap. Jalankan db:migrate terlebih dahulu.");
        }
        const [passwordHash, photos, avatars, thumbnails] = await Promise.all([
          hashPassword(demoPassword),
          prepareReportPhotos(),
          prepareSeedAvatars(),
          prepareEducationThumbnails(),
        ]);
        await seedAccounts(client, passwordHash, avatars);
        await seedEducation(client, thumbnails);
        await seedPlots(client);
        await seedReports(client, photos);
        await seedInbox(client);
        await seedSurveyAndClarification(client);
        await seedFollowUps(client);
        await seedAid(client);
        if (!(await recomputeRadar(client, { notify: false }))) await bumpRevision(client);
        return true;
      },
      { timeout: 60_000 },
    );
    if (!seeded) {
      console.log("Database sudah berisi akun. Seed otomatis dilewati.");
      return;
    }
    await logSystemEvent("seed", "demo_seed_completed", "info", "success");
    console.log(
      `Demo VEKTOR siap: ${demoAccounts.length} akun, ${educationArticles.length} artikel, ${reports.length} laporan, ${plots.length + juryPlots.length} petak, dan ${allocations.length} alokasi bantuan.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.main) {
  if (process.argv.length > 2) throw new Error("Jalankan bun run db:seed untuk mengisi seluruh data contoh.");
  await seedDemo();
}
