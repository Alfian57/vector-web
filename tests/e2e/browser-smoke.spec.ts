import { expect, test } from "@playwright/test";

test("the public landing and sign-in pages render and navigate in the secondary browser", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Pindai Tanaman", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "Buka menu" }).click();
  await expect(page.getByRole("navigation", { name: "Navigasi beranda" }).getByRole("link", { name: "Pindai Tanaman" }))
    .toBeVisible();
  await page.goto("/masuk");
  await expect(page.getByRole("heading", { name: "Selamat datang kembali." })).toBeVisible();
  await expect(page.getByLabel("Nomor WhatsApp atau email")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
