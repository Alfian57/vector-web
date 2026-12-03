"use client";

import { useState } from "react";
import type { AidAllocation, District } from "@/lib/domain";
import { AidForm } from "./aid-form";
import { AllocationFields } from "./allocation-fields";
import { DeliveryFields } from "./delivery-fields";
import type { AidEdit } from "./aid-correction-types";

export function AidCorrectionForm({
  path,
  edit: currentEdit,
  allocation,
  districts,
  disabled,
  onCancel,
  onSaved,
}: {
  path: string;
  edit: AidEdit;
  allocation: AidAllocation;
  districts: District[];
  disabled: boolean;
  onCancel: () => void;
  onSaved: () => void;
}) {
  // Keep the submitted revision tied to the data used to initialize the form.
  const [edit] = useState(currentEdit);
  const canceling = edit.target === "void-delivery";
  const correction =
    edit.target === "allocation"
      ? { target: edit.target, revision: edit.allocation.revision }
      : { target: edit.target, revision: edit.delivery.revision, deliveryId: edit.delivery.id };
  const note = edit.target === "allocation" ? edit.allocation.note : edit.delivery.note;
  const currentRevision =
    currentEdit.target === "allocation" ? currentEdit.allocation.revision : currentEdit.delivery.revision;

  return (
    <AidForm
      path={path}
      disabled={disabled}
      correction={correction}
      originalNote={note}
      onCancel={onCancel}
      onSaved={onSaved}
      button={
        canceling
          ? "Konfirmasi pembatalan penyaluran"
          : edit.target === "delivery"
            ? "Simpan koreksi penyaluran"
            : "Simpan koreksi alokasi"
      }
      success={
        canceling
          ? "Penyaluran dibatalkan."
          : edit.target === "delivery"
            ? "Koreksi penyaluran tersimpan."
            : "Koreksi alokasi tersimpan."
      }
    >
      {currentRevision !== correction.revision && (
        <p role="status">Data telah berubah. Buka kembali formulir untuk melihat data terbaru.</p>
      )}
      {edit.target === "allocation" ? (
        <>
          <p>Kecamatan, barang, dan satuan dapat dikoreksi sebelum penyaluran pertama.</p>
          <AllocationFields
            districts={districts}
            allocation={edit.allocation}
            delivered={allocation.deliveredQuantity}
            locked={allocation.hasDeliveryHistory}
          />
        </>
      ) : canceling ? (
        <>
          <p>
            Penyaluran untuk <strong>{edit.delivery.recipient}</strong> akan ditandai batal. Jumlahnya kembali tersedia
            pada alokasi ini.
          </p>
        </>
      ) : (
        <>
          <p>Perbarui penerima, jumlah, atau catatan penyaluran dan jelaskan alasan koreksinya.</p>
          <DeliveryFields
            delivery={edit.delivery}
            max={allocation.quantity - allocation.deliveredQuantity + edit.delivery.quantity}
          />
        </>
      )}
    </AidForm>
  );
}
