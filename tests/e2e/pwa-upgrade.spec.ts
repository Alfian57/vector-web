import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { PrismaClient } from "../../generated/prisma/client";
import { db } from "../../lib/server/db";
import { districtOffsetPoint } from "../integration/helpers/report-fixtures";
import { origin, testClientIp } from "./helpers/pilot-fixtures";

const farmerId = "vektor-demo-farmer-petani";
const officerEmail = "petugas@gmail.com";
const farmerEmail = "petani@gmail.com";
const password = "password";
const farmerReportKey = (clientId: string) => ({ ownerId_clientId: { ownerId: farmerId, clientId } });

async function signIn(context: BrowserContext, email: string, label: string) {
  const response = await context.request.post("/api/auth/sign-in/email", {
    headers: { ...origin, "x-forwarded-for": testClientIp(label) },
    data: { email, password },
  });
  expect(response.ok(), `Sign-in failed with HTTP ${response.status()}.`).toBe(true);
  const sessionResponse = await context.request.get("/api/session");
  expect(sessionResponse.ok()).toBe(true);
  return (await sessionResponse.json()) as { id: string; role: string };
}

async function createV3Database(page: Page, report: unknown, photoBytes: number[]) {
  await page.evaluate(
    async ({ report, photoBytes, farmerId }) => {
      const packageResponse = await fetch("/api/map-package");
      if (!packageResponse.ok) throw new Error("Map package metadata was not available.");
      const mapPackageValue: unknown = await packageResponse.json();
      if (
        !mapPackageValue || typeof mapPackageValue !== "object" ||
        !("url" in mapPackageValue) || typeof mapPackageValue.url !== "string" ||
        !("version" in mapPackageValue) || typeof mapPackageValue.version !== "string" ||
        !("bytes" in mapPackageValue) || typeof mapPackageValue.bytes !== "number"
      ) throw new Error("Map package metadata was invalid.");
      const mapPackage = { url: mapPackageValue.url, version: mapPackageValue.version, bytes: mapPackageValue.bytes };
      const mapResponse = await fetch(mapPackage.url);
      if (!mapResponse.ok) throw new Error("Map package file was not available.");
      const mapFile = await mapResponse.blob();
      return new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open("vektor", 3);
        opening.onupgradeneeded = () => {
          const database = opening.result;
          const queue = database.createObjectStore("queue", { keyPath: "id" });
          queue.createIndex("ownerId", "ownerId");
          database.createObjectStore("maps", { keyPath: "key" });
          database.createObjectStore("accounts", { keyPath: "key" });
          database.createObjectStore("snapshots", { keyPath: "key" });
          const sent = database.createObjectStore("sent", { keyPath: "id" });
          sent.createIndex("ownerId", "ownerId");
          const surveys = database.createObjectStore("surveys", { keyPath: "key" });
          surveys.createIndex("ownerId", "ownerId");
        };
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const database = opening.result;
          const transaction = database.transaction(["accounts", "queue", "maps"], "readwrite");
          transaction.objectStore("accounts").put({
            key: "account",
            account: { id: farmerId, name: "Petani demo", role: "farmer", whatsappLinked: true },
            signOutMarker: null,
          });
          transaction.objectStore("queue").put({
            id: (report as { id: string }).id,
            ownerId: farmerId,
            report,
            photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
          });
          transaction.objectStore("maps").put({
            key: "karawang",
            url: mapPackage.url,
            version: mapPackage.version,
            bytes: mapPackage.bytes,
            file: mapFile,
          });
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      });
    },
    { report, photoBytes, farmerId },
  );
}

async function readOfflineState(page: Page, reportId: string) {
  return page.evaluate((id) => new Promise<{
    queue?: { id: string; photoBytes: number };
    sent?: { id: string; datasetId?: string };
    account?: { datasetId?: string };
    map?: { version: string; bytes: number; fileBytes: number; signature: string };
  }>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(["accounts", "queue", "maps", "sent"], "readonly");
      const state: {
        queue?: { id: string; photoBytes: number };
        sent?: { id: string; datasetId?: string };
        account?: { datasetId?: string };
        map?: { version: string; bytes: number; fileBytes: number; signature: string };
      } = {};
      const accountRequest = transaction.objectStore("accounts").get("account");
      accountRequest.onsuccess = () => { state.account = accountRequest.result; };
      const queuedRequest = transaction.objectStore("queue").get(id);
      queuedRequest.onsuccess = () => {
        if (queuedRequest.result) {
          state.queue = {
            id: queuedRequest.result.id,
            photoBytes: queuedRequest.result.photo.size,
          };
        }
      };
      const sentRequest = transaction.objectStore("sent").get(id);
      sentRequest.onsuccess = () => { state.sent = sentRequest.result; };
      const mapRequest = transaction.objectStore("maps").get("karawang");
      let map: { version: string; bytes: number; file: Blob } | undefined;
      mapRequest.onsuccess = () => { map = mapRequest.result; };
      transaction.oncomplete = async () => {
        if (map) {
          state.map = {
            version: map.version,
            bytes: map.bytes,
            fileBytes: map.file.size,
            signature: await map.file.slice(0, 7).text(),
        };
        }
        database.close();
        resolve(state);
      };
      transaction.onerror = () => reject(transaction.error);
    };
  }), reportId);
}

async function writeQueueItem(page: Page, report: unknown, photoBytes: number[], datasetId: string) {
  await page.evaluate(({ report, photoBytes, datasetId, farmerId }) => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(["queue", "accounts"], "readwrite");
      transaction.objectStore("queue").put({
        id: (report as { id: string }).id,
        ownerId: farmerId,
        datasetId,
        report,
        photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
      });
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), { report, photoBytes, datasetId, farmerId });
}

function makeReport(id: string, point: { longitude: number; latitude: number }) {
  return {
    id,
    observedAt: new Date(Date.now() - 5_000).toISOString(),
    longitude: point.longitude,
    latitude: point.latitude,
    crop: "chili",
    finding: "disease_powdery_mildew",
    notes: "Draf antrean dari tes upgrade storage.",
  };
}

test("upgrades a v3 offline database without losing a photo or map and syncs the report once", async ({ page, context }) => {
  const id = randomUUID();
  const point = await districtOffsetPoint("32-15-04");
  const photo = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 32, g: 100, b: 40 } } })
    .jpeg()
    .toBuffer();
  const signedIn = await signIn(context, farmerEmail, "pwa-v3-upgrade");
  expect(signedIn).toMatchObject({ id: farmerId, role: "farmer" });

  await page.goto("/");
  await createV3Database(page, makeReport(id, point), [...photo]);
  await page.goto("/radar");
  await expect(page.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible();

  await expect.poll(async () => {
    const state = await readOfflineState(page, id);
    if (!state.sent || state.queue) return false;
    const saved = await db().report.findUnique({ where: farmerReportKey(id), select: { id: true, photo: { select: { image: true } } } });
    return Boolean(saved?.photo?.image.byteLength);
  }, { timeout: 45_000 }).toBe(true);

  const state = await readOfflineState(page, id);
  expect(state).toMatchObject({
    account: { datasetId: "vector-web" },
    sent: { id, datasetId: "vector-web" },
  });
  expect(state.queue).toBeUndefined();
  expect(state.map?.fileBytes).toBeGreaterThan(0);
  expect(state.map?.signature).toBe("PMTiles");
  expect(state.map?.bytes).toBe(state.map?.fileBytes);
  const saved = await db().report.findUnique({ where: farmerReportKey(id), select: { id: true, photo: { select: { image: true } } } });
  expect(saved?.photo?.image.byteLength).toBeGreaterThan(0);
});

test("isolates queued reports and PPL copies when the same origin changes database", async ({ browser, baseURL }) => {
  test.skip(process.env.VECTOR_DATASET_SWITCH_TEST !== "1", "Runs in the isolated release Compose lab.");
  const databaseBUrl = process.env.VEKTOR_DATASET_B_DATABASE_URL;
  const controlToken = process.env.VECTOR_PROXY_CONTROL_TOKEN;
  if (!databaseBUrl || !controlToken) throw new Error("Dataset-switch release test is missing its isolated lab settings.");

  const farmer = await browser.newContext({ baseURL });
  const officer = await browser.newContext({ baseURL });
  const farmerPage = await farmer.newPage();
  const officerPage = await officer.newPage();
  const reportAId = randomUUID();
  const reportBId = randomUUID();
  const point = await districtOffsetPoint("32-15-04");
  const photo = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 24, g: 90, b: 36 } } })
    .jpeg()
    .toBuffer();
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseBUrl, max: 2, connectionTimeoutMillis: 3000 }) });

  try {
    const farmerSessionA = await signIn(farmer, farmerEmail, "dataset-switch-farmer-a");
    const officerSessionA = await signIn(officer, officerEmail, "dataset-switch-officer-a");
    expect(farmerSessionA.id).toBe(farmerId);
    expect(officerSessionA.role).toBe("officer");
    await farmerPage.goto("/radar");
    await expect(farmerPage.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible();
    await writeQueueItem(farmerPage, makeReport(reportAId, point), [...photo], "vector-web");

    await officerPage.goto("/ppl/surveys");
    await officerPage.getByRole("button", { name: "Siapkan survei offline" }).click();
    await expect(officerPage.getByText("Daftar survei dan peta siap dibuka offline.")).toBeVisible({ timeout: 30_000 });

    const switchResponse = await farmer.request.post("/__vector-test/switch", {
      headers: { "x-vector-proxy-token": controlToken },
      data: { target: "b" },
    });
    expect(switchResponse.ok()).toBe(true);
    await signIn(farmer, farmerEmail, "dataset-switch-farmer-b");
    await signIn(officer, officerEmail, "dataset-switch-officer-b");
    await farmerPage.reload();
    await expect(farmerPage.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible();
    await farmerPage.getByRole("link", { name: "Lihat antrean laporan" }).click();
    await expect(farmerPage.getByRole("heading", { name: "Laporan saya" })).toBeVisible();
    await expect(farmerPage.getByRole("dialog", { name: "Antrean perangkat" })).toBeVisible();
    await expect(farmerPage.getByText("Draf berasal dari database lain. Draf tetap tersimpan di perangkat.")).toBeVisible();

    const staleClient = await farmerPage.evaluate(async (ownerId) => {
      const response = await fetch("/api/reports", { method: "POST", headers: { "x-vektor-account": ownerId } });
      return { status: response.status, body: await response.json() };
    }, farmerSessionA.id);
    expect(staleClient).toMatchObject({ status: 409, body: { code: "DATASET_CHANGED" } });
    expect(await admin.report.findUnique({ where: farmerReportKey(reportAId) })).toBeNull();

    await officerPage.goto("/offline?view=ppl");
    await expect(officerPage.getByText("Salinan survei tidak tersedia.", { exact: false })).toBeVisible();
    await expect(officerPage.getByRole("rowheader", { name: /Petak Jagung Tanggul Timur/ })).toHaveCount(0);

    const sessionB = await farmerPage.evaluate(async () => {
      const response = await fetch("/api/session", { cache: "no-store" });
      return { datasetId: response.headers.get("x-vektor-dataset"), account: await response.json() };
    });
    expect(sessionB.datasetId).toBe("vector-web-jury-2026");
    if (!sessionB.datasetId) throw new Error("Database B did not expose its dataset identifier.");
    await writeQueueItem(farmerPage, makeReport(reportBId, point), [...photo], sessionB.datasetId);
    await farmerPage.reload();
    await expect.poll(async () => Boolean(await admin.report.findUnique({ where: farmerReportKey(reportBId) })), { timeout: 45_000 }).toBe(true);
    const reportB = await admin.report.findUnique({ where: farmerReportKey(reportBId), select: { id: true, photo: { select: { image: true } } } });
    expect(reportB?.photo?.image.byteLength).toBeGreaterThan(0);
    expect(await admin.report.count({ where: { ownerId: farmerId, clientId: reportBId } })).toBe(1);
    expect(await db().report.findUnique({ where: farmerReportKey(reportBId) })).toBeNull();
  } finally {
    await admin.$disconnect();
    await farmer.close();
    await officer.close();
  }
});
