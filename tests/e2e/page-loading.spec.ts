import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { expect, test } from "@playwright/test";
import { db } from "../../lib/server/db";

declare global {
  interface Window {
    vectorLoadingProgress: number[];
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.vectorLoadingProgress = [];
    const record = () => {
      const bar = document.querySelector('[data-page-loader] [role="progressbar"]');
      if (!bar) return;
      const value = Number(bar.getAttribute("aria-valuenow"));
      if (window.vectorLoadingProgress.at(-1) !== value) window.vectorLoadingProgress.push(value);
    };
    new MutationObserver(record).observe(document, {
      attributes: true,
      attributeFilter: ["aria-valuenow"],
      childList: true,
      subtree: true,
    });
  });
});

test.afterAll(async () => { await db().$disconnect(); });

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`the loading screen reaches 100 and repeats on refresh at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);

    let releaseFonts!: () => void;
    const fontsReady = new Promise<void>((resolve) => { releaseFonts = resolve; });
    await page.route("**/*.woff2", async (route) => {
      await fontsReady;
      await route.continue();
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    const progress = page.getByRole("progressbar", { name: "Memuat halaman VECTOR" });
    try {
      await expect(progress).toHaveAttribute("aria-valuenow", "92");
      await expect(page.locator("[data-page-loader]")).toBeVisible();
      const placement = await page.locator("[data-loader-counter]").evaluate((element) => {
        const number = element.querySelector("span")!.getBoundingClientRect();
        const symbol = element.querySelector("small")!.getBoundingClientRect();
        return { center: (number.left + symbol.right) / 2, viewport: innerWidth };
      });
      expect(Math.abs(placement.center - placement.viewport / 2)).toBeLessThan(2);
      const sweep = page.locator("[data-loader-radar-sweep]");
      const rotation = await sweep.evaluate((element) => getComputedStyle(element).transform);
      await expect.poll(() => sweep.evaluate((element) => getComputedStyle(element).transform)).not.toBe(rotation);
    } finally {
      releaseFonts();
    }
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    const values = await page.evaluate(() => window.vectorLoadingProgress);
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(100);
    expect(values.some((value) => value > 0 && value < 100)).toBe(true);
    expect(values.every((value, index) => index === 0 || value >= values[index - 1])).toBe(true);

    const faq = page.getByRole("region", { name: "Tanya jawab.", exact: true });
    await faq.evaluate((element) => element.scrollIntoView({ behavior: "instant" }));
    const position = await page.evaluate(() => window.scrollY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-page-loader]")).toHaveCount(0, { timeout: 25_000 });
    await expect.poll(() => page.evaluate(() => window.vectorLoadingProgress.at(-1))).toBe(100);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });
}

test("the loading screen stays dismissed during client navigation", async ({ page }) => {
  await page.goto("/edukasi");
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  const article = page.getByRole("article").first();
  const title = await article.getByRole("heading", { level: 2 }).innerText();
  const articleLink = article.getByRole("link", { name: "Baca panduan", exact: true });
  const href = await articleLink.getAttribute("href");
  await articleLink.click();
  await expect(page).toHaveURL(new URL(href!, page.url()).href);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(title, { timeout: 20_000 });
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  await page.getByRole("link", { name: "Semua panduan", exact: true }).click();
  await expect(page.getByRole("searchbox", { name: "Cari panduan", exact: true })).toBeVisible();
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);
});

test("the loading screen stays absent across normal document navigation and history", async ({ page }) => {
  for (const route of ["/", "/masuk", "/edukasi"]) {
    await page.goto(route);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);
  }
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Selamat datang kembali." })).toBeVisible();
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);
});

test("the loading screen appears on dashboard refresh but stays absent after login and menu changes", async ({ page }) => {
  const id = randomUUID();
  const email = `${id}@loading-test.invalid`;
  const password = "test-password-2026";
  await db().user.create({ data: {
    id, name: "Petani Loading Uji", email, emailVerified: true, role: "farmer",
    accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) } },
  } });
  try {
    await page.goto("/masuk");
    await page.getByLabel("Nomor WhatsApp atau email").fill(email);
    await page.getByLabel(/^Kata sandi/).fill(password);
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/radar$/);
    const navigation = page.getByRole("navigation", { name: "Navigasi utama", exact: true });
    await expect(navigation).toBeVisible();
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);

    for (const menu of ["Laporan", "Petak", "Radar"]) {
      await navigation.getByRole("link", { name: menu, exact: true }).click();
      await expect(navigation.getByRole("link", { name: menu, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.locator("[data-page-loader]")).toHaveCount(0);
      expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("progressbar", { name: "Memuat halaman VECTOR" })).toBeVisible();
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.vectorLoadingProgress.at(-1))).toBe(100);

    await navigation.getByRole("link", { name: "Laporan", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Laporan saya", exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.vectorLoadingProgress)).toEqual([]);
  } finally {
    await db().user.deleteMany({ where: { id } });
  }
});

test("the loading screen supports reduced motion and pages without JavaScript", async ({ browser }) => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  try {
    const page = await reduced.newPage();
    await page.goto("/");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeVisible();
  } finally {
    await reduced.close();
  }
  const withoutJavaScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await withoutJavaScript.newPage();
    await page.goto("/");
    await page.reload();
    await expect(page.locator("[data-page-loader]")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeVisible();
  } finally {
    await withoutJavaScript.close();
  }
});
