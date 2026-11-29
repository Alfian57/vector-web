import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    vectorLoadingProgress: number[];
  }
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`the loading screen reaches 100 and repeats on refresh at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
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

    let releaseFonts!: () => void;
    const fontsReady = new Promise<void>((resolve) => { releaseFonts = resolve; });
    await page.route("**/*.woff2", async (route) => {
      await fontsReady;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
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
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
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
});

test("the loading screen supports reduced motion and pages without JavaScript", async ({ browser }) => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  try {
    const page = await reduced.newPage();
    await page.goto("/");
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeVisible();
  } finally {
    await reduced.close();
  }
  const withoutJavaScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await withoutJavaScript.newPage();
    await page.goto("/");
    await expect(page.locator("[data-page-loader]")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeVisible();
  } finally {
    await withoutJavaScript.close();
  }
});
