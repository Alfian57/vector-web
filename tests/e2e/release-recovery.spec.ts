import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { db } from "../../lib/server/db";
import { districtOffsetPoint } from "../integration/helpers/report-fixtures";
import { runReleaseCompose } from "../release/compose-control";

const farmerId = "vektor-demo-farmer-petani";
const datasetId = "vector-web-jury-2026";
const appOrigin = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000").origin;

async function signIn(context: BrowserContext) {
  const response = await context.request.post("/api/auth/sign-in/email", {
    headers: { Origin: appOrigin, "x-forwarded-for": "fd00:1:2:3:4:5:6:7" },
    data: { email: "petani@gmail.com", password: "password" },
  });
  expect(response.ok(), `Farmer sign-in returned HTTP ${response.status()}.`).toBe(true);
  const sessionResponse = await context.request.get("/api/session");
  expect(sessionResponse.ok()).toBe(true);
  expect(sessionResponse.headers()["x-vektor-dataset"]).toBe(datasetId);
}

async function queueReport(page: Page, id: string, photo: Uint8Array, point: { longitude: number; latitude: number }) {
  await page.evaluate(({ id, photo, point, farmerId, datasetId }) => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(["accounts", "queue"], "readwrite");
      transaction.objectStore("accounts").put({
        key: "account",
        account: { id: farmerId, name: "Petani Demo", role: "farmer", whatsappLinked: true },
        datasetId,
      });
      transaction.objectStore("queue").put({
        id,
        ownerId: farmerId,
        datasetId,
        report: {
          id,
          observedAt: new Date(Date.now() - 5000).toISOString(),
          longitude: point.longitude,
          latitude: point.latitude,
          crop: "chili",
          finding: "disease_powdery_mildew",
          notes: "Laporan pemulihan jaringan release lab.",
        },
        photo: new Blob([new Uint8Array(photo)], { type: "image/jpeg" }),
      });
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), { id, photo: [...photo], point, farmerId, datasetId });
}

async function readQueue(page: Page, id: string) {
  return page.evaluate((reportId) => new Promise<{ id?: string; photoBytes?: number }>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(["queue"], "readonly");
      const request = transaction.objectStore("queue").get(reportId);
      request.onsuccess = () => {
        const value = request.result;
        resolve(value ? { id: value.id, photoBytes: value.photo.size } : {});
        database.close();
      };
      request.onerror = () => reject(request.error);
    };
  }), id);
}

async function waitForDatabase(context: BrowserContext) {
  await expect.poll(async () => {
    const response = await context.request.get("/api/session").catch(() => null);
    return response?.status() ?? 0;
  }, { timeout: 60_000, intervals: [500, 1000, 1500, 2000] }).toBe(200);
}

test("keeps a report through database loss, syncs it once, and survives app/worker restart", async ({ page, context }) => {
  test.skip(process.env.VECTOR_RELEASE_RECOVERY !== "1", "Runs only inside the isolated release Compose lab.");
  await signIn(context);
  const secondTab = await context.newPage();
  await Promise.all([page.goto("/radar/reports"), secondTab.goto("/radar/reports")]);
  await expect(page.getByRole("heading", { name: "Laporan saya" })).toBeVisible();
  await expect(secondTab.getByRole("heading", { name: "Laporan saya" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Buka antrean perangkat, \d+ laporan tersimpan/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  const id = randomUUID();
  const point = await districtOffsetPoint("32-15-04");
  const photo = await sharp({
    create: { width: 36, height: 36, channels: 3, background: { r: 35, g: 104, b: 54 } },
  }).jpeg().toBuffer();
  await context.setOffline(true);
  await queueReport(page, id, new Uint8Array(photo), point);
  const previousAlertCount = await db().alert.count();
  const previousWorkerTime = await db().workerJobStatus.findUnique({ where: { job: "radar" }, select: { lastSuccessAt: true } });

  await runReleaseCompose(["stop", "db"]);
  const unavailable = await context.request.get("/api/radar");
  expect(unavailable.status()).toBe(503);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Laporan saya" })).toBeVisible();
  await page.getByRole("button", { name: /Buka antrean perangkat/ }).click();
  await expect(page.getByText("Menunggu sinkronisasi")).toBeVisible();
  expect(await readQueue(page, id)).toMatchObject({ id, photoBytes: photo.byteLength });

  await context.setOffline(false);
  await runReleaseCompose(["start", "db"]);
  await waitForDatabase(context);
  await Promise.all([page.reload(), secondTab.reload()]);
  await expect.poll(async () => await db().report.count({ where: { clientId: id, ownerId: farmerId } }), {
    timeout: 90_000,
    intervals: [1000, 2000, 3000],
  }).toBe(1);
  await expect.poll(async () => (await readQueue(page, id)).id, { timeout: 45_000 }).toBeUndefined();
  const report = await db().report.findUnique({ where: { ownerId_clientId: { ownerId: farmerId, clientId: id } }, include: { photo: true } });
  expect(report?.photo?.image).toBeTruthy();
  const savedPhoto = await sharp(Buffer.from(report!.photo!.image)).metadata();
  expect(savedPhoto).toMatchObject({ format: "jpeg", width: 36, height: 36 });

  const replay = await context.request.post("/api/reports", {
    headers: { Origin: appOrigin, "x-vektor-account": farmerId, "x-vektor-dataset": datasetId },
    multipart: {
      report: JSON.stringify({
        id,
        observedAt: report!.observedAt.toISOString(),
        longitude: point.longitude,
        latitude: point.latitude,
        crop: "chili",
        finding: "disease_powdery_mildew",
        notes: "Laporan pemulihan jaringan release lab.",
      }),
      photo: { name: "daun.jpg", mimeType: "image/jpeg", buffer: photo },
    },
  });
  expect(replay.status()).toBe(200);
  expect(await db().report.count({ where: { clientId: id, ownerId: farmerId } })).toBe(1);

  const conflict = await context.request.post("/api/reports", {
    headers: { Origin: appOrigin, "x-vektor-account": farmerId, "x-vektor-dataset": datasetId },
    multipart: {
      report: JSON.stringify({
        id,
        observedAt: report!.observedAt.toISOString(),
        longitude: point.longitude,
        latitude: point.latitude,
        crop: "chili",
        finding: "disease_powdery_mildew",
        notes: "Payload berbeda untuk UUID yang sudah dipakai.",
      }),
      photo: { name: "daun.jpg", mimeType: "image/jpeg", buffer: photo },
    },
  });
  expect(conflict.status()).toBe(409);

  const beforeRestart = await db().workerJobStatus.findUnique({ where: { job: "radar" }, select: { lastSuccessAt: true } });
  await runReleaseCompose(["restart", "app", "worker"]);
  await waitForDatabase(context);
  await expect.poll(async () => {
    const status = await db().workerJobStatus.findUnique({ where: { job: "radar" }, select: { lastSuccessAt: true } });
    return Boolean(status?.lastSuccessAt && status.lastSuccessAt > (beforeRestart?.lastSuccessAt ?? previousWorkerTime?.lastSuccessAt ?? new Date(0)));
  }, { timeout: 90_000, intervals: [1500, 3000, 5000] }).toBe(true);
  expect(await db().alert.count()).toBe(previousAlertCount);
  await page.close();
  await secondTab.close();
});
