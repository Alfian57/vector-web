import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { expect, test } from "@playwright/test";
import { conditionIdsByCrop } from "../../lib/domain";
import { db } from "../../lib/server/db";
import { testClientIp } from "./helpers/pilot-fixtures";

const password = "test-password-2026";
const origin = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").origin;
const summaries = Array.from({ length: 15 }, (_, index) => ({
  id: `district-${index + 1}`,
  name: `Kecamatan Sawah Uji dengan Nama Panjang ${String(index + 1).padStart(2, "0")}`,
  crop: "rice",
  finding: conditionIdsByCrop.rice[index % conditionIdsByCrop.rice.length],
  count: index + 3,
  clustered: true,
}));
const snapshot = {
  updatedAt: "2026-11-29T10:00:00.000Z",
  summaries,
  trend: [
    { startOn: "2026-11-02", endOn: "2026-11-08", count: 2 },
    { startOn: "2026-11-09", endOn: "2026-11-15", count: 3 },
    { startOn: "2026-11-16", endOn: "2026-11-22", count: 5 },
    { startOn: "2026-11-23", endOn: "2026-11-29", count: 11 },
  ],
};

test.afterAll(async () => {
  await db().$disconnect();
});

test("Radar keeps its dashboard shell while loading and fits filters and cluster tables responsively", async ({
  page,
}) => {
  const id = randomUUID();
  const email = `${id}@radar-layout.invalid`;
  await db().user.create({
    data: {
      id,
      name: "Petani Layout Uji",
      email,
      emailVerified: true,
      role: "farmer",
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) },
      },
    },
  });

  let releaseRadar!: () => void;
  const radarGate = new Promise<void>((resolve) => {
    releaseRadar = resolve;
  });
  try {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": testClientIp(id) });
    const login = await page.request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: { email, password },
    });
    expect(login.ok(), await login.text()).toBeTruthy();
    await page.route("**/api/radar", async (route) => {
      await radarGate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snapshot) });
    });
    await page.route("**/api/weather", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          observedAt: "2026-11-29T10:00:00.000Z",
          fetchedAt: "2026-11-29T10:00:00.000Z",
          windSpeed: 7.2,
          windDirection: 145,
          humidity: 95,
        }),
      }),
    );
    await page.route("**/api/map-package", (route) => route.fulfill({ status: 503, body: "{}" }));

    await page.goto("/radar", { waitUntil: "domcontentloaded" });
    const visibleShells = page.locator(".dashboard-shell:visible");
    await expect(visibleShells).toHaveCount(1);
    const shell = visibleShells.first();
    await expect(shell).toBeVisible();
    await expect(page.locator(".dashboard-rail:visible").first()).toBeVisible();
    await expect(page.locator(".dashboard-top:visible").first()).toBeVisible();
    await expect(page.locator(".dashboard-skeleton:visible").first()).toBeVisible();
    await expect(page.locator(".dashboard-nav:visible")).toHaveCount(1);

    releaseRadar();
    await expect(page.getByRole("heading", { name: "Klaster aktif" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Kecamatan dengan klaster aktif" })).toBeVisible();
    const cropFilter = page.getByLabel("Filter komoditas radar");
    const findingFilter = page.getByLabel("Filter temuan radar");
    await expect(cropFilter).toHaveCSS("background-image", /url\(/);
    await expect(findingFilter).toHaveCSS("background-image", /url\(/);
    await cropFilter.focus();
    await page.keyboard.press("Tab");
    await expect(findingFilter).toBeFocused();
    expect(await findingFilter.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");

    const brand = page.locator(".dashboard-brand");
    const navbar = page.locator(".dashboard-top");
    const alignment = await Promise.all([
      brand.evaluate((element) => element.getBoundingClientRect().height),
      navbar.evaluate((element) => element.getBoundingClientRect().height),
      brand.locator("a > span:first-child").evaluate((element) => getComputedStyle(element).padding),
    ]);
    expect(Math.abs(alignment[0] - alignment[1])).toBeLessThanOrEqual(1);
    expect(alignment[2]).not.toBe("0px");
    await expect(brand).not.toContainText("Radar hama tanaman");
    await expect(brand.locator("a > span:first-child")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(page.locator('.dashboard-nav a[aria-current="page"]')).toHaveCSS(
      "background-color",
      "rgb(238, 246, 212)",
    );

    for (const width of [1600, 1050, 390]) {
      await page.setViewportSize({ width, height: 980 });
      await expect(page.locator(".dashboard-shell:visible").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width >= 1050) {
        const tableRegion = page.getByRole("region", { name: "Kecamatan dengan klaster aktif" });
        const overflow = await tableRegion.evaluate((element) => element.scrollWidth - element.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        if (width === 1600) {
          const panelWidth = await page
            .locator(".dashboard-radar-clusters")
            .evaluate((element) => element.getBoundingClientRect().width);
          expect(panelWidth).toBeGreaterThanOrEqual(430);
        }
      }
    }

    await page.setViewportSize({ width: 1440, height: 980 });
    const clustersPagination = page.getByRole("navigation", { name: "Halaman klaster aktif" });
    await clustersPagination.getByRole("button", { name: "Buka halaman 2" }).click();
    await expect(page).toHaveURL(/(?:\?|&)clustersPage=1(?:&|$)/);
    await expect(page.getByRole("table", { name: "Kecamatan dengan klaster aktif" })).toContainText(
      "Kecamatan Sawah Uji dengan Nama Panjang 01",
    );
    await page.goBack();
    await expect(page).not.toHaveURL(/clustersPage=/);

    await cropFilter.selectOption("rice");
    await expect(page).toHaveURL(/(?:\?|&)crop=rice(?:&|$)/);
    await findingFilter.selectOption("disease_leaf_blast");
    await expect(page).toHaveURL(/(?:\?|&)finding=disease_leaf_blast(?:&|$)/);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(cropFilter).toHaveValue("rice");
    await expect(findingFilter).toHaveValue("disease_leaf_blast");
    await page.goBack();
    await expect(page).toHaveURL(/(?:\?|&)crop=rice(?:&|$)/);
  } finally {
    releaseRadar();
    await db().user.deleteMany({ where: { id } });
  }
});
