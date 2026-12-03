import { randomUUID } from "node:crypto";
import { devices, expect, test } from "@playwright/test";
import type { AidAllocations, AidCorrection, AidHistory, Page, RadarSnapshot } from "../../lib/domain";
import { db } from "../../lib/server/db";
import { account, baseURL, createPhoneGenerator, origin } from "./helpers/pilot-fixtures";

const phone = createPhoneGenerator(20);

test.afterAll(async () => {
  await db().$disconnect();
});

test("PPL records aid allocations and concurrent deliveries stay within the balance", async ({ browser }) => {
  const farmer = await browser.newContext({ baseURL });
  const staff = await browser.newContext({ ...devices["Pixel 7"], baseURL });
  const page = await staff.newPage();
  const path = "/api/ppl/aid-allocations";
  const districtId = "32-15-03";
  const item = `Sarung tangan ${randomUUID().slice(0, 8)}`;

  try {
    await Promise.all([account(farmer, phone(), "Petani bantuan"), account(staff, phone(), "PPL bantuan", true)]);
    await page.goto("/ppl/aid-allocations");
    await expect(page).toHaveURL(/\/ppl\/aid-allocations$/);
    await page.getByRole("button", { name: "Buat alokasi" }).click();
    const createDialog = page.getByRole("dialog", { name: "Buat alokasi" });
    await expect(createDialog).toBeVisible();
    await expect(page).toHaveURL(/\/ppl\/aid-allocations\?dialog=create$/);
    await expect(createDialog.getByLabel("Nama barang")).toHaveAttribute("placeholder", "Contoh: Perangkap kuning");
    await expect(createDialog.getByLabel("Nama barang")).toHaveAttribute("required", "");
    await expect(createDialog.getByLabel("Catatan (opsional)")).toBeVisible();
    await expect(createDialog.getByLabel("Kecamatan penerima")).toBeEnabled();
    await createDialog.getByLabel("Kecamatan penerima").selectOption(districtId);
    await createDialog.getByLabel("Nama barang").fill(item);
    await createDialog.getByLabel("Jumlah alokasi").fill("12");
    await createDialog.getByLabel("Satuan").fill("pasang");
    const radarBefore = (await (await staff.request.get("/api/radar")).json()) as RadarSnapshot;
    await createDialog.getByRole("button", { name: "Simpan alokasi" }).click();
    await expect(page.getByRole("dialog", { name: "Alokasi bantuan tersimpan." })).toBeVisible();
    await expect(createDialog).toBeHidden();
    const allocationRow = page
      .getByRole("table", { name: "Daftar alokasi" })
      .getByRole("row")
      .filter({ hasText: item });
    await expect(allocationRow).toBeVisible();
    expect(await (await staff.request.get("/api/radar")).json()).toEqual(radarBefore);

    const list = await staff.request.get(path);
    expect(list.ok()).toBeTruthy();
    const allocations = (await list.json()) as AidAllocations;
    const allocation = allocations.allocations.find((row) => row.item === item)!;
    expect(allocation).toMatchObject({ districtId, quantity: 12, deliveredQuantity: 0 });
    const deliveryPath = `${path}/${allocation.id}`;
    expect((await farmer.request.get(path)).status()).toBe(403);
    expect((await farmer.request.get(deliveryPath)).status()).toBe(403);
    expect((await farmer.request.post(path, { headers: origin, data: allocation })).status()).toBe(403);
    expect((await farmer.request.post(deliveryPath, { headers: origin, data: {} })).status()).toBe(403);
    expect((await staff.request.post(path, { headers: origin, data: allocation })).status()).toBe(200);
    expect((await staff.request.post(path, { headers: origin, data: { ...allocation, quantity: 15 } })).status()).toBe(
      409,
    );

    await allocationRow.getByRole("link", { name: "Lihat penyaluran" }).click();
    await expect(page).toHaveURL(`/ppl/aid-allocations/${allocation.id}`);
    const aid = page.getByRole("main");
    await expect(
      page.getByRole("navigation", { name: "Navigasi PPL" }).getByRole("link", { name: "Alokasi bantuan" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(aid.getByText("Belum ada penyaluran.")).toBeVisible();
    await aid.getByRole("button", { name: "Catat penyaluran" }).click();
    const deliveryDialog = page.getByRole("dialog", { name: "Catat penyaluran" });
    await deliveryDialog.getByLabel("Kelompok penerima").fill("Kelompok Tani Sari");
    await deliveryDialog.getByLabel("Jumlah penyaluran").fill("4");
    await deliveryDialog.getByRole("button", { name: "Simpan penyaluran" }).click();
    await expect(page.getByRole("dialog", { name: "Penyaluran tersimpan." })).toBeVisible();
    await expect(deliveryDialog).toBeHidden();
    await expect(aid.getByText("Kelompok Tani Sari")).toBeVisible();
    await expect(aid.getByRole("status").getByText("Penyaluran sebagian")).toBeVisible();
    await expect(aid.getByText("Sisa 8 pasang")).toBeVisible();

    const deliveries = ["Sejahtera", "Sumber Padi"].map((name) => ({
      id: randomUUID(),
      recipient: `Kelompok Tani ${name}`,
      quantity: 8,
    }));
    const results = await Promise.all(
      deliveries.map((data) => staff.request.post(deliveryPath, { headers: origin, data })),
    );
    expect(results.map((result) => result.status()).sort()).toEqual([201, 409]);
    const saved = deliveries[results.findIndex((result) => result.status() === 201)];
    expect((await staff.request.post(deliveryPath, { headers: origin, data: saved })).status()).toBe(200);
    expect(
      (await staff.request.post(deliveryPath, { headers: origin, data: { ...saved, quantity: 1 } })).status(),
    ).toBe(409);
    const history = (await (await staff.request.get(deliveryPath)).json()) as AidHistory;
    expect(history.deliveries.map(({ quantity }) => quantity)).toEqual([8, 4]);
    await page.reload();
    await expect(aid.getByText("Seluruh alokasi sudah disalurkan.")).toBeVisible({ timeout: 12_000 });
    await expect(aid.getByRole("button", { name: "Catat penyaluran" })).toBeHidden();

    const allocationEdit = { ...allocation, target: "allocation", reason: "Stok dicocokkan kembali", quantity: 16 };
    expect((await farmer.request.patch(deliveryPath, { headers: origin, data: allocationEdit })).status()).toBe(403);
    expect(
      (
        await staff.request.patch(deliveryPath, { headers: origin, data: { ...allocationEdit, quantity: 11 } })
      ).status(),
    ).toBe(409);
    const detail = aid;
    await detail.getByRole("button", { name: "Koreksi alokasi", exact: true }).click();
    const allocationEditDialog = page.getByRole("dialog", { name: "Koreksi alokasi", exact: true });
    await expect(allocationEditDialog.getByLabel("Kecamatan penerima")).toHaveValue(districtId);
    await expect(allocationEditDialog.getByLabel("Kecamatan penerima")).toBeDisabled();
    await expect(allocationEditDialog.getByLabel("Nama barang")).toHaveAttribute("readonly", "");
    await expect(allocationEditDialog.getByLabel("Satuan")).toHaveAttribute("readonly", "");
    await allocationEditDialog.getByLabel("Jumlah alokasi").fill("16");
    await allocationEditDialog.getByLabel("Alasan koreksi alokasi").fill(allocationEdit.reason);
    await allocationEditDialog.getByRole("button", { name: "Simpan koreksi alokasi" }).click();
    await expect(page.getByRole("dialog", { name: "Koreksi alokasi tersimpan." })).toBeVisible();
    await expect(allocationEditDialog).toBeHidden();
    await expect(aid.getByText("Sisa 4 pasang")).toBeVisible();
    expect((await staff.request.post(path, { headers: origin, data: allocation })).status()).toBe(200);
    expect((await staff.request.patch(deliveryPath, { headers: origin, data: allocationEdit })).status()).toBe(409);
    const savedDeliveryRow = page
      .getByRole("table", { name: "Riwayat penyaluran" })
      .getByRole("row")
      .filter({ hasText: saved.recipient });
    await savedDeliveryRow.getByRole("button", { name: "Koreksi penyaluran" }).click();
    const deliveryCorrectionDialog = page.getByRole("dialog", { name: "Koreksi penyaluran", exact: true });
    await deliveryCorrectionDialog.getByLabel("Jumlah penyaluran").fill("6");
    await deliveryCorrectionDialog.getByLabel("Alasan koreksi penyaluran").fill("Jumlah serah terima disesuaikan");
    await deliveryCorrectionDialog.getByRole("button", { name: "Simpan koreksi penyaluran" }).click();
    await expect(page.getByRole("dialog", { name: "Koreksi penyaluran tersimpan." })).toBeVisible();
    await expect(deliveryCorrectionDialog).toBeHidden();
    await expect(aid.getByText("Sisa 6 pasang")).toBeVisible();
    expect((await staff.request.post(deliveryPath, { headers: origin, data: saved })).status()).toBe(200);
    await savedDeliveryRow.getByRole("button", { name: "Batalkan penyaluran" }).click();
    const cancelDialog = page.getByRole("dialog", { name: "Batalkan penyaluran" });
    await cancelDialog.getByLabel("Alasan pembatalan").fill("Bukti penyaluran dibatalkan");
    await cancelDialog.getByRole("button", { name: "Konfirmasi pembatalan penyaluran" }).click();
    await expect(page.getByRole("dialog", { name: "Penyaluran dibatalkan." })).toBeVisible();
    await expect(cancelDialog).toBeHidden();
    await expect(aid.getByText("Sisa 12 pasang")).toBeVisible();
    await expect(detail.getByText("Dibatalkan", { exact: true })).toBeVisible();
    await expect(
      detail.getByRole("table", { name: "Riwayat koreksi bantuan" }).getByText(/Bukti penyaluran dibatalkan/),
    ).toBeVisible();
    const auditPath = `${deliveryPath}?history=corrections`;
    expect((await farmer.request.get(auditPath)).status()).toBe(403);
    const changes = (await (await staff.request.get(auditPath)).json()) as Page<AidCorrection>;
    expect(changes.entries).toMatchObject([
      { kind: "void-delivery", current: { voided: true } },
      { kind: "delivery", previous: { quantity: 8 }, current: { quantity: 6 } },
      { kind: "allocation", previous: { quantity: 12 }, current: { quantity: 16 } },
    ]);

    await detail.getByRole("button", { name: "Koreksi alokasi", exact: true }).click();
    await allocationEditDialog.getByLabel("Jumlah alokasi").fill("18");
    await allocationEditDialog.getByLabel("Alasan koreksi alokasi").fill("Koreksi dari tab lama");
    const newerEdit = {
      ...allocationEdit,
      revision: allocation.revision + 1,
      quantity: 20,
      reason: "Koreksi lebih baru",
    };
    expect((await staff.request.patch(deliveryPath, { headers: origin, data: newerEdit })).status()).toBe(200);
    await expect(allocationEditDialog.getByRole("status")).toContainText("Data telah berubah.");
    await expect(allocationEditDialog.getByLabel("Jumlah alokasi")).toHaveValue("18");
    await allocationEditDialog.getByRole("button", { name: "Simpan koreksi alokasi" }).click();
    await expect(allocationEditDialog.getByRole("alert")).toContainText("Alokasi sudah berubah.");
    await allocationEditDialog.getByRole("button", { name: "Batal", exact: true }).click();

    const remainingDelivery = history.deliveries.find(({ quantity }) => quantity === 4)!;
    const finalCancellation = {
      target: "void-delivery",
      deliveryId: remainingDelivery.id,
      revision: remainingDelivery.revision,
      reason: "Semua penyaluran dibatalkan untuk pengujian",
    };
    expect((await staff.request.patch(deliveryPath, { headers: origin, data: finalCancellation })).status()).toBe(200);
    await page.reload();
    await expect(aid.getByText("Sisa 20 pasang")).toBeVisible();
    await detail.getByRole("button", { name: "Koreksi alokasi", exact: true }).click();
    await expect(allocationEditDialog.getByLabel("Kecamatan penerima")).toBeDisabled();
    await expect(allocationEditDialog.getByLabel("Nama barang")).toHaveAttribute("readonly", "");
    await expect(allocationEditDialog.getByLabel("Satuan")).toHaveAttribute("readonly", "");
  } finally {
    await Promise.all([farmer.close(), staff.close()]);
  }
});
