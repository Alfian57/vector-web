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

test("the report table keeps the current page when returning from a filtered view", async ({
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
    await route.fulfill({ json: { reports, hasMore: false, totalPages: reports.length ? 2 : 0 } });
  });
  await page.goto("/radar/reports?page=1");
  const table = page.getByRole("table", { name: "Laporan terkirim", exact: true });
  const reportRows = table.getByRole("row").filter({ has: page.getByRole("button", { name: "Lihat detail", exact: true }) });
  await expect(reportRows).toHaveCount(2);
  const first = reportRows.first();
  await expect(first.getByRole("link", { name: "Lihat foto", exact: true })).toHaveAttribute(
    "href",
    `/api/reports/${ids[0]}/photo`,
  );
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
  await page.goBack();
  await expect(reportRows).toHaveCount(2);
  await expect(page).toHaveURL(/\/radar\/reports\?page=1$/);
  await page.goForward();
  await expect(page.getByText("Tidak ada laporan yang cocok", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hapus filter", exact: true }).click();
  await expect(reportRows).toHaveCount(2);
  await page.getByRole("button", { name: /^Buka antrean perangkat/ }).click();
  const queue = page.getByRole("dialog", { name: "Antrean perangkat", exact: true });
  await expect(queue.getByText("Antrean kosong.", { exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Tutup antrean perangkat" }).click();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});
