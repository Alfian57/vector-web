import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { devices, expect, test } from "@playwright/test";
import sharp from "sharp";
import type { FollowUpEntry, Page, RadarSnapshot, ReviewEntry } from "../../lib/domain";
import type { QueuedReport } from "../../lib/pwa/storage";
import { db } from "../../lib/server/db";
import { deliverPush } from "../../lib/server/jobs";
import { account, baseURL, createPhoneGenerator, origin, password, receivedCode } from "./helpers/pilot-fixtures";

const phone = createPhoneGenerator(0);
const verified = { status: "verified", finding: "blast", severity: "mild", note: "" };

test.afterAll(async () => {
  await db().$disconnect();
});

test("mobile offline reporting, private photos, live review and area alerts", async ({ browser }) => {
  test.setTimeout(180_000);
  const mobile = await browser.newContext({ ...devices["Pixel 7"], baseURL });
  const other = await browser.newContext({ baseURL });
  const staff = await browser.newContext({ baseURL });
  const mobilePage = await mobile.newPage();
  const officerPage = await staff.newPage();
  const phones = [phone(), phone(), phone()];
  const [point] = await db().$queryRaw<{ id: string; name: string; longitude: number; latitude: number }[]>`
    SELECT id, name, ST_X(location) AS longitude, ST_Y(location) AS latitude FROM (
      SELECT id, name, ST_PointOnSurface(geom) AS location FROM districts WHERE id = '32-15-03'
    ) pilot
  `;
  const photo = await sharp({
    create: { width: 32, height: 32, channels: 3, background: { r: 24, g: 79, b: 39 } },
  })
    .jpeg()
    .toBuffer();
  try {
    await mobilePage.goto("/");
    const hero = mobilePage.getByRole("region", { name: "Video pembuka VECTOR" });
    const title = hero.getByRole("heading", { name: "Pantau sawah. Jaga panen." });
    await expect(hero.locator("video")).toBeInViewport();
    await expect(title).toBeInViewport();
    await expect(hero.getByRole("link", { name: "Buka Radar" })).toHaveCount(0);
    await expect(hero.getByRole("link", { name: "Pindai Tanaman" })).toHaveCount(0);
    await hero.getByRole("link", { name: "Gulir ke pengantar VECTOR" }).click();
    await expect(mobilePage.getByRole("heading", { name: "Dari laporan petani ke peta bersama." })).toBeInViewport();
    await mobilePage.locator("[data-hero]").evaluate((hero) => {
      const stage = hero.querySelector<HTMLElement>("[data-stage]");
      if (!stage) throw new Error("Hero video stage must be present.");
      const heroRect = hero.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const release = heroRect.top + window.scrollY + heroRect.height - stageRect.height + 2;
      window.scrollTo({ top: release, behavior: "instant" });
    });
    await expect
      .poll(() => hero.locator("video").evaluate((video) => video instanceof HTMLVideoElement && video.paused))
      .toBe(true);
    const scanLink = mobilePage.getByRole("banner").getByRole("link", { name: "Pindai Tanaman" });
    await expect(scanLink).toBeInViewport();
    await expect(scanLink).toHaveAttribute("href", "/radar/reports?dialog=create");
    await mobilePage.getByRole("button", { name: "Buka menu", exact: true }).click();
    await mobilePage.getByRole("link", { name: "Masuk", exact: true }).click();
    await expect(mobilePage.getByLabel("Nomor WhatsApp atau email")).toHaveAttribute(
      "placeholder",
      "Contoh: 081234567890",
    );
    await expect(mobilePage.getByLabel("Nomor WhatsApp atau email")).toHaveAttribute("required", "");
    await mobilePage.getByRole("button", { name: "Daftar akun petani" }).click();
    await mobilePage.getByLabel("Nomor WhatsApp").fill(phones[0]);
    await mobilePage.getByRole("button", { name: "Kirim kode WhatsApp", exact: true }).click();
    await expect(mobilePage.getByRole("status").filter({ hasText: "Kode verifikasi dikirim" })).toBeVisible({
      timeout: 15_000,
    });
    await mobilePage.getByLabel("Kode WhatsApp").fill(await receivedCode(phones[0]));
    await mobilePage.getByLabel("Nama").fill("Petani uji");
    await mobilePage.getByLabel(/^Kata sandi/).fill(password);
    await mobilePage.getByRole("button", { name: "Buat akun", exact: true }).click();
    await expect(mobilePage).toHaveURL(/\/radar$/);
    await expect(mobilePage.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible();
    await expect(mobilePage.getByRole("button", { name: "Akun Petani uji, Petani" })).toBeVisible();
    const owner = (await (await mobile.request.get("/api/session")).json()) as { id: string };

    await account(other, phones[1], "Petani lain");
    await account(staff, phones[2], "PPL uji", true);
    const deniedDashboard = await other.request.get("/ppl", { maxRedirects: 0 });
    expect(deniedDashboard.status()).toBe(307);
    expect(new URL(deniedDashboard.headers().location, baseURL).searchParams.get("notice")).toBe("ppl-required");
    const eventsPath = "**/api/ppl/events";
    let connectionAttempts = 0;
    await officerPage.route(eventsPath, (route) => {
      connectionAttempts += 1;
      return connectionAttempts === 1
        ? route.fulfill({ status: 503, json: { message: "SSE sementara tidak tersedia." } })
        : route.continue();
    });
    await officerPage.goto("/ppl");
    await expect(officerPage.getByRole("banner").getByText("Daring", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    expect(connectionAttempts).toBeGreaterThanOrEqual(2);
    await officerPage.unroute(eventsPath);
    await officerPage
      .getByRole("navigation", { name: "Navigasi PPL" })
      .getByRole("link", { name: "Antrean laporan" })
      .click();
    await expect(officerPage).toHaveURL(/\/ppl\/reports$/);
    expect((await other.request.get("/api/ppl/events")).status()).toBe(403);

    const add = await mobile.request.post("/api/plots", {
      headers: origin,
      data: { name: "Petak uji", longitude: point.longitude, latitude: point.latitude },
    });
    expect(add.status(), await add.text()).toBe(201);

    let analysisAvailable = true;
    const analysisRoute = "**/api/ai/predict";
    await mobilePage.route(analysisRoute, async (route) => {
      if (analysisAvailable) {
        await route.fulfill({
          json: {
            modelVersion: "test-model",
            crop: { label: "rice", confidence: 0.98 },
            condition: { label: "disease_leaf_blast", category: "disease", confidence: 0.81 },
            topConditions: [{ label: "disease_leaf_blast", category: "disease", confidence: 0.81 }],
            proof: "test-only-proof",
          },
        });
      } else {
        await route.fulfill({ status: 503, json: { message: "AI sementara tidak tersedia." } });
      }
    });
    await mobilePage.goto("/radar/reports");
    await mobilePage.getByRole("button", { name: "Buat laporan" }).click();
    const reportDialog = mobilePage.getByRole("dialog", { name: "Buat laporan" });
    await reportDialog.locator('input[type="file"]').first().setInputFiles({
      name: "daun.jpg",
      mimeType: "image/jpeg",
      buffer: photo,
    });
    const suggestion = reportDialog.getByRole("region", { name: "Saran AI" });
    await expect(suggestion.getByRole("heading", { name: "Blas daun" })).toBeVisible();
    await expect(suggestion.getByText("Padi", { exact: true })).toBeVisible();
    await reportDialog.getByRole("button", { name: "Lanjut buat laporan" }).click();
    await expect(mobilePage.getByLabel("Dugaan temuan")).toHaveValue("disease_leaf_blast");
    await reportDialog.getByRole("button", { name: "Ganti foto" }).click();
    analysisAvailable = false;
    await reportDialog.locator('input[type="file"]').first().setInputFiles({
      name: "daun.jpg",
      mimeType: "image/jpeg",
      buffer: photo,
    });
    await expect(mobilePage.getByText("AI sementara tidak tersedia.", { exact: true })).toBeVisible();
    await expect(suggestion).toBeHidden();
    await reportDialog.getByRole("button", { name: "Lanjut buat laporan" }).click();
    await expect(mobilePage.getByLabel("Dugaan temuan")).toHaveValue("unknown");
    await expect(mobilePage.getByRole("button", { name: "Simpan laporan" })).toBeEnabled();
    await mobilePage.unroute(analysisRoute);
    await mobilePage.goto("/radar");

    await mobilePage.getByRole("button", { name: "Siapkan offline" }).click();
    await expect(mobilePage.getByText("Peta Karawang siap dibuka offline.")).toBeVisible({ timeout: 25_000 });
    await expect(mobilePage.locator("canvas.maplibregl-canvas")).toBeVisible();
    await expect
      .poll(async () => (await mobilePage.locator(".map-canvas").boundingBox())?.height ?? 0)
      .toBeGreaterThan(250);

    await mobilePage.route("**/api/session", (route) => route.abort());
    await mobilePage.reload();
    await expect(mobilePage.getByText("Offline", { exact: true })).toBeVisible();
    const serverIssue = mobilePage.getByRole("status").filter({ hasText: "Server belum dapat dijangkau." });
    await expect(serverIssue).toBeVisible();
    await mobilePage.unroute("**/api/session");
    await serverIssue.getByRole("button", { name: "Coba lagi", exact: true }).click();
    await expect(mobilePage.getByText("Daring", { exact: true })).toBeVisible();

    await mobile.setOffline(true);
    await mobilePage.goto("/");
    await expect(mobilePage.getByRole("region", { name: "Video pembuka VECTOR" }).locator("video")).toBeInViewport();
    await mobilePage.getByRole("button", { name: "Buka menu" }).click();
    await mobilePage
      .getByRole("navigation", { name: "Navigasi beranda" })
      .getByRole("link", { name: "Tanya jawab" })
      .click();
    await expect(mobilePage).toHaveURL(/#faq$/);
    const question = mobilePage.getByText("Apakah saya perlu membuat akun?", { exact: true });
    await question.focus();
    await mobilePage.keyboard.press("Enter");
    await expect(mobilePage.getByText("Masuk untuk membuka radar", { exact: false })).toBeVisible();
    await mobilePage
      .getByRole("region", { name: "Bagaimana kondisi padi di dekat Anda?" })
      .getByRole("link", { name: "Buka Radar" })
      .click();
    await expect(mobilePage).toHaveURL(/\/radar$/);
    await mobilePage.reload();
    await expect(mobilePage.getByText("Offline", { exact: true })).toBeVisible();
    await expect(mobilePage.getByText("Tersimpan di perangkat", { exact: true })).toBeVisible();
    await expect(mobilePage.locator("canvas.maplibregl-canvas")).toBeVisible();
    await expect(mobilePage.getByText("Memuat peta Karawang…")).toBeHidden();
    await expect(mobilePage.getByText("Peta dasar belum dapat dimuat.")).toBeHidden();
    await mobilePage
      .getByRole("navigation", { name: "Navigasi utama" })
      .getByRole("link", { name: "Laporan", exact: true })
      .click();
    await mobilePage.getByRole("button", { name: "Buat laporan" }).click();
    const offlineReportDialog = mobilePage.getByRole("dialog", { name: "Buat laporan" });
    await expect(mobilePage.getByText("Catatan gejala (opsional)")).toHaveCount(0);
    await expect(offlineReportDialog.getByRole("button", { name: "Pilih foto daun" })).toHaveAccessibleDescription(
      /Seret foto daun ke area ini, pilih dari galeri, atau gunakan kamera\./,
    );
    await offlineReportDialog.locator('input[type="file"]').first().setInputFiles({
      name: "daun.jpg",
      mimeType: "image/jpeg",
      buffer: photo,
    });
    await expect(mobilePage.getByText("Analisis AI tersedia saat perangkat tersambung ke internet.")).toBeVisible();
    await offlineReportDialog.getByRole("button", { name: "Lanjut buat laporan" }).click();
    await expect(mobilePage.getByText("Catatan gejala (opsional)")).toBeVisible();
    await expect(mobilePage.getByLabel("Lintang")).toHaveAttribute("placeholder", "Contoh: -6.33755");
    await expect(mobilePage.getByLabel("Waktu pengamatan")).toHaveAccessibleDescription(
      "Pilih tanggal dan jam saat temuan diamati.",
    );
    await expect(mobilePage.getByLabel("Dugaan temuan")).toBeEnabled();
    await mobilePage.evaluate(() => {
      Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
        configurable: true,
        value: (_found: unknown, denied: (error: { code: number }) => void) => denied({ code: 1 }),
      });
    });
    await mobilePage.getByRole("button", { name: "Gunakan GPS" }).click();
    await expect(
      mobilePage.getByText("Lokasi belum ditemukan. Pilih titik di peta atau isi koordinat."),
    ).toBeVisible();
    await mobilePage.evaluate(() => {
      Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
        configurable: true,
        value: (found: (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void) => {
          window.addEventListener(
            "test-gps-result",
            () => found({ coords: { latitude: -6.1, longitude: 107.1, accuracy: 20 } }),
            { once: true },
          );
        },
      });
    });
    await mobilePage.getByRole("button", { name: "Gunakan GPS" }).click();
    await mobilePage.getByLabel("Lintang").fill(String(point.latitude));
    await mobilePage.getByLabel("Bujur").fill(String(point.longitude));
    await mobilePage.evaluate(() => window.dispatchEvent(new Event("test-gps-result")));
    await expect(mobilePage.getByLabel("Lintang")).toHaveValue(String(point.latitude));
    await expect(mobilePage.getByLabel("Bujur")).toHaveValue(String(point.longitude));
    await mobilePage.getByLabel("Catatan gejala").fill("Laporan offline");
    await mobilePage.getByRole("button", { name: "Simpan laporan" }).click();
    await expect(offlineReportDialog).toBeHidden();
    await expect(mobilePage).toHaveURL(/\/radar\/reports(?:\?|$)/);
    const queuedId = await mobilePage.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const open = indexedDB.open("vektor");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const database = open.result;
            const transaction = database.transaction("queue", "readonly");
            const lookup = transaction.objectStore("queue").openCursor();
            let id = "";
            lookup.onsuccess = () => {
              const cursor = lookup.result;
              if (!cursor) return;
              const report = cursor.value as QueuedReport;
              id = report.id;
            };
            transaction.oncomplete = () => {
              database.close();
              if (id) resolve(id);
              else reject(new Error("Queued report fixture is missing"));
            };
            transaction.onabort = () => reject(transaction.error);
          };
        }),
    );
    await mobilePage.getByRole("button", { name: "Buka antrean perangkat, 1 laporan tersimpan" }).click();
    const queueTable = mobilePage.getByRole("table", { name: "Antrean perangkat" });
    await expect(queueTable.getByText("Menunggu sinkronisasi")).toBeVisible();
    await mobilePage.getByRole("button", { name: "Tutup antrean perangkat" }).click();
    await mobilePage.evaluate(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("vektor");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const database = open.result;
            const transaction = database.transaction("queue", "readwrite");
            const store = transaction.objectStore("queue");
            const lookup = store.get(id);
            lookup.onerror = () => reject(lookup.error);
            lookup.onsuccess = () => {
              const report = lookup.result as QueuedReport | undefined;
              if (!report) {
                transaction.abort();
                return;
              }
              store.put({ ...report, error: "Periksa kembali data laporan." });
            };
            transaction.oncomplete = () => {
              database.close();
              resolve();
            };
            transaction.onabort = () => reject(transaction.error);
          };
        }),
      queuedId,
    );
    await mobilePage.reload();
    await mobilePage.getByRole("button", { name: /Buka antrean perangkat/ }).click();
    await expect(queueTable.getByText("Periksa kembali data laporan.")).toBeVisible();
    await queueTable.getByRole("button", { name: "Perbaiki laporan", exact: true }).click();
    const editDialog = mobilePage.getByRole("dialog", { name: "Perbaiki laporan", exact: true });
    await expect(mobilePage.getByRole("dialog", { name: "Antrean perangkat", exact: true })).toBeHidden();
    await expect(editDialog).toBeVisible();
    await expect(mobilePage).toHaveURL(`/radar/reports?dialog=edit&reportId=${queuedId}`);
    await mobilePage.reload();
    await expect(editDialog.getByLabel("Catatan gejala")).toHaveValue("Laporan offline");
    await editDialog.getByLabel("Catatan gejala").fill("Laporan offline diperbaiki");
    await editDialog.getByRole("button", { name: "Simpan laporan" }).click();
    await expect(editDialog).toBeHidden();
    await expect(mobilePage).toHaveURL("/radar/reports");
    await expect(mobilePage.getByRole("dialog", { name: "Laporan tersimpan di perangkat." })).toBeVisible();
    await mobilePage.getByRole("button", { name: /Buka antrean perangkat/ }).click();
    await expect(
      mobilePage.getByRole("table", { name: "Antrean perangkat" }).getByText("Menunggu sinkronisasi"),
    ).toBeVisible();
    await mobilePage.getByRole("button", { name: "Tutup antrean perangkat" }).click();
    await mobilePage.reload();
    await mobilePage.getByRole("link", { name: "Laporan", exact: true }).click();
    await mobilePage.getByRole("button", { name: /Buka antrean perangkat/ }).click();
    await expect(
      mobilePage.getByRole("table", { name: "Antrean perangkat" }).getByText("Menunggu sinkronisasi"),
    ).toBeVisible();
    await mobilePage.getByRole("button", { name: "Tutup antrean perangkat" }).click();
    await expect(mobilePage.getByText("Riwayat laporan terkirim tersedia saat perangkat terhubung.")).toBeVisible();
    await expect(mobilePage.getByText("Memuat laporan…")).toBeHidden();

    await db().session.updateMany({ where: { userId: owner.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    await mobile.setOffline(false);
    await expect(mobilePage).toHaveURL(
      (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar/reports",
    );
    expect(await db().report.count({ where: { ownerId: owner.id } })).toBe(0);

    async function loginInBrowser(recipient: string) {
      await mobilePage.goto("/masuk");
      await mobilePage.getByLabel("Nomor WhatsApp atau email").fill(recipient);
      await mobilePage.getByLabel(/^Kata sandi/).fill(password);
      const signIn = async () => {
        const response = mobilePage.waitForResponse(
          (item) => new URL(item.url()).pathname === "/api/auth/sign-in/phone-number",
        );
        await mobilePage.getByRole("button", { name: "Masuk", exact: true }).click();
        return response;
      };
      let response = await signIn();
      if (response.status() === 429) {
        const retryAfter = Number(response.headers()["x-retry-after"] ?? "10");
        await delay((retryAfter + 1) * 1000);
        response = await signIn();
      }
      expect(response.ok()).toBe(true);
      await mobilePage.getByRole("link", { name: "Laporan", exact: true }).click({ timeout: 15_000 });
    }

    await loginInBrowser(phones[1]);
    await mobilePage.getByRole("button", { name: /Buka antrean perangkat/ }).click();
    await expect(mobilePage.getByText("Antrean kosong.")).toBeVisible();
    await expect(mobilePage.getByRole("table", { name: "Antrean perangkat" })).toHaveCount(0);
    await mobilePage.getByRole("button", { name: "Tutup antrean perangkat" }).click();
    await mobilePage.getByRole("button", { name: "Akun Petani lain, Petani" }).click();
    await mobilePage.getByRole("region", { name: "Menu akun" }).getByRole("button", { name: "Keluar" }).click();
    const signOutConfirmation = mobilePage.getByRole("alertdialog", { name: "Keluar dari VECTOR?" });
    await signOutConfirmation.getByRole("button", { name: "Ya, keluar" }).click();
    await expect(mobilePage).toHaveURL(/\/masuk$/);
    await loginInBrowser(phones[0]);
    await mobilePage.getByRole("button", { name: /Buka antrean perangkat/ }).click();
    await mobilePage.evaluate(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("vektor");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const database = open.result;
            const transaction = database.transaction("queue", "readwrite");
            const store = transaction.objectStore("queue");
            const lookup = store.get(id);
            lookup.onerror = () => reject(lookup.error);
            lookup.onsuccess = () => {
              const report = lookup.result as QueuedReport | undefined;
              if (report) store.put({ ...report, claimedUntil: Date.now() - 1 });
            };
            transaction.oncomplete = () => {
              database.close();
              resolve();
            };
            transaction.onabort = () => reject(transaction.error);
          };
        }),
      queuedId,
    );
    await mobilePage.getByRole("button", { name: "Sinkronkan antrean" }).click();
    await expect(mobilePage.getByText("Antrean kosong.")).toBeVisible({ timeout: 25_000 });
    await mobilePage.getByRole("button", { name: "Tutup antrean perangkat" }).click();
    const submittedReview = officerPage
      .getByRole("table", { name: "Antrean laporan" })
      .getByRole("row")
      .filter({ hasText: point.name })
      .filter({ hasText: "Belum diketahui" });
    await expect(submittedReview.getByRole("button", { name: "Tinjau laporan" })).toBeVisible({ timeout: 12_000 });
    const pending = (await (await mobile.request.get("/api/reports")).json()) as { reports: { id: string }[] };
    expect(pending.reports).toHaveLength(1);
    const first = pending.reports[0].id;
    expect((await mobile.request.get(`/api/reports/${first}/photo`)).status()).toBe(200);
    expect((await other.request.get(`/api/reports/${first}/photo`)).status()).toBe(404);
    expect(
      (await other.request.patch(`/api/reports/${first}/review`, { headers: origin, data: verified })).status(),
    ).toBe(403);

    await submittedReview.getByRole("button", { name: "Tinjau laporan" }).click();
    await expect(officerPage.getByAltText("Foto daun dari laporan petani")).toBeVisible();
    await expect(officerPage.getByLabel("Keputusan")).toHaveValue("");
    await officerPage.getByLabel("Keputusan").selectOption("rejected");
    await expect(officerPage.getByLabel("Alasan penolakan")).toHaveAttribute("required", "");
    await officerPage.getByRole("button", { name: "Tolak laporan" }).click();
    await expect(officerPage.getByLabel("Alasan penolakan")).toBeFocused();
    await officerPage.getByLabel("Keputusan").selectOption("verified");
    await expect(officerPage.getByText("Catatan verifikasi (opsional)")).toBeVisible();
    await officerPage.getByLabel("Temuan terverifikasi").selectOption("disease_leaf_blast");
    await officerPage.getByLabel("Keparahan").selectOption("mild");
    await officerPage.getByRole("button", { name: "Verifikasi laporan" }).click();
    await expect(officerPage.getByText("Keputusan verifikasi tersimpan.")).toBeVisible();

    async function submit(id: string, longitude: number, observedAt: Date) {
      return mobile.request.post("/api/reports", {
        headers: { ...origin, "x-vektor-account": owner.id },
        multipart: {
          report: JSON.stringify({
            id,
            longitude,
            latitude: point.latitude,
            observedAt: observedAt.toISOString(),
            finding: "blast",
            notes: "",
          }),
          photo: { name: "daun.jpg", mimeType: "image/jpeg", buffer: photo },
        },
      });
    }
    async function approve(id: string) {
      return staff.request.patch(`/api/reports/${id}/review`, { headers: origin, data: verified });
    }
    async function addReport(longitude: number, date = new Date(Date.now() - 3000)) {
      const response = await submit(randomUUID(), longitude, date);
      expect(response.status(), await response.text()).toBe(201);
      return ((await response.json()) as { id: string }).id;
    }

    const id = randomUUID();
    const time = new Date(Date.now() - 3000);
    const repeated = await Promise.all([
      submit(id, point.longitude + 0.0005, time),
      submit(id, point.longitude + 0.0005, time),
    ]);
    expect(repeated.map((response) => response.status()).sort()).toEqual([200, 201]);
    const second = ((await repeated[0].json()) as { id: string }).id;
    expect(((await repeated[1].json()) as { id: string }).id).toBe(second);
    const decisions = await Promise.all([approve(second), approve(second)]);
    expect(decisions.map((response) => response.status()).sort()).toEqual([200, 409]);

    const old = await addReport(point.longitude, new Date(Date.now() - 8 * 86_400_000));
    expect((await approve(old)).status()).toBe(200);
    const far = await addReport(point.longitude + 0.008);
    expect((await approve(far)).status()).toBe(200);
    const before = (await (await mobile.request.get("/api/radar")).json()) as RadarSnapshot;
    expect(
      before.summaries.find(
        (row) => row.id === point.id && row.crop === "rice" && row.finding === "disease_leaf_blast",
      )?.clustered,
    ).toBe(false);
    const third = await addReport(point.longitude + 0.001);
    const start = performance.now();
    const reviewed = await approve(third);
    const milliseconds = Math.round(performance.now() - start);
    expect(reviewed.status(), await reviewed.text()).toBe(200);
    console.log(`Aktivasi klaster tiga laporan, respons API: ${milliseconds} ms`);
    await expect
      .poll(async () => ((await (await mobile.request.get("/api/alerts")).json()) as unknown[]).length)
      .toBe(1);
    expect(await (await other.request.get("/api/alerts")).json()).toEqual([]);

    const radar = (await (await mobile.request.get("/api/radar")).json()) as RadarSnapshot;
    expect(
      radar.summaries.find(
        (row) => row.id === point.id && row.crop === "rice" && row.finding === "disease_leaf_blast",
      ),
    ).toMatchObject({ clustered: true, count: 4 });
    expect(JSON.stringify(radar)).not.toMatch(/latitude|longitude|ownerId/);
    expect(radar.trend).toHaveLength(4);
    expect(radar.trend?.at(-1)?.count).toBe((before.trend?.at(-1)?.count ?? 0) + 1);
    const another = await addReport(point.longitude + 0.0002);
    expect((await approve(another)).status()).toBe(200);
    expect(await (await mobile.request.get("/api/alerts")).json()).toHaveLength(1);

    await officerPage.goto("/ppl/follow-ups?dialog=broadcast");
    let dropped = false;
    await officerPage.route("**/api/ppl/broadcasts", async (route) => {
      if (dropped) return route.continue();
      dropped = true;
      const committed = await route.fetch();
      expect(committed.status()).toBe(201);
      await route.abort();
    });
    await officerPage.getByLabel("Kecamatan tujuan").selectOption(point.id);
    await officerPage.getByLabel("Judul siaran").fill("Siaran PPL");
    await officerPage.getByLabel("Isi siaran").fill("Periksa petak pantauan Anda.");
    await officerPage.getByRole("button", { name: "Kirim siaran" }).click();
    await expect(officerPage.getByText("Koneksi atau penyimpanan tidak tersedia. Coba lagi.")).toBeVisible();
    await officerPage.getByRole("button", { name: "Kirim siaran" }).click();
    await expect(officerPage.getByText("Siaran dikirim ke kotak masuk wilayah.")).toBeVisible();
    await officerPage.unroute("**/api/ppl/broadcasts");
    await mobilePage.getByRole("button", { name: /Notifikasi/ }).click();
    await expect(mobilePage.getByText("Siaran PPL")).toHaveCount(1);
    await expect(mobilePage.getByText("Siaran PPL")).toBeVisible();
    await expect(mobilePage.getByText("Klaster Padi terverifikasi")).toBeVisible();
    await mobilePage.evaluate(() => {
      Object.defineProperty(Notification, "requestPermission", { configurable: true, value: async () => "denied" });
    });
    await mobilePage.getByRole("button", { name: "Aktifkan" }).click();
    await expect(mobilePage.getByText("Izin notifikasi belum diberikan.", { exact: false })).toBeVisible();

    const endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
    await mobilePage.evaluate(async (endpoint) => {
      await navigator.serviceWorker.ready;
      let active = false;
      const subscription = {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: "a".repeat(87), auth: "b".repeat(22) } }),
        unsubscribe: async () => {
          active = false;
          return true;
        },
      };
      Object.defineProperty(Notification, "requestPermission", { configurable: true, value: async () => "granted" });
      Object.defineProperty(PushManager.prototype, "getSubscription", {
        configurable: true,
        value: async () => (active ? subscription : null),
      });
      Object.defineProperty(PushManager.prototype, "subscribe", {
        configurable: true,
        value: async () => {
          active = true;
          return subscription;
        },
      });
    }, endpoint);
    await mobilePage.getByRole("button", { name: "Aktifkan" }).click();
    await expect(mobilePage.getByText("Notifikasi perangkat diaktifkan.")).toBeVisible();
    const ownsPush = { headers: origin, data: { endpoint } };
    expect(await (await mobile.request.post("/api/push/status", ownsPush)).json()).toEqual({ subscribed: true });
    expect(await (await other.request.post("/api/push/status", ownsPush)).json()).toEqual({ subscribed: false });
    const pushInput = {
      id: randomUUID(),
      districtId: point.id,
      title: "Uji antrean notifikasi",
      body: "Isi peringatan hanya di kotak masuk.",
    };
    const sendPushBroadcast = () => staff.request.post("/api/ppl/broadcasts", { headers: origin, data: pushInput });
    const pushBroadcasts = await Promise.all([sendPushBroadcast(), sendPushBroadcast()]);
    expect(pushBroadcasts.map((result) => result.status()).sort()).toEqual([200, 201]);
    await mobilePage.evaluate(() => {
      navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: "vektor-alerts-changed" }));
    });
    await expect(mobilePage.getByText(pushInput.title, { exact: true })).toBeVisible();
    expect(
      (
        await staff.request.post("/api/ppl/broadcasts", {
          headers: origin,
          data: { ...pushInput, title: "Judul lain" },
        })
      ).status(),
    ).toBe(409);
    const sentPush: { endpoint: string; payload: unknown }[] = [];
    await deliverPush(async (subscription, payload) => {
      sentPush.push({ endpoint: subscription.endpoint, payload: JSON.parse(String(payload)) });
      return { statusCode: 201, headers: {}, body: "" };
    });
    const [job] = await db().$queryRaw<{ alertId: string; done: boolean }[]>`
      SELECT alert_id AS "alertId", done_at IS NOT NULL AS done FROM push_jobs WHERE endpoint = ${endpoint}
    `;
    expect(job?.done).toBe(true);
    expect(sentPush).toEqual([{ endpoint, payload: { id: job.alertId } }]);
    await mobilePage.getByRole("button", { name: "Matikan" }).click();
    await expect(mobilePage.getByText("Notifikasi perangkat dinonaktifkan.")).toBeVisible();
    expect(await (await mobile.request.post("/api/push/status", ownsPush)).json()).toEqual({ subscribed: false });

    await officerPage.getByRole("button", { name: "Tutup dialog" }).click();
    await officerPage.getByRole("button", { name: "Catat tindak lanjut" }).click();
    await expect(officerPage).toHaveURL(/\/ppl\/follow-ups\?dialog=follow-up$/);
    await officerPage.getByLabel("Kecamatan tindak lanjut").selectOption(point.id);
    await officerPage.getByLabel("Jenis").selectOption("outreach");
    await officerPage.getByLabel("Status tindak lanjut").selectOption("planned");
    await officerPage.getByLabel("Catatan tindak lanjut").fill("Kunjungan uji");
    await officerPage.getByRole("button", { name: "Simpan tindak lanjut" }).click();
    await expect(officerPage.getByText("Tindak lanjut tersimpan.")).toBeVisible();
    await officerPage.getByRole("button", { name: "Tutup dialog" }).click();
    await expect(
      officerPage.getByRole("table", { name: "Tindak lanjut per kecamatan" }).getByText("Kunjungan uji"),
    ).toBeVisible({ timeout: 12_000 });
    const followUp = {
      id: randomUUID(),
      districtId: point.id,
      kind: "outreach",
      status: "complete",
      note: "Kunjungan selesai",
    };
    for (let repeat = 0; repeat < 2; repeat++) {
      expect((await staff.request.put("/api/ppl/follow-ups", { headers: origin, data: followUp })).status()).toBe(200);
    }
    const followPath = "/api/ppl/follow-ups/history";
    expect((await mobile.request.get(followPath)).status()).toBe(403);
    const followHistory = (await (await staff.request.get(followPath)).json()) as Page<FollowUpEntry>;
    expect(followHistory.entries.slice(0, 2).map((entry) => entry.note)).toEqual([
      "Kunjungan selesai",
      "Kunjungan uji",
    ]);
    expect(followHistory.entries.filter((entry) => entry.note === "Kunjungan selesai")).toHaveLength(1);
    await expect(
      officerPage.getByRole("table", { name: "Riwayat tindak lanjut" }).getByText("Kunjungan uji"),
    ).toBeVisible();

    await officerPage
      .getByRole("navigation", { name: "Navigasi PPL" })
      .getByRole("link", { name: "Antrean laporan" })
      .click();
    await officerPage.getByRole("button", { name: "Filter" }).click();
    const filterDialog = officerPage.getByRole("dialog", { name: "Filter laporan" });
    await filterDialog.getByLabel(/Status/).selectOption("verified");
    await filterDialog.getByRole("button", { name: "Terapkan filter" }).click();
    await officerPage
      .getByRole("table", { name: "Antrean laporan" })
      .getByRole("row")
      .filter({ hasText: point.name })
      .filter({ hasText: "Blas daun" })
      .first()
      .getByRole("button", { name: "Tinjau laporan" })
      .click();
    await officerPage.getByRole("link", { name: "Koreksi keputusan" }).click();
    await officerPage.getByLabel("Keparahan").selectOption("severe");
    await officerPage.getByLabel("Alasan koreksi keputusan").fill("Kondisi rumpun diperiksa kembali");
    await officerPage.getByRole("button", { name: "Simpan koreksi keputusan" }).click();
    await expect(
      officerPage.getByRole("table", { name: "Riwayat verifikasi" }).getByText("Kondisi rumpun diperiksa kembali"),
    ).toBeVisible();
    const reportsPage = await mobile.newPage();
    await reportsPage.goto("/radar/reports");
    const sentReports = reportsPage.getByRole("table", { name: "Laporan terkirim" });
    await sentReports
      .getByRole("row")
      .filter({ hasText: "Ringan" })
      .first()
      .getByRole("button", { name: "Lihat detail" })
      .click();
    const detailDialog = reportsPage.getByRole("dialog", { name: "Detail laporan" });
    await expect(detailDialog.getByText("Saran tindak lanjut", { exact: true })).toBeVisible();
    await expect(detailDialog.getByText(/Periksa kembali petak/)).toBeVisible();
    await reportsPage.close();
    const reviews = `/api/reports/${another}/reviews`;
    await expect
      .poll(async () => ((await (await staff.request.get(reviews)).json()) as Page<ReviewEntry>).entries.length)
      .toBe(2);
    const reviewHistory = (await (await staff.request.get(reviews)).json()) as Page<ReviewEntry>;
    expect(reviewHistory.entries).toMatchObject([
      { severity: "severe", reason: "Kondisi rumpun diperiksa kembali" },
      { severity: "mild" },
    ]);
    expect((await mobile.request.get(reviews)).status()).toBe(403);
    const corrected = {
      status: "rejected",
      revision: 1,
      note: "Laporan perlu dibuat ulang",
      reason: "Sumber laporan diperiksa kembali",
    };
    expect((await staff.request.patch(reviews, { headers: origin, data: corrected })).status()).toBe(409);
    for (const id of [third, second]) {
      expect(
        (await staff.request.patch(`/api/reports/${id}/reviews`, { headers: origin, data: corrected })).status(),
      ).toBe(200);
    }
    const recomputed = (await (await mobile.request.get("/api/radar")).json()) as RadarSnapshot;
    expect(
      recomputed.summaries.find(
        (row) => row.id === point.id && row.crop === "rice" && row.finding === "disease_leaf_blast",
      ),
    ).toMatchObject({ clustered: false, count: 3 });
    expect((await (await mobile.request.get("/api/alerts")).json()) as unknown[]).toContainEqual(
      expect.objectContaining({ title: "Koreksi data radar" }),
    );

    await mobilePage.getByRole("button", { name: "Aktifkan" }).click();
    await expect(mobilePage.getByText("Notifikasi perangkat diaktifkan.")).toBeVisible();
    await mobilePage.route("**/api/push", (route) =>
      route.fulfill({ status: 503, json: { message: "Pembersihan notifikasi gagal." } }),
    );
    await mobilePage.keyboard.press("Escape");
    const secondRadarTab = await mobile.newPage();
    const farmerAccountButton = { name: "Akun Petani uji, Petani" };
    await secondRadarTab.goto("/radar/reports");
    await expect(secondRadarTab.getByRole("button", farmerAccountButton)).toBeVisible();
    await mobilePage.bringToFront();
    await mobilePage.getByRole("button", { name: "Akun Petani uji, Petani" }).click();
    await mobilePage.getByRole("region", { name: "Menu akun" }).getByRole("button", { name: "Keluar" }).click();
    const signedOut = mobilePage.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/auth/sign-out",
    );
    await mobilePage
      .getByRole("alertdialog", { name: "Keluar dari VECTOR?" })
      .getByRole("button", { name: "Ya, keluar" })
      .click();
    expect((await signedOut).ok()).toBe(true);
    await expect(mobilePage.getByText("Petani uji", { exact: true })).toBeHidden();
    expect(await (await mobile.request.get("/api/session")).json()).toBeNull();
    await mobile.setOffline(true);
    await secondRadarTab.bringToFront();
    await expect(secondRadarTab.getByRole("button", farmerAccountButton)).toBeHidden();
  } finally {
    await Promise.all([mobile.close(), other.close(), staff.close()]);
  }
});
