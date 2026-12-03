import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import sharp from "sharp";
import { expect, test } from "@playwright/test";
import { db } from "../../lib/server/db";
import { testClientIp } from "./helpers/pilot-fixtures";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const origin = new URL(baseURL).origin;
const password = "test-password-2026";
const createdIds: string[] = [];

const dashboardRoles = [
  { role: "farmer", name: "Petani Menu Uji", label: "Petani", path: "/radar" },
  { role: "officer", name: "Petugas Menu Uji", label: "Petugas PPL", path: "/ppl" },
  { role: "admin", name: "Admin Menu Uji", label: "Admin", path: "/admin" },
] as const;

async function createAccount(role: (typeof dashboardRoles)[number]["role"], name: string) {
  const id = randomUUID();
  const email = `${id}@profile-test.invalid`;
  await db().user.create({
    data: {
      id,
      name,
      email,
      emailVerified: true,
      role,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) },
      },
    },
  });
  createdIds.push(id);
  return { id, name, email };
}

test.afterAll(async () => {
  if (createdIds.length) await db().user.deleteMany({ where: { id: { in: createdIds } } });
  await db().$disconnect();
});

for (const entry of dashboardRoles) {
  test(`the ${entry.role} dashboard can manage its profile and confirm logout`, async ({ browser }) => {
    const user = await createAccount(entry.role, entry.name);
    const context = await browser.newContext({
      baseURL,
      extraHTTPHeaders: { "x-forwarded-for": testClientIp(user.id) },
    });
    let releaseNameResponse = () => {};
    try {
      const signIn = await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email: user.email, password },
      });
      expect(signIn.ok(), await signIn.text()).toBeTruthy();
      const page = await context.newPage();
      await page.goto(entry.path);

      const triggerName = `Akun ${entry.name}, ${entry.label}`;
      await page.getByRole("button", { name: triggerName }).click();
      const accountPanel = page.getByRole("region", { name: "Menu akun" });
      await expect(accountPanel.getByText(user.email)).toBeVisible();
      await expect(accountPanel.getByText("WhatsApp belum terhubung")).toBeVisible();
      await accountPanel.getByRole("link", { name: "Profil" }).click();

      await expect(page).toHaveURL(/\/profil$/);
      await expect(page.getByRole("heading", { name: "Profil akun" })).toBeVisible();
      let namePatchStatus: number | undefined;
      if (entry.role === "farmer") {
        const nameResponseAllowed = new Promise<void>((resolve) => {
          releaseNameResponse = () => resolve();
        });
        await page.route("**/api/profile", async (route) => {
          if (route.request().method() !== "PATCH") return route.continue();
          const response = await route.fetch();
          namePatchStatus = response.status();
          await nameResponseAllowed;
          await route.fulfill({ response });
        });
      }
      await page.getByRole("textbox", { name: /Nama/ }).fill(`${entry.name} Baru`);
      await page.getByRole("button", { name: "Simpan nama" }).click();

      if (entry.role === "farmer") {
        await expect.poll(() => namePatchStatus).toBe(200);
        const avatar = await sharp({
          create: { width: 80, height: 60, channels: 3, background: { r: 38, g: 92, b: 48 } },
        })
          .png()
          .toBuffer();
        await page.locator("#profile-avatar-file").setInputFiles({
          name: "avatar.png",
          mimeType: "image/png",
          buffer: avatar,
        });
        const cropDialog = page.getByRole("dialog", { name: "Atur foto profil" });
        await expect(cropDialog).toBeVisible();
        await cropDialog.getByRole("button", { name: "Putar 90 derajat ke kanan" }).click();
        await cropDialog.getByRole("button", { name: "Gunakan foto ini" }).click();
        await expect(page.getByRole("dialog", { name: "Foto profil berhasil diperbarui." })).toBeVisible();
      }
      releaseNameResponse();
      await expect(page.getByRole("dialog", { name: "Nama berhasil diperbarui." })).toBeVisible();
      if (entry.role === "farmer") {
        await expect(page.getByRole("button", { name: "Hapus foto profil" })).toBeVisible();
      }

      await page.getByRole("link", { name: "Kembali ke dashboard" }).click();
      await expect(page).toHaveURL(new RegExp(`${entry.path.replace("/", "\\/")}($|\\?)`));
      const updatedTrigger = `Akun ${entry.name} Baru, ${entry.label}`;
      await page.getByRole("button", { name: updatedTrigger }).click();
      const updatedPanel = page.getByRole("region", { name: "Menu akun" });
      await updatedPanel.getByRole("button", { name: "Keluar", exact: true }).click();
      const confirmation = page.getByRole("alertdialog", { name: "Keluar dari VECTOR?" });
      await expect(confirmation).toBeVisible();
      await confirmation.getByRole("button", { name: "Batal" }).click();
      await expect(confirmation).toBeHidden();
      expect((await context.request.get("/api/session")).status()).toBe(200);
      expect(await context.request.get("/api/session").then((response) => response.json())).not.toBeNull();

      const profileTab = await context.newPage();
      await profileTab.goto("/profil");
      const profileHeading = profileTab.getByRole("heading", { name: "Profil akun" });
      await expect(profileHeading).toBeVisible();
      await page.bringToFront();
      await page.getByRole("button", { name: updatedTrigger }).click();
      await page
        .getByRole("region", { name: "Menu akun" })
        .getByRole("button", { name: "Keluar", exact: true })
        .click();
      const finalConfirmation = page.getByRole("alertdialog", { name: "Keluar dari VECTOR?" });
      if (entry.role === "farmer") {
        await context.setOffline(true);
        await finalConfirmation.getByRole("button", { name: "Ya, keluar" }).click();
        await expect(finalConfirmation.getByRole("alert")).toContainText("sedang offline");
        await context.setOffline(false);
      }
      await finalConfirmation.getByRole("button", { name: "Ya, keluar" }).click();
      await expect(page).toHaveURL(/\/masuk$/);
      expect(await context.request.get("/api/session").then((response) => response.json())).toBeNull();
      await expect(profileHeading).toBeHidden();
    } finally {
      releaseNameResponse();
      await context.close();
    }
  });
}

test("admin manages account access and article forms with their parent menu active", async ({ browser }) => {
  const admin = await createAccount("admin", "Admin Rute Uji");
  const farmer = await createAccount("farmer", "Petani Akses Uji");
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": testClientIp(admin.id) },
  });
  const title = `Artikel rute uji ${randomUUID()}`;
  try {
    const signIn = await context.request.post("/api/auth/sign-in/email", {
      headers: { origin },
      data: { email: admin.email, password },
    });
    expect(signIn.ok(), await signIn.text()).toBeTruthy();
    const page = await context.newPage();
    await page.goto(`/admin/accounts?q=${encodeURIComponent(farmer.email)}`);
    const farmerRow = page
      .getByRole("table", { name: "Akun dan akses" })
      .getByRole("row")
      .filter({ hasText: farmer.name });
    const nav = page.getByRole("navigation", { name: "Navigasi admin" });
    await expect(nav.getByRole("link", { name: "Akun dan akses" })).toHaveAttribute("aria-current", "page");
    await farmerRow.getByRole("button", { name: "Kelola akses" }).click();
    const accessDialog = page.getByRole("dialog", { name: "Kelola akses" });
    await expect(accessDialog).toContainText(farmer.name);
    await accessDialog.getByLabel("Peran baru").selectOption("officer");
    await accessDialog.getByRole("button", { name: "Simpan peran" }).click();
    await expect(page.getByText("Perubahan akses tersimpan.")).toBeVisible();
    await accessDialog.getByLabel("Alasan").fill("Uji akses sementara");
    await accessDialog.getByRole("button", { name: "Nonaktifkan", exact: true }).click();
    await accessDialog.getByRole("button", { name: "Konfirmasi penonaktifan" }).click();
    await expect(accessDialog.getByRole("button", { name: "Aktifkan akun" })).toBeVisible();
    await accessDialog.getByRole("button", { name: "Tutup dialog akses" }).click();
    await expect(accessDialog).toBeHidden();

    await nav.getByRole("link", { name: "Edukasi", exact: true }).click();
    await expect(nav.getByRole("link", { name: "Edukasi", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Artikel baru" }).click();
    const editorDialog = page.getByRole("dialog", { name: "Artikel baru" });
    await expect(editorDialog).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/education\?create=1$/);
    await editorDialog.getByLabel("Judul", { exact: false }).fill(title);
    await editorDialog.getByLabel("Kategori").fill("Pemantauan padi");
    await editorDialog.getByRole("textbox", { name: /Ringkasan/ }).fill("Panduan memeriksa gejala pada tanaman padi.");
    await editorDialog.getByLabel("Isi panduan", { exact: true }).fill("Amati gejala pada daun dan periksa kondisi petak.");
    await editorDialog.getByRole("button", { name: "Simpan draf", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/education\?edit=[^&]+$/);
    await expect(page.getByRole("dialog", { name: "Draf artikel berhasil disimpan." })).toBeVisible();
    await page.reload();
    const savedEditorDialog = page.getByRole("dialog", { name: "Sunting artikel" });
    await expect(savedEditorDialog.getByLabel("Judul", { exact: false })).toHaveValue(title);

    const articleId = new URL(page.url()).searchParams.get("edit");
    expect(articleId).toBeTruthy();
    await savedEditorDialog.getByRole("button", { name: "Arsipkan", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Arsipkan artikel?" })
      .getByRole("button", { name: "Arsipkan artikel" })
      .click();
    await expect(page.getByRole("table", { name: "Daftar artikel" }).getByRole("cell", { name: title })).toBeVisible();
  } finally {
    await context.close();
    await db().educationArticle.deleteMany({ where: { title } });
  }
});
