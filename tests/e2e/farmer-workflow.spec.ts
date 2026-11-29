import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { expect, test, type BrowserContext } from "@playwright/test";
import type { Alert, AccountRole, Report } from "../../lib/domain";
import { db } from "../../lib/server/db";
import { origin, password } from "./helpers/pilot-fixtures";

const created = new Set<string>();
let farmerSession: { id: string; cookies: Awaited<ReturnType<BrowserContext["cookies"]>> } | undefined;

async function signIn(context: BrowserContext, role: AccountRole = "farmer") {
  if (role === "farmer" && farmerSession) {
    await context.addCookies(farmerSession.cookies);
    return farmerSession.id;
  }
  const id = randomUUID();
  const email = `${id}@farmer-workflow.invalid`;
  await db().user.create({
    data: {
      id,
      email,
      name: "Pengguna alur uji",
      emailVerified: true,
      role,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) },
      },
    },
  });
  created.add(id);
  const result = await context.request.post("/api/auth/sign-in/email", { headers: origin, data: { email, password } });
  expect(result.status()).toBe(200);
  if (role === "farmer") farmerSession = { id, cookies: await context.cookies() };
  return id;
}

test.afterAll(async () => {
  if (created.size) {
    await db().plot.deleteMany({ where: { ownerId: { in: [...created] } } });
    await db().user.deleteMany({ where: { id: { in: [...created] } } });
  }
  await db().$disconnect();
});

for (const width of [1440, 390]) {
  test(`farmer navigation exposes the primary task and four destinations at ${width}px`, async ({ page, context }) => {
    await signIn(context);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/radar");
    const navigation = page.getByRole("navigation", { name: "Navigasi utama", exact: true });
    await expect(navigation.getByRole("link")).toHaveCount(4);
    await expect(navigation.getByRole("link", { name: "Radar wilayah", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(navigation.getByRole("link", { name: "Laporan saya", exact: true })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Petak pantauan", exact: true })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Peringatan", exact: true })).toHaveAttribute(
      "href",
      "/radar/alerts",
    );
    const detail = page.getByRole("button", { name: /Rincian temuan per kecamatan/ });
    await expect(detail).toHaveAttribute("aria-expanded", "false");
    await detail.focus();
    await page.keyboard.press("Enter");
    await expect(detail).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("heading", { name: "Temuan per kecamatan", exact: true })).toBeVisible();
    await detail.click();
    await expect(page.getByRole("heading", { name: "Temuan per kecamatan", exact: true })).toBeHidden();
    await page.getByRole("main").getByRole("link", { name: "Buat laporan", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Buat laporan", exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Tutup dialog", exact: true }).click();
    await expect(page.getByRole("list", { name: "Tahapan laporan", exact: true })).toBeVisible();
    await navigation.getByRole("link", { name: "Peringatan", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Peringatan wilayah", exact: true })).toBeVisible();
    await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

for (const width of [1440, 390]) {
  test(`radar zoom stops at the full overview and its legend sits on the right at ${width}px`, async ({ page, context }) => {
    await signIn(context);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/radar");
    const card = page.getByRole("region", { name: "Peta Karawang", exact: true });
    const map = card.getByRole("region", { name: "Map", exact: true });
    const zoomIn = card.getByRole("button", { name: "Perbesar peta", exact: true });
    const zoomOut = card.getByRole("button", { name: "Perkecil peta", exact: true });
    await expect(map).toBeVisible({ timeout: 30_000 });
    await expect(zoomOut).toBeDisabled({ timeout: 30_000 });
    await zoomIn.click();
    await expect(zoomOut).toBeEnabled();
    await zoomOut.click();
    await expect(zoomOut).toBeDisabled();
    await map.focus();
    await page.keyboard.press("-");
    await expect(zoomOut).toBeDisabled();
    await map.hover();
    await page.mouse.wheel(0, 1600);
    await expect(zoomOut).toBeDisabled();
    if (width === 1440) {
      const canvas = await map.elementHandle();
      await page.setViewportSize({ width: 390, height: 900 });
      await expect(zoomOut).toBeDisabled();
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(zoomOut).toBeEnabled();
      await zoomOut.click();
      await expect(zoomOut).toBeDisabled();
      expect(await canvas!.evaluate((node) => node.isConnected)).toBe(true);
    }
    const [cardBox, legendBox] = await Promise.all([
      card.boundingBox(),
      card.locator(".dashboard-radar-map-key").boundingBox(),
    ]);
    expect(legendBox!.x).toBeGreaterThan(cardBox!.x + cardBox!.width / 2);
    expect(legendBox!.x + legendBox!.width).toBeLessThan(cardBox!.x + cardBox!.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("sidebar collapse works with keyboard, preserves the fitted map, and persists across navigation and reload", async ({ page, context }) => {
  await signIn(context);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/radar");
  const sidebar = page.locator("#dashboard-sidebar");
  const map = page.getByRole("region", { name: "Map", exact: true });
  await expect(map).toBeVisible({ timeout: 20_000 });
  const initialMapWidth = (await map.boundingBox())!.width;
  const close = page.getByRole("button", { name: "Tutup sidebar", exact: true });
  await expect(close).toHaveAttribute("aria-controls", "dashboard-sidebar");
  await close.focus();
  await page.keyboard.press("Enter");
  const open = page.getByRole("button", { name: "Buka sidebar", exact: true });
  await expect(open).toBeFocused();
  await expect(open).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect(sidebar.locator(".dashboard-brand strong")).toBeHidden();
  await expect(sidebar.getByRole("link", { name: "Buat laporan", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Pusat edukasi", exact: true })).toHaveAttribute("title", "Pusat edukasi");
  await expect.poll(async () => (await map.boundingBox())?.width ?? 0).toBe(initialMapWidth);
  const nav = page.getByRole("navigation", { name: "Navigasi utama", exact: true });
  await nav.getByRole("link", { name: "Laporan saya", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Laporan saya", exact: true })).toBeVisible();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.reload();
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  await expect(open).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(open).toBeHidden();
  await expect(nav.getByRole("link")).toHaveCount(4);
  for (const link of await nav.getByRole("link").all()) await expect(link).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open.focus();
  await page.keyboard.press("Space");
  await expect(close).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar).toHaveCSS("width", "200px");
  await expect(sidebar.locator(".dashboard-brand strong")).toBeVisible();
});

test("the sidebar toggle supports blocked storage and reduced motion", async ({ page, context }) => {
  await signIn(context);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("Storage unavailable", "SecurityError"); },
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/radar/alerts");
  await expect(page.locator(".dashboard-shell")).toHaveCSS("transition-duration", "0s");
  await page.getByRole("button", { name: "Tutup sidebar", exact: true }).click();
  await expect(page.locator("#dashboard-sidebar")).toHaveCSS("width", "72px");
  await page.getByRole("button", { name: "Buka sidebar", exact: true }).click();
  await expect(page.locator("#dashboard-sidebar")).toHaveCSS("width", "200px");
});

test("a saved plot supplies the initial report location and the point remains editable", async ({ page, context }) => {
  await signIn(context);
  const [point] = await db().$queryRaw<{ longitude: number; latitude: number }[]>`
    SELECT ST_X(location) AS longitude, ST_Y(location) AS latitude FROM (
      SELECT ST_PointOnSurface(geom) AS location FROM districts WHERE id = '32-15-03'
    ) plot_location
  `;
  const saved = await context.request.post("/api/plots", {
    headers: origin,
    data: { name: "Petak alur uji", ...point },
  });
  expect(saved.ok()).toBe(true);
  await page.goto("/radar/plots");
  await page.getByRole("link", { name: "Buat laporan dari Petak alur uji", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Buat laporan", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Lintang")).toHaveValue(String(point.latitude));
  await expect(dialog.getByLabel("Bujur")).toHaveValue(String(point.longitude));
  await expect(dialog.getByLabel("Lokasi dari petak pantauan")).not.toHaveValue("");
  await dialog.getByLabel("Lintang").fill(String(point.latitude + 0.0001));
  await expect(dialog.getByLabel("Lokasi dari petak pantauan")).toHaveValue("");
  await dialog.getByRole("button", { name: "Tutup dialog", exact: true }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("plot") && url.hash === "");
});

test("local reports stay visible offline and become pending only after a server acknowledgement", async ({
  page,
  context,
}) => {
  const ownerId = await signIn(context);
  const id = randomUUID();
  const observedAt = new Date().toISOString();
  let reports: Report[] = [];
  let submissions = 0;
  const report = {
    id,
    observedAt,
    longitude: 107.2,
    latitude: -6.3,
    crop: "rice" as const,
    finding: "unknown" as const,
    notes: "Catatan alur uji",
  };
  await page.route(/\/api\/reports(?:\?.*)?$/, async (route) => {
    if (route.request().method() === "POST") {
      submissions += 1;
      expect(route.request().headers()["x-vektor-account"]).toBe(ownerId);
      reports = [
        {
          ...report,
          status: "pending",
          aiPrediction: null,
          severity: null,
          reviewNote: null,
          reviewRevision: 0,
          districtId: "32-15-03",
          districtName: "Telukjambe Timur",
        },
      ];
      await route.fulfill({ json: { id } });
    } else await route.fulfill({ json: { reports, hasMore: false, totalPages: reports.length ? 1 : 0 } });
  });
  await page.goto("/radar/reports");
  await expect(page.getByRole("heading", { name: "Laporan saya", exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => indexedDB.databases().then((items) => items.some((item) => item.name === "vektor"))),
    )
    .toBe(true);
  await context.setOffline(true);
  await page.evaluate(
    async ({ ownerId, report }) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("vektor");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("queue", "readwrite");
          transaction
            .objectStore("queue")
            .put({ id: report.id, ownerId, report, photo: new Blob(["test-only-photo"], { type: "image/jpeg" }) });
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => {
            database.close();
            reject(transaction.error);
          };
        };
      });
      navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: "vektor-queue-changed" }));
    },
    { ownerId, report },
  );
  const local = page.getByRole("region", { name: "Belum terkirim · 1 laporan", exact: true });
  await expect(local).toBeVisible();
  await expect(local.getByText("Tersimpan di perangkat", { exact: true })).toBeVisible();
  await expect(local.getByRole("button", { name: "Kirim sekarang", exact: true })).toBeDisabled();
  expect(submissions).toBe(0);
  await context.setOffline(false);
  await expect(local).toBeHidden();
  await expect(
    page
      .getByRole("list", { name: "Laporan terkirim", exact: true })
      .getByText("Menunggu verifikasi", { exact: true }),
  ).toBeVisible();
  expect(submissions).toBe(1);
  await page.getByRole("button", { name: "Lihat detail", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Detail laporan", exact: true });
  await expect(
    dialog.getByRole("list", { name: "Tahapan laporan", exact: true }).locator('[aria-current="step"]'),
  ).toHaveText("3Pemeriksaan PPL");
  await expect(
    dialog.getByText("Laporan sudah diterima server dan menunggu pemeriksaan PPL.", { exact: true }),
  ).toBeVisible();
});

test("warning history filters unread items and keeps the notification bell in sync", async ({ page, context }) => {
  await signIn(context);
  const alerts: Alert[] = [
    {
      id: randomUUID(),
      title: "Peringatan kecamatan uji",
      body: "Periksa catatan pengamatan wilayah.",
      districtName: "Cikampek",
      read: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: randomUUID(),
      title: "Kabar yang sudah dibaca",
      body: "Kabar sebelumnya.",
      districtName: "Klari",
      read: true,
      createdAt: new Date().toISOString(),
    },
  ];
  await page.route(/\/api\/alerts(?:\/[^/?]+)?$/, async (route) => {
    if (route.request().method() === "PATCH") {
      const id = new URL(route.request().url()).pathname.split("/").at(-1);
      const alert = alerts.find((item) => item.id === id);
      if (alert) alert.read = true;
      await route.fulfill({ json: { ok: true } });
    } else await route.fulfill({ json: alerts });
  });
  await page.goto("/radar/alerts");
  await expect(page.getByRole("region", { name: "Riwayat peringatan", exact: true }).getByRole("article")).toHaveCount(
    2,
  );
  await page.getByRole("button", { name: /^Belum dibaca/ }).click();
  await expect(page).toHaveURL(/read=unread/);
  const history = page.getByRole("region", { name: "Riwayat peringatan", exact: true });
  await expect(history.getByRole("article")).toHaveCount(1);
  await expect(history.getByRole("link", { name: "Periksa radar", exact: true })).toHaveAttribute("href", "/radar");
  await expect(history.getByRole("link", { name: "Laporan saya", exact: true })).toHaveAttribute(
    "href",
    "/radar/reports",
  );
  await history.getByRole("button", { name: "Tandai dibaca", exact: true }).click();
  await expect(page.getByText("Semua peringatan sudah dibaca", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Notifikasi", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Semua \d/ }).click();
  await expect(page.getByRole("region", { name: "Riwayat peringatan", exact: true }).getByRole("article")).toHaveCount(
    2,
  );
});

test("the warning page sends visitors to login with its return path", async ({ page }) => {
  await page.goto("/radar/alerts");
  await expect(page).toHaveURL((url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar/alerts");
});

for (const [role, destination] of [
  ["officer", "/ppl"],
  ["admin", "/admin"],
] as const) {
  test(`the farmer warning page redirects the ${role} role to its own dashboard`, async ({ page, context }) => {
    await signIn(context, role);
    await page.goto("/radar/alerts");
    await expect(page).toHaveURL((url) => url.pathname === destination);
  });
}
