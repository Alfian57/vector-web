import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { expect, test, type BrowserContext } from "@playwright/test";
import { db } from "../../lib/server/db";
import { origin, password } from "./helpers/pilot-fixtures";

let ownerId: string;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;

async function signIn(context: BrowserContext) {
  if (cookies) {
    await context.addCookies(cookies);
    return;
  }
  ownerId = randomUUID();
  const email = `${ownerId}@reports-presentation.invalid`;
  await db().user.create({
    data: {
      id: ownerId,
      name: "Pengguna laporan uji",
      email,
      emailVerified: true,
      role: "farmer",
      accounts: {
        create: {
          id: randomUUID(),
          accountId: ownerId,
          providerId: "credential",
          password: await hashPassword(password),
        },
      },
    },
  });
  expect(
    (await context.request.post("/api/auth/sign-in/email", { headers: origin, data: { email, password } })).status(),
  ).toBe(200);
  cookies = await context.cookies();
}

test.afterAll(async () => {
  if (ownerId) await db().user.deleteMany({ where: { id: ownerId } });
  await db().$disconnect();
});

test("local cards use their own photos and the correction page preserves the report", async ({ page, context }) => {
  await signIn(context);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  let posted: Record<string, unknown> | undefined;
  await page.route(/\/api\/reports(?:\?.*)?$/, async (route) => {
    if (route.request().method() === "POST") {
      const request = route.request();
      const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
        headers: { "content-type": request.headers()["content-type"] },
      }).formData();
      posted = JSON.parse(String(form.get("report")));
      expect(form.get("photo")).toBeInstanceOf(File);
      await route.fulfill({ status: 503, json: { error: "Pengiriman belum tersedia pada pengujian." } });
    } else await route.fulfill({ json: { reports: [], hasMore: false, totalPages: 0 } });
  });
  await page.goto("/radar/reports");
  await expect(page.getByRole("heading", { name: "Laporan saya", exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => indexedDB.databases().then((items) => items.some((item) => item.name === "vektor"))),
    )
    .toBe(true);
  const ids = [randomUUID(), randomUUID()];
  await page.evaluate(
    async ({ ownerId, ids }) => {
      const photos = await Promise.all(
        ["#296e32", "#d8b638"].map(async (color) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 32;
          const drawing = canvas.getContext("2d")!;
          drawing.fillStyle = color;
          drawing.fillRect(0, 0, 32, 32);
          return new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/png"));
        }),
      );
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("vektor");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const database = open.result;
          const transaction = database.transaction("queue", "readwrite");
          ids.forEach((id, index) =>
            transaction.objectStore("queue").put({
              id,
              ownerId,
              photo: photos[index],
              error: "Pilih lokasi di wilayah uji Karawang.",
              report: {
                id,
                observedAt: new Date(Date.now() - (index + 1) * 60000).toISOString(),
                crop: "rice",
                finding: index ? "disease_brown_spot" : "pest_brown_planthopper",
                longitude: 106,
                latitude: -6.3,
                notes: "Catatan pengamatan uji",
              },
            }),
          );
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      });
      navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: "vektor-queue-changed" }));
    },
    { ownerId, ids },
  );
  const pending = page.getByRole("region", { name: "Belum terkirim · 2 laporan", exact: true });
  await expect(pending.getByRole("listitem")).toHaveCount(2);
  const photos = pending.getByRole("img", { name: /^Foto laporan Padi/ });
  await expect(photos).toHaveCount(2);
  for (const photo of await photos.all())
    await expect
      .poll(() => photo.evaluate((node) => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0))
      .toBe(true);
  expect(
    await photos.evaluateAll(async (items) => {
      const photos = items as HTMLImageElement[];
      const contents = await Promise.all(
        photos.map(async (image) => Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer())).join(",")),
      );
      return contents[0] !== contents[1] && photos.every((image) => image.src.startsWith("blob:"));
    }),
  ).toBe(true);
  await expect(page.getByRole("heading", { name: "Belum ada laporan.", exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("reports-reference-desktop.png"), fullPage: true });
  await pending.getByRole("link", { name: "Perbaiki", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/radar/reports/${ids[0]}/edit$`));
  await expect(page.getByRole("heading", { name: "Perbaiki laporan", exact: true })).toBeVisible();
  const preview = page.getByRole("img", { name: "Pratinjau foto daun", exact: true });
  await expect
    .poll(() => preview.evaluate((node) => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0))
    .toBe(true);
  await expect(page.getByLabel("Catatan gejala")).toHaveValue("Catatan pengamatan uji");
  await expect(page.getByLabel("Bujur", { exact: false })).toHaveValue("106");
  const picker = page.getByRole("group", { name: "Lokasi di Karawang", exact: true });
  const canvas = picker.getByRole("region", { name: "Map", exact: true });
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(picker.getByText("Memuat peta Karawang…", { exact: true })).toBeHidden({ timeout: 30_000 });
  await expect(picker.getByRole("link", { name: "OpenStreetMap", exact: false })).toBeVisible();
  await canvas.click();
  await expect(page.getByLabel("Bujur", { exact: false })).not.toHaveValue("106");
  await page.screenshot({ path: test.info().outputPath("report-correction-desktop.png"), fullPage: true });
  for (const width of [1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
  await page.screenshot({ path: test.info().outputPath("report-correction-mobile.png"), fullPage: true });
  await page.getByLabel("Catatan gejala").fill("Koreksi laporan pengamatan uji");
  await page.getByLabel("Bujur", { exact: false }).fill("107.2");
  await page.getByRole("button", { name: "Simpan laporan", exact: true }).click();
  await expect(page).toHaveURL(/\/radar\/reports(?:\?.*)?$/);
  await expect(page.getByRole("heading", { name: "Laporan saya", exact: true })).toBeVisible();
  await expect.poll(() => posted?.notes).toBe("Koreksi laporan pengamatan uji");
  expect(posted?.id).toBe(ids[0]);
  expect(posted?.longitude).toBe(107.2);
  await expect(
    page
      .getByRole("region", { name: "Belum terkirim · 2 laporan", exact: true })
      .getByText("Tersimpan di perangkat", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("received cards use authenticated report photos, keep details and filtering, and handle missing images", async ({
  page,
  context,
}) => {
  await signIn(context);
  const ids = [randomUUID(), randomUUID()];
  const records = ids.map((id, index) => ({
    id,
    observedAt: new Date(Date.now() - 60000).toISOString(),
    longitude: 107.2,
    latitude: -6.3,
    crop: "rice",
    finding: "disease_brown_spot",
    notes: `Pengamatan ${index + 1}`,
    status: "verified",
    aiPrediction: null,
    severity: "mild",
    reviewNote: "Periksa kembali tanaman sesuai catatan lapangan.",
    reviewRevision: 1,
    districtId: "32-15-03",
    districtName: "Telukjambe Timur",
  }));
  await page.route(/\/api\/reports(?:\?.*)?$/, async (route) => {
    const status = new URL(route.request().url()).searchParams.get("status");
    const reports = status && status !== "verified" ? [] : records;
    await route.fulfill({ json: { reports, hasMore: false, totalPages: reports.length ? 1 : 0 } });
  });
  const photo = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL3sAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route(`**/api/reports/${ids[0]}/photo`, (route) =>
    route.fulfill({ contentType: "image/png", body: photo }),
  );
  await page.route(`**/api/reports/${ids[1]}/photo`, (route) => route.fulfill({ status: 404 }));
  await page.goto("/radar/reports");
  const list = page.getByRole("list", { name: "Laporan terkirim", exact: true });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const first = list.getByRole("listitem").nth(0);
  await expect(first.getByRole("img")).toHaveAttribute("src", `/api/reports/${ids[0]}/photo`);
  await expect
    .poll(() => first.locator("img").evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))
    .toBe(true);
  await expect(
    list.getByRole("listitem").nth(1).getByRole("img", { name: "Foto laporan tidak tersedia" }),
  ).toBeVisible();
  const detail = first.getByRole("button", { name: "Lihat detail", exact: true });
  await detail.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Detail laporan", exact: true });
  await expect(dialog.getByText("Periksa kembali tanaman sesuai catatan lapangan.", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup detail laporan" }).click();
  await expect(detail).toBeFocused();
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter laporan", exact: true });
  await filter.getByLabel("Status").selectOption("pending");
  await filter.getByRole("button", { name: "Terapkan filter" }).click();
  await expect(page.getByText("Tidak ada laporan yang cocok", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hapus filter", exact: true }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: /^Buka antrean perangkat/ }).click();
  const queue = page.getByRole("dialog", { name: "Antrean perangkat", exact: true });
  await expect(queue.getByText("Antrean kosong.", { exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Tutup antrean perangkat" }).click();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});
