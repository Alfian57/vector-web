import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { account, baseURL, createPhoneGenerator } from "./helpers/pilot-fixtures";

const suggestionPhone = createPhoneGenerator(80);
const manualPhone = createPhoneGenerator(81);
const pendingAnalysisPhone = createPhoneGenerator(82);
const transparentPhone = createPhoneGenerator(83);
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

async function openReportForm(page: Page) {
  await page.goto("/radar/reports");
  await page.getByRole("button", { name: "Buat laporan" }).click();
  await expect(page.getByRole("dialog", { name: "Buat laporan" })).toBeVisible();
}

async function selectPhoto(page: Page, source: "gallery" | "camera") {
  await expect(page.getByRole("button", { name: "Pilih foto daun" })).toBeEnabled();
  const jpeg = await sharp({
    create: { width: 384, height: 320, channels: 3, background: source === "camera" ? "#47743a" : "#327828" },
  })
    .jpeg()
    .toBuffer();
  const input =
    source === "camera" ? page.locator('input[capture="environment"]') : page.locator('input[type="file"]').first();
  await input.setInputFiles({ name: "daun.jpg", mimeType: "image/jpeg", buffer: jpeg });
}

async function uploadPhoto(page: Page, expectedStatus: number, source: "gallery" | "camera" = "gallery") {
  const predictionResponse = page.waitForResponse("**/api/ai/predict");
  await selectPhoto(page, source);
  expect((await predictionResponse).status()).toBe(expectedStatus);
}

test("automatically applies AI to each valid photo and keeps the previous result when replacement fails", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  try {
    await account(context, suggestionPhone(), "Petani AI UI");
    let photoPrediction = prediction;
    await page.route("**/api/ai/predict", (route) => route.fulfill({ json: photoPrediction }));
    await openReportForm(page);
    const continueButton = page.getByRole("button", { name: "Lanjut buat laporan" });
    await expect(continueButton).toBeDisabled();
    await expect(page.locator('select[name="crop"]')).toHaveCount(0);
    await uploadPhoto(page, 200);
    const suggestion = page.getByRole("region", { name: "Saran AI" });
    await expect(suggestion).toBeVisible();
    await expect(suggestion.getByRole("listitem").filter({ hasText: "Trips" })).toContainText("13%");
    await expect(suggestion.getByText("62%", { exact: true })).toBeVisible();
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    await expect(page.locator('select[name="crop"]')).toHaveValue("chili");
    await expect(page.locator('select[name="finding"]')).toHaveValue("disease_anthracnose");
    await expect(page.getByRole("button", { name: "Gunakan saran AI" })).toBeHidden();

    await page.getByRole("button", { name: "Ganti foto" }).click();
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "rusak.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("bukan data foto"),
      });
    await expect(page.getByText(/Foto tidak terbaca/)).toBeVisible();
    await expect(continueButton).toBeDisabled();
    await expect(suggestion).toBeVisible();
    await page.getByRole("button", { name: "Gunakan foto sebelumnya" }).click();
    await expect(continueButton).toBeEnabled();

    const riceCondition = { label: "disease_leaf_blast", category: "disease", confidence: 0.91 };
    photoPrediction = {
      ...prediction,
      crop: { label: "rice", confidence: 0.96 },
      condition: riceCondition,
      topConditions: [riceCondition],
      proof: "replacement-photo-proof",
    };
    await uploadPhoto(page, 200, "camera");
    await expect(suggestion.getByRole("heading", { name: "Blas daun" })).toBeVisible();
    await expect(suggestion.getByText("Padi", { exact: true })).toBeVisible();
    await continueButton.click();
    await expect(page.locator('select[name="crop"]')).toHaveValue("rice");
    await expect(page.locator('select[name="finding"]')).toHaveValue("disease_leaf_blast");
  } finally {
    await context.close();
  }
});

test("keeps manual selections made while AI is analyzing and lets the farmer apply the suggestion", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  let releasePrediction = () => {};
  const predictionAllowed = new Promise<void>((resolve) => {
    releasePrediction = () => resolve();
  });
  try {
    await account(context, pendingAnalysisPhone(), "Petani AI pilihan manual");
    await page.route("**/api/ai/predict", async (route) => {
      await predictionAllowed;
      await route.fulfill({ json: prediction });
    });
    await openReportForm(page);
    await selectPhoto(page, "gallery");
    await expect(page.getByText("Menganalisis foto dengan AI…")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Lanjut buat laporan" }).click();
    const save = page.getByRole("button", { name: "Simpan laporan", exact: true });
    await expect(save).toBeDisabled();
    const crop = page.locator('select[name="crop"]');
    const finding = page.locator('select[name="finding"]');
    await finding.selectOption("disease_leaf_blast");

    releasePrediction();
    const apply = page.getByRole("button", { name: "Gunakan saran AI" });
    await expect(apply).toBeVisible();
    await expect(save).toBeEnabled();
    await expect(crop).toHaveValue("rice");
    await expect(finding).toHaveValue("disease_leaf_blast");

    await apply.click();
    await expect(crop).toHaveValue("chili");
    await expect(finding).toHaveValue("disease_anthracnose");
    await crop.selectOption("corn");
    await expect(finding).toHaveValue("unknown");
  } finally {
    releasePrediction();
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
    await page.getByRole("button", { name: "Lanjut buat laporan" }).click();
    await expect(page.getByRole("button", { name: "Simpan laporan" })).toBeEnabled();
    await expect(page.locator('select[name="crop"]')).toHaveValue("rice");
    await expect(page.locator('select[name="finding"]')).toHaveValue("unknown");
  } finally {
    await context.close();
  }
});

test("keeps manual reporting available for transparent images", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  try {
    await account(context, transparentPhone(), "Petani foto transparan");
    let requests = 0;
    await page.route("**/api/ai/predict", (route) => {
      requests++;
      return route.fulfill({ json: prediction });
    });
    await openReportForm(page);
    const png = await sharp({
      create: { width: 384, height: 320, channels: 4, background: { r: 40, g: 120, b: 40, alpha: 0 } },
    })
      .png()
      .toBuffer();
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
    await expect(page.getByText(/Gambar tidak terdeteksi sebagai tanaman/)).toBeVisible();
    await page.getByRole("button", { name: "Lanjut buat laporan" }).click();
    await expect(page.getByRole("button", { name: "Simpan laporan" })).toBeEnabled();
    expect(requests).toBe(0);
  } finally {
    await context.close();
  }
});
