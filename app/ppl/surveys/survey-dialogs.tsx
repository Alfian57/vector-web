"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { api, apiData, errorMessage, jsonRequest } from "@/lib/client";
import { cropLabels, findings, uuid } from "@/lib/domain";
import { officerSurveyPath } from "@/lib/routes";
import { surveyPageSchema, type SurveyInput } from "@/lib/surveys";
import { tw } from "@/lib/tw";
import { DashboardFormDialog } from "../../_components/dashboard-form-dialog";
import { DashboardSkeleton, DashboardState } from "../../_components/dashboard-state";
import { FieldLabel } from "../../_components/field-label";
import { showToast } from "../../_components/toast";
import { useOfficerData, usePplDistricts } from "../use-ppl-dashboard";

type Cluster = Pick<SurveyInput, "districtId" | "crop" | "finding">;
const createdSurveySchema = z.object({ id: uuid });

export function CreateSurveyDialog({ cluster, onClose }: { cluster: Cluster; onClose: () => void }) {
  const router = useRouter();
  const query = new URLSearchParams(cluster);
  const { data, issue, retry, loading } = useOfficerData(`ppl/surveys?${query}`, surveyPageSchema);
  const { districts } = usePplDistricts();
  const district = districts.find((item) => item.id === cluster.districtId);
  const existing = data?.entries[0];
  const attempt = useRef<{ targetPlots: number; dueAt: string; id: string }>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const due = new Date(`${String(fields.get("dueAt"))}:00+07:00`);
    if (!Number.isFinite(due.getTime()) || due.getTime() <= Date.now()) {
      setFailure("Pilih tenggat setelah waktu sekarang.");
      return;
    }
    const dueAt = due.toISOString();
    const targetPlots = Number(fields.get("targetPlots"));
    const prior = attempt.current;
    const id = prior?.dueAt === dueAt && prior.targetPlots === targetPlots ? prior.id : crypto.randomUUID();
    attempt.current = { targetPlots, dueAt, id };
    setBusy(true);
    setFailure("");
    try {
      const saved = await apiData(
        "ppl/surveys",
        createdSurveySchema,
        jsonRequest("POST", { ...cluster, targetPlots, dueAt, id }),
      );
      showToast(saved.id === id ? "Survei dibuka dan undangan dikirim." : "Survei aktif dibuka.");
      router.replace(officerSurveyPath(saved.id));
    } catch (error) {
      setFailure(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <DashboardFormDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={existing ? "Survei tersedia" : "Buka survei lapangan"}
      description={[existing?.districtName ?? district?.name, cropLabels[cluster.crop], findings[cluster.finding]]
        .filter(Boolean)
        .join(" · ")}
    >
      {existing ? (
        <Link href={officerSurveyPath(existing.id)} className={tw("primary")}>
          Lihat survei aktif
        </Link>
      ) : loading ? (
        <DashboardSkeleton kind="form" label="Memeriksa survei aktif…" />
      ) : issue ? (
        <DashboardState
          compact
          kind="error"
          title="Survei belum tersedia"
          description={issue}
          action={
            <button className={tw("secondary")} onClick={retry}>
              Coba lagi
            </button>
          }
        />
      ) : (
        <form className={tw("field-form")} onSubmit={submit}>
          <label>
            <FieldLabel required>Target petak</FieldLabel>
            <input name="targetPlots" type="number" min={1} max={1000} defaultValue={3} required disabled={busy} />
          </label>
          <label>
            <FieldLabel required>Tenggat survei (WIB)</FieldLabel>
            <input name="dueAt" type="datetime-local" required disabled={busy} />
          </label>
          {failure && (
            <p className={tw("error-text")} role="alert">
              {failure}
            </p>
          )}
          <button className={tw("primary")} disabled={busy}>
            {busy ? "Membuka…" : "Buka dan undang petani"}
          </button>
        </form>
      )}
    </DashboardFormDialog>
  );
}

export function CloseSurveyDialog({
  id,
  pendingReports,
  onClose,
  onSaved,
}: {
  id: string;
  pendingReports: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
    if (!note) {
      setIssue("Isi catatan penutupan.");
      return;
    }
    setBusy(true);
    setIssue("");
    try {
      await api(`ppl/surveys/${id}`, jsonRequest("PATCH", { note }));
      showToast("Ringkasan penutupan survei tersimpan.");
      onSaved();
    } catch (error) {
      setIssue(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <DashboardFormDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="Tutup survei"
      description="Petani masih dapat mengirim draf yang tertunda sebagai laporan biasa."
    >
      <form className={tw("field-form")} onSubmit={submit}>
        {pendingReports > 0 && <p>{pendingReports} laporan tetap tersedia di antrean untuk diperiksa.</p>}
        <label>
          <FieldLabel required>Catatan penutupan</FieldLabel>
          <textarea name="note" rows={3} maxLength={600} required disabled={busy} />
        </label>
        {issue && (
          <p className={tw("error-text")} role="alert">
            {issue}
          </p>
        )}
        <button className={tw("primary")} disabled={busy}>
          {busy ? "Menutup…" : "Tutup survei"}
        </button>
      </form>
    </DashboardFormDialog>
  );
}
