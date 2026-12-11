import { hashPassword } from "better-auth/crypto";
import { db, type DatabaseTransaction } from "../lib/server/db";
import { isIsolatedSeedDatabase, isJuryDatabase, juryDemoEnd, jurySeedId } from "../lib/server/jury-demo";
import { logSystemEvent } from "../lib/server/logger";
import { bumpRevision, recomputeRadar } from "../lib/server/radar";
import { seedAccounts, prepareSeedAvatars } from "./seed/accounts";
import { seedEducation, educationArticles, prepareEducationThumbnails } from "./seed/education";
import { prepareReportPhotos, seedPlots, seedReports } from "./seed/reports";
import { seedInbox } from "./seed/inbox";
import { seedFollowUps } from "./seed/follow-ups";
import { demoSurveyId, seedSurveyAndClarification } from "./seed/surveys";
import { seedAid } from "./seed/aid";
import { ago, demoAccounts, demoPassword } from "./seed/shared";
import { districts, reports, plots, juryPlots, allocations } from "./seed-data";

function requireSeedDatabase({ jury = false } = {}) {
  const connection = process.env.DATABASE_URL?.trim() ?? "";
  const url = URL.parse(connection);
  if (url?.protocol === "postgresql:" || url?.protocol === "postgres:") {
    const loopback = ["localhost", "127.0.0.1"].includes(url.hostname);
    const local =
      url.pathname === "/vektor" &&
      ((loopback && url.port === "5433") || (url.hostname === "db" && url.port === "5432"));
    const isolated = isIsolatedSeedDatabase(url, connection);
    const allowedJury = process.env.VEKTOR_ALLOW_REMOTE_DEMO_SEED === "1" && isJuryDatabase(url);
    if (jury && (allowedJury || isolated) && juryDemoEnd()) return;
    if (jury && (allowedJury || isolated)) throw new Error("Isi VEKTOR_JURY_END_AT sebelum menyiapkan database lomba.");
    const explicitlyAllowedProduction =
      process.env.VEKTOR_ALLOW_REMOTE_DEMO_SEED === "1" &&
      url.hostname === "postgres-db" &&
      url.port === "5432" &&
      url.username === "vector_web" &&
      Boolean(url.password) &&
      url.pathname === "/vector_web";
    if (!jury && (local || isolated || explicitlyAllowedProduction || allowedJury)) return;
  }
  throw new Error(
    jury
      ? "Setup lomba memerlukan database vector_web_jury yang diizinkan atau database uji terisolasi."
      : "Seeder memerlukan database VEKTOR lokal pada port 5433, layanan db di Compose, atau opt-in deployment production yang valid.",
  );
}

export function requireJurySeedTarget() {
  requireSeedDatabase({ jury: true });
}

async function verifyJurySeed(client: DatabaseTransaction, end: Date) {
  const [accounts, plotCount, reportCount, survey, articleCount, aidCount, clarificationCount, surveyReportCount] = await Promise.all([
    client.user.findMany({
      select: { id: true, email: true, role: true, emailVerified: true, phoneNumber: true, phoneNumberVerified: true },
    }),
    client.plot.count(),
    client.report.count({ where: { isDemo: true } }),
    client.survey.findUnique({ where: { id: demoSurveyId }, select: { dueAt: true, closedAt: true, targetPlots: true } }),
    client.educationArticle.count({ where: { thumbnailImageId: { not: null } } }),
    client.aidAllocation.count(),
    client.reportClarification.count({ where: { respondedAt: null } }),
    client.surveyReport.count({ where: { surveyId: demoSurveyId, report: { status: "verified" } } }),
  ]);
  const matchingAccounts = demoAccounts.every((demo) => {
    const account = accounts.find(({ id }) => id === demo.id);
    return account?.email === demo.email && account.role === demo.role && account.emailVerified &&
      account.phoneNumber === demo.phoneNumber && account.phoneNumberVerified;
  });
  if (accounts.length !== demoAccounts.length || !matchingAccounts) {
    throw new Error("Akun demo atau verifikasi WhatsApp belum lengkap.");
  }
  if (
    plotCount !== plots.length + juryPlots.length || reportCount !== reports.length ||
    articleCount !== educationArticles.length || aidCount !== allocations.length || !clarificationCount ||
    survey?.dueAt.getTime() !== end.getTime() || survey.closedAt || survey.targetPlots !== 3 || surveyReportCount !== 1
  ) {
    throw new Error("Data simulasi penjurian belum lengkap.");
  }
}

export async function seedDemo({ onlyIfEmpty = false } = {}) {
  requireSeedDatabase();
  const connection = URL.parse(process.env.DATABASE_URL?.trim() ?? "");
  const juryEnd = juryDemoEnd();
  if (connection && isJuryDatabase(connection) && !juryEnd) requireJurySeedTarget();
  const prisma = db();
  try {
    const seeded = await prisma.$transaction(
      async (client) => {
        await client.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(280582)`;
        if (juryEnd) {
          if (await client.activityLog.findUnique({ where: { id: jurySeedId }, select: { id: true } })) return false;
          if (await client.user.findFirst({ select: { id: true } })) throw new Error("Seed awal penjurian memerlukan database tanpa akun.");
          if (juryEnd.getTime() <= Date.now()) throw new Error("Periode penjurian telah berakhir.");
        } else if (onlyIfEmpty && (await client.user.findFirst({ select: { id: true } }))) return false;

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
        await seedSurveyAndClarification(client, juryEnd);
        await seedFollowUps(client);
        await seedAid(client);
        if (juryEnd) {
          await verifyJurySeed(client, juryEnd);
          await client.activityLog.create({ data: {
            id: jurySeedId,
            kind: "system",
            category: "seed",
            action: "demo_jury_seed_completed",
            outcome: "success",
            summary: "Data simulasi penjurian disiapkan.",
            createdAt: ago(0),
          } });
        }
        if (!(await recomputeRadar(client, { notify: false }))) await bumpRevision(client);
        return true;
      },
      { timeout: 60_000 },
    );
    if (!seeded) {
      console.log(juryEnd ? "Data penjurian sudah disiapkan. Perubahan juri dipertahankan." : "Database sudah berisi akun. Seed otomatis dilewati.");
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
