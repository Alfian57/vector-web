import { expect, test } from "@playwright/test";
import type { Account } from "../../lib/domain";

declare global {
  interface Window {
    navbarScrollSamples: number[];
  }
}

for (const [role, destination] of [["farmer", "/radar"], ["officer", "/ppl"], ["admin", "/admin"]] as const) {
  test(`the landing navbar links to the ${role} dashboard on desktop and mobile`, async ({ page }) => {
    let session: Account | null = { id: `navbar-${role}`, name: "Akun navigasi uji", role, whatsappLinked: false };
    await page.route("**/api/session", (route) => route.fulfill({ json: session }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
      "href",
      destination,
      { timeout: 15_000 },
    );
    await expect(header.getByRole("link", { name: "Masuk", exact: true })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await header.getByRole("button", { name: "Buka menu", exact: true }).click();
    await expect(header.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
      "href",
      destination,
      { timeout: 15_000 },
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

    session = null;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(header.getByRole("link", { name: "Masuk", exact: true })).toHaveAttribute("href", "/masuk", {
      timeout: 15_000,
    });
    await expect(header.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
  });

  test(`education headers link to the ${role} dashboard and update after logout`, async ({ page }) => {
    let session: Account | null = { id: `education-${role}`, name: "Akun edukasi uji", role, whatsappLinked: false };
    await page.route("**/api/session", (route) => route.fulfill({ json: session }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/edukasi");
    const navigation = page.getByRole("navigation", { name: "Navigasi edukasi", exact: true });
    await expect(navigation.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
      "href",
      destination,
      { timeout: 15_000 },
    );
    await expect(navigation.getByRole("link", { name: "Beranda", exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(navigation.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Baca panduan", exact: true }).first().click();
    await expect(navigation.getByRole("link", { name: "Pusat edukasi", exact: true })).toHaveCount(0);
    await expect(navigation.getByRole("link")).toHaveCount(1);
    await expect(navigation.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
      "href",
      destination,
      { timeout: 15_000 },
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    session = null;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(navigation.getByRole("link", { name: "Masuk", exact: true })).toHaveAttribute("href", "/masuk", {
      timeout: 15_000,
    });
    await expect(navigation.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
  });
}

test("the landing navbar keeps the login link for visitors and an unavailable session", async ({ page }) => {
  await page.route("**/api/session", (route) => route.fulfill({ json: null }));
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Masuk", exact: true })).toHaveAttribute("href", "/masuk");
  await expect(header.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
  await page.unroute("**/api/session");
  await page.route("**/api/session", (route) => route.fulfill({ status: 503, json: { message: "Sesi belum tersedia." } }));
  await page.reload();
  await expect(page.locator("[data-page-loader]")).toHaveCount(0);
  await expect(header.getByRole("link", { name: "Masuk", exact: true })).toHaveAttribute("href", "/masuk");
  await expect(header.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
  await page.goto("/edukasi");
  await expect(page.getByRole("navigation", { name: "Navigasi edukasi", exact: true }).getByRole("link", { name: "Masuk", exact: true })).toHaveAttribute("href", "/masuk");
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`navbar sections scroll smoothly without an underline at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.route("**/api/session", (route) => route.fulfill({ json: null }));
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    if (viewport.height >= 600) {
      await expect(page.locator("[data-motion-ready]")).toHaveCount(1, { timeout: 15_000 });
    }
    const header = page.getByRole("banner");
    if (viewport.width <= 1100) await header.getByRole("button", { name: "Buka menu", exact: true }).click();
    const link = header.getByRole("link", { name: "Cara kerja", exact: true, includeHidden: true });
    await page.evaluate(() => {
      window.navbarScrollSamples = [];
      window.addEventListener("scroll", () => window.navbarScrollSamples.push(window.scrollY), { passive: true });
    });
    await link.click();
    await expect(page).toHaveURL(/#cara-kerja$/);
    await expect.poll(() => page.locator("#cara-kerja").evaluate((section) =>
      Math.abs(section.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(section).scrollMarginTop)),
    )).toBeLessThan(3);
    const positions = await page.evaluate(() => window.navbarScrollSamples);
    expect(new Set(positions).size).toBeGreaterThan(1);
    expect(positions.some((position) => position > 0 && position < positions.at(-1)! - 10)).toBe(true);
    await expect(link).toHaveAttribute("aria-current", "location");
    await expect(link).toHaveCSS("text-decoration-line", "none");
    if (viewport.width <= 1100) {
      await expect(header.getByRole("button", { name: "Buka menu", exact: true })).toHaveAttribute("aria-expanded", "false");
    }
  });
}

test("navbar section scrolling respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/session", (route) => route.fulfill({ json: null }));
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const link = page.getByRole("banner").getByRole("link", { name: "Cara kerja", exact: true });
  await link.click();
  await expect(page).toHaveURL(/#cara-kerja$/);
  const placement = await page.locator("#cara-kerja").evaluate((section) => ({
    top: section.getBoundingClientRect().top,
    margin: Number.parseFloat(getComputedStyle(section).scrollMarginTop),
    behavior: getComputedStyle(document.documentElement).scrollBehavior,
  }));
  expect(placement.behavior).toBe("auto");
  expect(Math.abs(placement.top - placement.margin)).toBeLessThan(3);
  await expect(link).toHaveCSS("text-decoration-line", "none");
});

test("the landing navbar Pindai Tanaman CTA opens the report scan flow", async ({ page }) => {
  await page.route("**/api/session", (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const desktopCta = header.getByRole("link", { name: "Pindai Tanaman", exact: true });
  await expect(desktopCta).toHaveAttribute("href", "/radar/reports?dialog=create");

  await page.setViewportSize({ width: 390, height: 844 });
  await header.getByRole("button", { name: "Buka menu", exact: true }).click();
  const mobileMenuLink = page
    .getByRole("navigation", { name: "Navigasi beranda" })
    .getByRole("link", { name: "Pindai Tanaman", exact: true });
  await expect(mobileMenuLink).toHaveAttribute("href", "/radar/reports?dialog=create");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

  await mobileMenuLink.click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar/reports?dialog=create",
  );
});
