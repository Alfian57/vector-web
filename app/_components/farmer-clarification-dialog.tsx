"use client";

import { useState, type FormEvent } from "react";
import { accountRequest, api, errorMessage } from "@/lib/client";
import { tw } from "@/lib/tw";
import { DashboardFormDialog } from "./dashboard-form-dialog";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { useClarifications } from "./report-clarification-history";
import { compressReportPhoto } from "./report-photo";
import { showToast } from "./toast";

export function FarmerClarificationDialog({
  reportId,
  ownerId,
  online,
  onClose,
  onSaved,
}: {
  reportId: string;
  ownerId: string;
  online: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <DashboardFormDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Lengkapi laporan"
      description="Tambahkan keterangan atau foto terkait permintaan PPL."
    >
      <ClarificationResponse key={reportId} reportId={reportId} ownerId={ownerId} online={online} onSaved={onSaved} />
    </DashboardFormDialog>
  );
}

function ClarificationResponse({
  reportId,
  ownerId,
  online,
  onSaved,
}: {
  reportId: string;
  ownerId: string;
  online: boolean;
  onSaved: () => void;
}) {
  const { data, issue: loadIssue, retry } = useClarifications(reportId, 0, ownerId);
  const active = data?.entries.find((entry) => !entry.respondedAt);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || busy || !online) return;
    const fields = new FormData(event.currentTarget);
    const note = String(fields.get("note") ?? "").trim();
    const photo = fields.get("photo");
    const hasPhoto = photo instanceof File && photo.size > 0;
    if (!note && !hasPhoto) {
      setIssue("Tambahkan catatan atau foto.");
      return;
    }
    setBusy(true);
    setIssue("");
    try {
      const form = new FormData();
      form.set("note", note);
      form.set("requestId", active.id);
      if (hasPhoto) form.set("photo", (await compressReportPhoto(photo)).blob, "kelengkapan.jpg");
      await api(
        `reports/${encodeURIComponent(reportId)}/clarifications`,
        accountRequest(ownerId, { method: "PATCH", body: form }),
      );
      showToast("Kelengkapan diterima. Laporan kembali menunggu pemeriksaan.");
      onSaved();
    } catch (error) {
      setIssue(errorMessage(error));
      setBusy(false);
    }
  }

  if (!online && !active)
    return <DashboardState compact kind="offline" title="Hubungkan perangkat untuk melengkapi laporan" />;
  if (loadIssue)
    return (
      <DashboardState
        compact
        kind="error"
        title="Permintaan belum dapat dimuat"
        description={loadIssue}
        action={
          <button type="button" className={tw("secondary")} onClick={retry}>
            Coba lagi
          </button>
        }
      />
    );
  if (!data) return <DashboardSkeleton kind="form" label="Memuat permintaan PPL…" />;
  if (!active) return <DashboardState compact title="Tidak ada permintaan kelengkapan aktif" />;
  return (
    <form className={tw("field-form")} onSubmit={submit}>
      <div className={tw("panel-note")}>
        <strong>Permintaan PPL</strong>
        <p>{active.message}</p>
      </div>
      <label>
        Catatan tambahan <textarea name="note" maxLength={600} rows={3} disabled={busy} />
      </label>
      <label>
        Foto tambahan <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} />
      </label>
      {!online && <p role="status">Sambungkan perangkat untuk mengirim kelengkapan.</p>}
      {issue && (
        <p role="alert" className={tw("error-text")}>
          {issue}
        </p>
      )}
      <button className={tw("primary")} disabled={busy || !online}>
        {busy ? "Mengirim…" : "Kirim kelengkapan"}
      </button>
    </form>
  );
}
