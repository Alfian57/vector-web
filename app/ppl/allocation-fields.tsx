"use client";

import type { AidAllocation, District } from "@/lib/domain";
import { FieldLabel } from "../_components/field-label";
import { AidQuantity } from "./aid-form";
import { tw } from "@/lib/tw";

export function AllocationFields({
  districts,
  allocation,
  delivered = 0,
  locked = false,
}: {
  districts: District[];
  allocation?: AidAllocation;
  delivered?: number;
  locked?: boolean;
}) {
  const districtId = allocation?.districtId ?? "";

  return (
    <>
      <label>
        <FieldLabel required>Kecamatan penerima</FieldLabel>
        <select
          key={`${allocation?.id ?? "new"}-${districts.length > 0 ? "ready" : "loading"}`}
          name="districtId"
          defaultValue={districtId}
          required
          disabled={locked}
        >
          <option value="" disabled>
            Pilih kecamatan
          </option>
          {districts.map((district) => (
            <option key={district.id} value={district.id}>
              {district.name}
            </option>
          ))}
        </select>
        {locked && <input type="hidden" name="districtId" value={districtId} />}
      </label>
      <label>
        <FieldLabel required>Nama barang</FieldLabel>
        <input
          name="item"
          defaultValue={allocation?.item}
          placeholder="Contoh: Perangkap kuning"
          maxLength={100}
          required
          readOnly={locked}
        />
      </label>
      <div className={tw("form-two")}>
        <AidQuantity min={Math.max(1, delivered)} value={allocation?.quantity} />
        <label>
          <FieldLabel required>Satuan</FieldLabel>
          <input
            name="unit"
            defaultValue={allocation?.unit}
            placeholder="Contoh: lembar"
            required
            maxLength={30}
            readOnly={locked}
          />
        </label>
      </div>
    </>
  );
}
