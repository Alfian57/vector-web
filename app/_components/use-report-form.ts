"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { aiPredictionResponseSchema, isFindingForCrop, reportInput, type AiPrediction } from "@/lib/domain";
import { apiData } from "@/lib/client";
import { offlineDb, type QueuedReport } from "@/lib/pwa/storage";
import { scheduleReports } from "@/lib/pwa/sync";
import { compressReportPhoto } from "./report-photo";
import type { Coordinates } from "./location-fields";

const blankCoordinates: Coordinates = { longitude: "", latitude: "" };

export function useReportForm({
  ownerId,
  online,
  edit,
  onSaved,
  photoTriggerButton,
}: {
  ownerId: string;
  online: boolean;
  edit?: QueuedReport;
  onSaved: () => void;
  photoTriggerButton: RefObject<HTMLButtonElement | null>;
}) {
  const [photo, setPhoto] = useState<Blob | undefined>(edit?.photo);
  const preview = useRef<HTMLImageElement>(null);
  const [coordinates, setCoordinates] = useState<Coordinates>(
    edit ? { longitude: String(edit.report.longitude), latitude: String(edit.report.latitude) } : blankCoordinates,
  );
  const [issue, setIssue] = useState<{ field: "photo" | "date" | "location" | "form"; message: string }>();
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPrediction, setAiPrediction] = useState<AiPrediction | undefined>(edit?.aiPrediction);
  const [aiProof, setAiProof] = useState<string | undefined>(edit?.aiProof);
  const [aiIssue, setAiIssue] = useState("");
  const analysisRequest = useRef<AbortController>(null);

  useEffect(() => {
    if (!photo || !preview.current) return;
    const url = URL.createObjectURL(photo);
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(
    () => () => {
      analysisRequest.current?.abort();
      analysisRequest.current = null;
    },
    [],
  );

  async function choosePhoto(file?: File) {
    if (!file) return;
    analysisRequest.current?.abort();
    analysisRequest.current = null;
    setAiBusy(false);
    setAiPrediction(undefined);
    setAiProof(undefined);
    setAiIssue("");
    setIssue(undefined);
    setProcessing(true);
    let compressed: Blob;
    try {
      compressed = await compressReportPhoto(file);
      setPhoto(compressed);
    } catch (failure) {
      setIssue({ field: "photo", message: failure instanceof Error ? failure.message : "Foto tidak dapat diproses." });
      setProcessing(false);
      return;
    }
    setProcessing(false);
    if (!online || !navigator.onLine) {
      setAiIssue("Analisis AI tersedia saat perangkat tersambung ke internet.");
      return;
    }
    const controller = new AbortController();
    analysisRequest.current = controller;
    setAiBusy(true);
    try {
      const form = new FormData();
      form.set("file", compressed, "laporan.jpg");
      const result = await apiData("ai/predict", aiPredictionResponseSchema, {
        method: "POST",
        body: form,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
      });
      if (controller.signal.aborted || analysisRequest.current !== controller) return;
      const { proof, ...prediction } = result;
      setAiPrediction(prediction);
      setAiProof(proof);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setAiIssue(failure instanceof Error ? failure.message : "Analisis AI belum tersedia.");
      }
    } finally {
      if (analysisRequest.current === controller) {
        analysisRequest.current = null;
        setAiBusy(false);
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || processing) return;
    setIssue(undefined);
    if (!photo) {
      setIssue({ field: "photo", message: "Pilih foto daun sebelum menyimpan." });
      photoTriggerButton.current?.focus();
      return;
    }
    const fields = new FormData(event.currentTarget);
    const observedAt = new Date(String(fields.get("observedAt")));
    if (!Number.isFinite(observedAt.getTime()) || observedAt.getTime() > Date.now()) {
      setIssue({ field: "date", message: "Waktu pengamatan harus sama dengan atau sebelum waktu sekarang." });
      event.currentTarget.querySelector<HTMLInputElement>('input[name="observedAt"]')?.focus();
      return;
    }
    const result = reportInput.safeParse({
      id: edit?.id ?? crypto.randomUUID(),
      observedAt: observedAt.toISOString(),
      longitude: Number(coordinates.longitude),
      latitude: Number(coordinates.latitude),
      crop: fields.get("crop"),
      finding: fields.get("finding"),
      notes: fields.get("notes"),
    });
    if (!result.success) {
      const invalidLocation = result.error.issues.some(({ path }) => path[0] === "latitude" || path[0] === "longitude");
      setIssue(
        invalidLocation
          ? { field: "location", message: "Periksa kembali lintang dan bujur lokasi." }
          : { field: "form", message: "Periksa kembali isian temuan dan catatan gejala." },
      );
      if (invalidLocation) event.currentTarget.querySelector<HTMLInputElement>('input[name="latitude"]')?.focus();
      return;
    }
    if (!isFindingForCrop(result.data.crop, result.data.finding)) {
      setIssue({ field: "form", message: "Pilih temuan yang sesuai dengan komoditas." });
      return;
    }
    setBusy(true);
    try {
      const database = offlineDb();
      const queued = { id: result.data.id, ownerId, report: result.data, photo, aiPrediction, aiProof };
      const saved = await database.transaction("rw", database.queue, database.accounts, async () => {
        const active = await database.accounts.get("account");
        if (active?.account.id !== ownerId) return false;
        if (edit) {
          const previous = await database.queue.get(edit.id);
          if (previous?.ownerId !== ownerId || !previous.error) return false;
        }
        await database.queue.put(queued);
        return true;
      });
      if (!saved) {
        setIssue({ field: "form", message: "Laporan atau sesi pemilik sudah berubah. Buka kembali antrean laporan." });
        return;
      }
      await scheduleReports().catch(() => {});
      onSaved();
    } catch {
      setIssue({ field: "form", message: "Laporan belum tersimpan. Periksa ruang penyimpanan perangkat." });
    } finally {
      setBusy(false);
    }
  }

  return {
    photo,
    preview,
    coordinates,
    setCoordinates,
    issue,
    busy,
    processing,
    aiBusy,
    aiPrediction,
    aiIssue,
    choosePhoto,
    submit,
  };
}
