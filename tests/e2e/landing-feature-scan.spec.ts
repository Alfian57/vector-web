import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`the leaf scanner keeps moving across cycles at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/#fitur");
    await expect(page.locator("[data-page-loader]")).toHaveCount(0);
    const scannerTab = page.getByRole("tab", { name: "Periksa foto daun", exact: true });
    await scannerTab.click();
    const panel = page.getByRole("tabpanel", { name: "Periksa foto daun", exact: true });
    await panel.scrollIntoViewIfNeeded();
    const line = page
      .getByRole("tabpanel", { name: "Periksa foto daun", exact: true, includeHidden: true })
      .locator('[class*="scanArea"] > i');
    await expect.poll(() => line.evaluate((element) => element.getAnimations().length)).toBe(1);

    const samples = await line.evaluate(async (element) => {
      const animation = element.getAnimations()[0];
      const area = element.parentElement!;
      const duration = Number(animation.effect!.getTiming().duration);
      animation.pause();
      const positions = [];
      for (const cycle of [0.1, 0.5, 0.8, 0.9, 0.98, 1.1, 1.5, 1.9, 2.3]) {
        animation.currentTime = duration * cycle;
        await new Promise(requestAnimationFrame);
        const areaBounds = area.getBoundingClientRect();
        positions.push({
          y: element.getBoundingClientRect().bottom - areaBounds.top,
          height: areaBounds.height,
          opacity: Number(getComputedStyle(element).opacity),
        });
      }
      animation.play();
      return positions;
    });
    for (const sample of samples) {
      expect(sample.opacity).toBe(1);
      expect(sample.y).toBeGreaterThan(0);
      expect(sample.y).toBeLessThanOrEqual(sample.height + 1);
    }
    // The old scan stopped moving and disappeared in the last fifth of each cycle.
    expect(samples[3].y - samples[2].y).toBeGreaterThan(1);
    expect(samples[4].y - samples[3].y).toBeGreaterThan(1);
    expect(samples[5].y).toBeLessThan(samples[4].y);
    expect(samples[7].y).toBeLessThan(samples[6].y);
    expect(samples[8].y).toBeGreaterThan(samples[7].y);
    const position = await line.evaluate((element) => getComputedStyle(element).transform);
    await expect.poll(() => line.evaluate((element) => getComputedStyle(element).transform)).not.toBe(position);

    await page.getByRole("tab", { name: "Pantau kecamatan", exact: true }).click();
    await expect.poll(() => line.evaluate((element) => element.getAnimations().length)).toBe(0);
    await scannerTab.click();
    await panel.scrollIntoViewIfNeeded();
    await expect.poll(() => line.evaluate((element) => element.getAnimations().length)).toBe(1);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(() => line.evaluate((element) => element.getAnimations().length)).toBe(0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await panel.scrollIntoViewIfNeeded();
    await expect.poll(() => line.evaluate((element) => element.getAnimations().length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
