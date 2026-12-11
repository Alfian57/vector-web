import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { baseURL, origin, testClientIp } from "./helpers/pilot-fixtures";

test.use({ launchOptions: { args: ["--disable-webgl"] } });

test("demo farmer follows a warning, submits an offline survey observation, and completes a PPL request", async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const [farmer, officer, admin] = await Promise.all([
    browser.newContext({ baseURL }), browser.newContext({ baseURL }), browser.newContext({ baseURL }),
  ]);
  const [field, staff] = await Promise.all([farmer.newPage(), officer.newPage()]);
  const photo = await sharp({
    create: { width: 40, height: 40, channels: 3, background: { r: 36, g: 92, b: 46 } },
  })
    .jpeg()
    .toBuffer();
  try {
    const guide = await request.get("/api/education/mulai-mengamati-gejala-padi");
    expect(guide.ok()).toBe(true);
    const [farmerLogin, officerLogin, adminLogin] = await Promise.all([
      farmer.request.post("/api/auth/sign-in/email", {
        headers: { ...origin, "x-forwarded-for": testClientIp("survey-demo-farmer") },
        data: { email: "petani@gmail.com", password: "password" },
      }),
      officer.request.post("/api/auth/sign-in/email", {
        headers: { ...origin, "x-forwarded-for": testClientIp("survey-demo-officer") },
        data: { email: "petugas@gmail.com", password: "password" },
      }),
      admin.request.post("/api/auth/sign-in/email", {
        headers: { ...origin, "x-forwarded-for": testClientIp("survey-demo-admin") },
        data: { email: "admin@gmail.com", password: "password" },
      }),
    ]);
    expect(farmerLogin.ok()).toBe(true);
    expect(officerLogin.ok()).toBe(true);
    expect(adminLogin.ok()).toBe(true);
    for (const [context, role] of [[farmer, "farmer"], [officer, "officer"], [admin, "admin"]] as const) {
      expect(await (await context.request.get("/api/session")).json()).toMatchObject({ role, whatsappLinked: true });
    }
    expect((await admin.request.get("/api/admin/education?status=draft")).ok()).toBe(true);
    if (process.env.VEKTOR_JURY_END_AT) {
      expect(await (await farmer.request.get("/api/radar")).json()).toMatchObject({
        demoActiveUntil: new Date(process.env.VEKTOR_JURY_END_AT).toISOString(),
      });
    }

    await field.goto("/radar/reports", { waitUntil: "domcontentloaded" });
    const notifications = field.getByRole("button", { name: /^Notifikasi/ });
    await notifications.click();
    await field.getByRole("link", { name: "Laporkan hasil pengamatan", exact: true }).click();
    const report = field.getByRole("dialog", { name: "Buat laporan" });
    await expect(report.getByText("Tempuran · Jagung")).toBeVisible({ timeout: 20_000 });
    await expect(report.getByRole("button", { name: "Pilih foto daun" })).toBeVisible();
    await expect(report.getByLabel("Dugaan temuan")).toHaveCount(0);
    await report.getByRole("button", { name: "Tutup dialog" }).press("Enter");
    await expect(report).toBeHidden();

    await staff.goto("/ppl/reports", { waitUntil: "domcontentloaded" });
    await staff.getByLabel("Urutan laporan").selectOption("oldest");
    await expect(staff).toHaveURL(/sort=oldest/);
    await expect(staff.getByRole("columnheader", { name: "Lama menunggu" })).toBeVisible();
    await staff
      .getByRole("navigation", { name: "Navigasi PPL" })
      .getByRole("link", { name: "Survei lapangan" })
      .click();
    await staff.getByRole("link", { name: "Buka survei Karat daun umum di Tempuran", exact: true }).click();
    await expect(staff.getByText("1 dari 3 petak dengan hasil terverifikasi")).toBeVisible();
    const detailUrl = staff.url();

    await notifications.click();
    await field.getByRole("link", { name: "Buka survei", exact: true }).click();
    const survey = field.getByRole("dialog", { name: "Kirim hasil survei" });
    const plots = survey.getByLabel("Petak pengamatan");
    await expect(plots).toBeVisible();
    await plots.selectOption({ label: "Demo · Petak Jagung Tanggul Timur" });
    await farmer.setOffline(true);
    await survey.locator('input[type="file"]').first().setInputFiles({
      name: "hasil-survei.jpg",
      mimeType: "image/jpeg",
      buffer: photo,
    });
    await expect(survey.getByAltText("Pratinjau foto daun")).toBeVisible();
    await survey.getByLabel("Dugaan temuan").selectOption("healthy");
    await survey.getByLabel("Catatan gejala").fill("Pengamatan petak demo saat offline.");
    await survey.getByRole("button", { name: "Simpan laporan", exact: true }).click();
    await expect(survey).toBeHidden();
    await expect(staff.getByRole("link", { name: "Tinjau laporan", exact: true })).toHaveCount(0);

    await farmer.setOffline(false);
    await staff.getByRole("link", { name: "Tinjau laporan", exact: true }).click();
    await staff.getByLabel("Keputusan", { exact: false }).selectOption("verified");
    await staff.getByLabel("Keparahan").selectOption("mild");
    await staff.getByRole("button", { name: "Verifikasi laporan" }).click();
    await expect(staff.getByText("Keputusan verifikasi tersimpan.")).toBeVisible();
    await staff.goto(detailUrl);
    await expect(staff.getByText("2 dari 3 petak dengan hasil terverifikasi")).toBeVisible();
    await expect(staff.getByText("1 dengan temuan sasaran · 1 tanpa gejala · 0 dengan temuan lain")).toBeVisible();

    await notifications.click();
    await field
      .getByRole("region", { name: "Daftar peringatan" })
      .getByRole("link", { name: "Lengkapi laporan" })
      .click();
    const clarification = field.getByRole("dialog", { name: "Lengkapi laporan" });
    await clarification.getByLabel("Catatan tambahan").fill("Perubahan terlihat pada daun bagian bawah.");
    await clarification.getByRole("button", { name: "Kirim kelengkapan" }).click();
    await expect(field.getByText("Kelengkapan diterima. Laporan kembali menunggu pemeriksaan.")).toBeVisible();
  } finally {
    await Promise.all([farmer.close(), officer.close(), admin.close()]);
  }
});
