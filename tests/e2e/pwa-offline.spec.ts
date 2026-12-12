import { expect, test, type BrowserContext } from "@playwright/test";
import { origin, testClientIp } from "./helpers/pilot-fixtures";

async function signIn(context: BrowserContext, account: "petani" | "petugas", label: string) {
  const response = await context.request.post("/api/auth/sign-in/email", {
    headers: { ...origin, "x-forwarded-for": testClientIp(label) },
    data: { email: `${account}@gmail.com`, password: "password" },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

test("Radar offers the browser install prompt and hides the invitation after installation", async ({ page, context }) => {
  await signIn(context, "petani", "pwa-install");
  await page.goto("/radar");
  await expect(page.getByRole("heading", { name: "Kesiapan perangkat" })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.defineProperty(event, "prompt", { value: async () => {
      document.documentElement.dataset.installPromptCalled = "true";
      return { outcome: "accepted" };
    } });
    window.dispatchEvent(event);
  });
  const install = page.getByRole("button", { name: "Pasang VECTOR" });
  await install.focus();
  await install.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-install-prompt-called", "true");
  await expect(install).toBeHidden();
});

test("Radar explains manual installation on Safari iPhone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  });
  try {
    await signIn(context, "petani", "pwa-safari-instructions");
    const page = await context.newPage();
    await page.goto("/radar");
    const install = page.getByText("Pasang VECTOR", { exact: true });
    await install.focus();
    await install.press("Enter");
    await expect(page.getByText("Tambahkan ke Layar Utama", { exact: true })).toBeVisible();
    await expect(page.getByText("Siapkan offline", { exact: true }).last()).toBeVisible();
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Kesiapan perangkat" })).toBeVisible();
    await expect(install).toBeHidden();
  } finally {
    await context.close();
  }
});

test("a saved guide keeps its image and remains readable after an offline refresh fails", async ({ page, context }) => {
  const guide = "/edukasi/mulai-mengamati-gejala-padi";
  await page.goto(guide);
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  expect(title).toBeTruthy();
  await page.getByRole("button", { name: "Simpan untuk offline" }).click();
  await expect(page.getByText("Panduan siap dibaca offline.")).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.getByRole("button", { name: "Perbarui salinan offline" }).click();
  await expect(page.getByRole("alert").getByText("Panduan belum tersimpan", { exact: false })).toBeVisible();
  await page.goto(guide);
  await expect(page).toHaveURL(/\/offline\?view=education&article=/);
  await expect(page.getByRole("heading", { name: title ?? "", exact: true })).toBeVisible();
  await expect.poll(() => page.locator('main img[src^="blob:"]').first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Semua panduan tersimpan" }).click();
  await page.getByRole("button", { name: `Hapus salinan ${title}` }).click();
  await page.reload();
  await expect(page.getByText("Belum ada panduan yang tersimpan di perangkat.")).toBeVisible();
});

test("PPL reads a saved map and invited plots offline until the copy expires", async ({ page, context }) => {
  await signIn(context, "petugas", "pwa-officer-copy");
  await page.goto("/ppl/surveys");
  await page.getByRole("button", { name: "Siapkan survei offline" }).click();
  await expect(page.getByText("Daftar survei dan peta siap dibuka offline.")).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveURL(/\/offline\?view=ppl$/);
  await page.getByRole("link", { name: /Tempuran.*Jagung/ }).click();
  await expect(page.getByRole("table", { name: "Koordinat petak peserta" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Demo · Petak Jagung Tanggul Timur" })).toBeVisible();
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("columnheader", { name: "Lintang" })).toBeVisible();
  const surveyCopyUrl = page.url();

  await context.setOffline(false);
  await context.clearCookies();
  await page.goto("/masuk");
  await page.getByLabel("Nomor WhatsApp atau email", { exact: false }).fill("petani@gmail.com");
  await page.getByLabel("Kata sandi", { exact: false }).first().fill("password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/radar$/);
  await context.setOffline(true);
  await page.goto(surveyCopyUrl);
  await expect(page.getByText("Salinan survei tidak tersedia.", { exact: false })).toBeVisible();

  await context.setOffline(false);
  await signIn(context, "petugas", "pwa-officer-copy-redownload");
  await page.goto("/ppl/surveys");
  await page.getByRole("button", { name: "Siapkan survei offline" }).click();
  await expect(page.getByText("Daftar survei dan peta siap dibuka offline.")).toBeVisible();
  await context.setOffline(true);
  await page.clock.setFixedTime(new Date(Date.now() + 73 * 60 * 60 * 1000));
  await page.goto(surveyCopyUrl);
  await expect(page.getByText("Salinan survei tidak tersedia.", { exact: false })).toBeVisible();
  await expect(page.getByRole("table", { name: "Koordinat petak peserta" })).toHaveCount(0);
});
