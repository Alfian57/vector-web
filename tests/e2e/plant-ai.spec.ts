import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { account, baseURL, createPhoneGenerator } from "./helpers/pilot-fixtures";

const suggestionPhone = createPhoneGenerator(80);
const manualPhone = createPhoneGenerator(81);
const prediction = {
  modelVersion: "a".repeat(64),
  crop: { label: "chili", confidence: 0.94 },
  condition: { label: "disease_anthracnose", category: "disease", confidence: 0.62 },
  topConditions: [
    { label: "disease_anthracnose", category: "disease", confidence: 0.62 },
    { label: "healthy", category: "healthy", confidence: 0.25 },
    { label: "pest_thrips", category: "pest", confidence: 0.13 },
  ],
  proof: "test-only-proof",
};

async function openReportForm(page: import("@playwright/test").Page) {
  await page.goto("/radar/reports");
  await page.getByRole("button", { name: "Buat laporan" }).click();
  await expect(page.getByRole("dialog", { name: "Buat laporan" })).toBeVisible();
}

async function uploadPhoto(page: import("@playwright/test").Page, expectedStatus: number) {
  await expect(page.getByRole("button", { name: "Pilih foto daun" })).toBeEnabled();
  const predictionResponse = page.waitForResponse("**/api/ai/predict");
  const jpeg = await sharp({
    create: { width: 384, height: 320, channels: 3, background: { r: 50, g: 120, b: 40 } },
  })
    .jpeg()
    .toBuffer();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "daun.jpg", mimeType: "image/jpeg", buffer: jpeg });
  expect((await predictionResponse).status()).toBe(expectedStatus);
}

test("shows AI as an optional suggestion and applies it only after the farmer chooses it", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  try {
    await account(context, suggestionPhone(), "Petani AI UI");
    await page.route("**/api/ai/predict", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(prediction) }),
    );
    await openReportForm(page);
    await uploadPhoto(page, 200);
    await expect(page.getByText("Saran AI:", { exact: false })).toBeVisible();
    await expect(page.getByText("Trips · 13%", { exact: true })).toBeVisible();
    await expect(page.getByText(/kondisi 62%/)).toBeVisible();
    await expect(page.locator('select[name="crop"]')).toHaveValue("rice");
    await expect(page.locator('select[name="finding"]')).toHaveValue("unknown");

    await page.getByRole("button", { name: "Gunakan saran AI" }).click();
    await expect(page.locator('select[name="crop"]')).toHaveValue("chili");
    await expect(page.locator('select[name="finding"]')).toHaveValue("disease_anthracnose");
  } finally {
    await context.close();
  }
});

test("keeps manual reporting available when the AI service returns an error", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  try {
    await account(context, manualPhone(), "Petani AI offline UI");
    await page.route("**/api/ai/predict", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "AI sementara tidak tersedia." }),
      }),
    );
    await openReportForm(page);
    await uploadPhoto(page, 503);
    await expect(page.getByText("AI sementara tidak tersedia.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Simpan laporan" })).toBeEnabled();
    await expect(page.locator('select[name="crop"]')).toHaveValue("rice");
    await expect(page.locator('select[name="finding"]')).toHaveValue("unknown");
  } finally {
    await context.close();
  }
});
