import type { DatabaseTransaction } from "../../lib/server/db";
import { demoSurveyId } from "../../lib/server/jury-demo";
import { districts } from "../seed-data";
import { ago, demoId, farmer, officer } from "./shared";

export async function seedSurveyAndClarification(client: DatabaseTransaction, dueAt = ago(-48)) {
  const surveyId = demoSurveyId;
  await client.$executeRaw`
    INSERT INTO surveys (id, district_id, crop, finding, target_plots, due_at, created_at, author_id)
    VALUES (${surveyId}::uuid, ${districts.tempuran}, 'corn', 'disease_common_rust', 3,
      ${dueAt.toISOString()}::timestamptz, ${ago(36).toISOString()}::timestamptz, ${officer.id})
    ON CONFLICT (id) DO NOTHING
  `;
  const plotId = demoId(540);
  const plot = await client.plot.findUniqueOrThrow({
    where: { id: plotId, ownerId: farmer.id },
    select: { name: true },
  });
  await client.surveyReport.upsert({
    where: { reportId: demoId(505) },
    create: { reportId: demoId(505), surveyId, plotId, plotName: plot.name },
    update: {},
  });
  const surveyAlertId = demoId(601);
  await client.alert.upsert({
    where: { id: surveyAlertId },
    create: {
      id: surveyAlertId,
      surveyId,
      authorId: officer.id,
      districtId: districts.tempuran,
      title: "Demo · Undangan survei jagung",
      body: "Periksa petak jagung di Tempuran dan kirim hasil pengamatan.",
      createdAt: ago(36),
    },
    update: {},
  });
  const reportId = demoId(3);
  const clarificationId = demoId(602);
  const clarificationAlertId = demoId(603);
  const report = await client.report.findUniqueOrThrow({
    where: { id: reportId, ownerId: farmer.id },
    select: { status: true, districtId: true },
  });
  if (report.status === "pending" && !(await client.reportClarification.count({ where: { reportId } }))) {
    await client.reportClarification.create({
      data: {
        id: clarificationId,
        reportId,
        officerId: officer.id,
        message: "Tambahkan foto daun dari jarak dekat atau jelaskan bagian tanaman yang berubah.",
        requestedAt: ago(12),
      },
    });
    await client.alert.create({
      data: {
        id: clarificationAlertId,
        clarificationId,
        authorId: officer.id,
        districtId: report.districtId,
        title: "Demo · Lengkapi laporan Tempuran",
        body: "PPL meminta keterangan atau foto tambahan pada laporan Anda.",
        createdAt: ago(12),
      },
    });
  }
  const alertIds = [surveyAlertId];
  if (await client.alert.count({ where: { id: clarificationAlertId } })) alertIds.push(clarificationAlertId);
  await client.alertRecipient.createMany({
    data: alertIds.map((alertId) => ({ alertId, ownerId: farmer.id })),
    skipDuplicates: true,
  });
}
