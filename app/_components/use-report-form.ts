"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import {
  aiPredictionResponseSchema,
  isFindingForCrop,
  reportInput,
  type AiPrediction,
  type Crop,
  type Finding,
} from "@/lib/domain";
import { apiData } from "@/lib/client";
import { hasReportIdConflict, offlineDb, type QueuedReport } from "@/lib/pwa/storage";
import { scheduleReports } from "@/lib/pwa/sync";
import type { FarmerSurvey } from "@/lib/surveys";
import { compressReportPhoto } from "./report-photo";
import type { Coordinates } from "./location-fields";

const blankCoordinates: Coordinates = { longitude: "", latitude: "" };
type Classification = { crop: Crop; finding: Finding };

function classificationFromPrediction(prediction: AiPrediction): Classification {
  return { crop: prediction.crop.label, finding: prediction.condition.label };
}

export function useReportForm({
  ownerId,
  online,
  edit,
  survey,
  onSaved,
  photoTriggerButton,
}: {
  ownerId: string;
  online: boolean;
  edit?: QueuedReport;
  survey?: FarmerSurvey;
  onSaved: () => void;
  photoTriggerButton: RefObject<HTMLButtonElement | null>;
}) {
  const [photo, setPhoto] = useState<Blob | undefined>(edit?.photo);
  const [classification, setClassification] = useState<Classification>(() => ({
    crop: survey?.crop ?? edit?.report.crop ?? "rice",
    finding: edit?.report.finding ?? "unknown",
  }));
  const lastManualClassification = useRef(classification);
  const manualRevision = useRef(0);
  const photoSelection = useRef(0);
  const preview = useRef<HTMLImageElement>(null);
  const [coordinates, setCoordinates] = useState<Coordinates>(
    edit ? { longitude: String(edit.report.longitude), latitude: String(edit.report.latitude) } : blankCoordinates,
  );
  const [plotId, setPlotId] = useState(edit?.report.plotId ?? "");
  const [issue, setIssue] = useState<{ field: "photo" | "date" | "location" | "form"; message: string }>();
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPrediction, setAiPrediction] = useState<AiPrediction | undefined>(edit?.aiPrediction);
  const [aiProof, setAiProof] = useState<string | undefined>(edit?.aiProof);
  const [aiIssue, setAiIssue] = useState("");
  const analysisRequest = useRef<AbortController>(null);
  const idConflict = hasReportIdConflict(edit);

  useEffect(() => {
    if (!photo || !preview.current) return;
    const url = URL.createObjectURL(photo);
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(
    () => () => {
      photoSelection.current += 1;
      analysisRequest.current?.abort();
      analysisRequest.current = null;
    },
    [],
  );

  async function choosePhoto(file?: File) {
    if (!file) return;
    const selection = ++photoSelection.current;
    const revisionAtSelection = manualRevision.current;
    setIssue(undefined);
    setProcessing(true);
    let compressed: Blob;
    let hasTransparency: boolean;
    try {
      ({ blob: compressed, hasTransparency } = await compressReportPhoto(file));
    } catch (failure) {
      if (selection !== photoSelection.current) return;
      setIssue({ field: "photo", message: failure instanceof Error ? failure.message : "Foto tidak dapat diproses." });
      setProcessing(false);
      return;
    }
    if (selection !== photoSelection.current) return;
    analysisRequest.current?.abort();
    analysisRequest.current = null;
    setAiBusy(false);
    setAiPrediction(undefined);
    setAiProof(undefined);
    setAiIssue("");
    setPhoto(compressed);
    setClassification(lastManualClassification.current);
    setProcessing(false);
    if (!online || !navigator.onLine) {
      setAiIssue("Analisis AI tersedia saat perangkat tersambung ke internet.");
      return;
    }
    if (hasTransparency) {
      setAiIssue(
        "Gambar tidak terdeteksi sebagai tanaman cabai, jagung, atau padi yang jelas. Pastikan foto fokus dan close-up ke bagian daun, buah, atau hama tanaman.",
      );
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
      const predicted = classificationFromPrediction(prediction);
      if (!isFindingForCrop(predicted.crop, predicted.finding)) {
        setAiIssue("Hasil analisis belum dapat diterapkan. Isi komoditas dan dugaan temuan secara manual.");
        return;
      }
      setAiPrediction(prediction);
      setAiProof(proof);
      if (!survey && manualRevision.current === revisionAtSelection) setClassification(predicted);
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

  function changeClassification(next: Classification) {
    manualRevision.current += 1;
    lastManualClassification.current = next;
    setClassification(next);
  }

  function changeCrop(crop: Crop) {
    const { finding } = classification;
    changeClassification({ crop, finding: isFindingForCrop(crop, finding) ? finding : "unknown" });
  }

  function changeFinding(finding: Finding) {
    changeClassification({ crop: classification.crop, finding });
  }

  function applyAiPrediction() {
    if (aiPrediction && (!survey || aiPrediction.crop.label === survey.crop)) {
      setClassification(classificationFromPrediction(aiPrediction));
    }
  }

  function keepPreviousPhoto() {
    if (photo && issue?.field === "photo") setIssue(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || processing || aiBusy || (photo && issue?.field === "photo")) return;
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
    const plot = survey?.plots.find((item) => item.id === plotId);
    if (survey && !plot) {
      setIssue({ field: "form", message: "Pilih petak pengamatan untuk survei." });
      return;
    }
    const convertToRegular = Boolean(edit?.surveyRejected);
    const replaceDraft = idConflict || convertToRegular;
    const result = reportInput.safeParse({
      id: edit && !replaceDraft ? edit.id : crypto.randomUUID(),
      observedAt: observedAt.toISOString(),
      longitude: plot?.longitude ?? Number(coordinates.longitude),
      latitude: plot?.latitude ?? Number(coordinates.latitude),
      crop: survey?.crop ?? fields.get("crop"),
      finding: fields.get("finding"),
      notes: fields.get("notes"),
      surveyId: convertToRegular ? undefined : (survey?.id ?? edit?.report.surveyId),
      plotId: convertToRegular ? undefined : (plot?.id ?? edit?.report.plotId),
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
          if (previous?.ownerId !== ownerId || !previous.error || hasReportIdConflict(previous) !== idConflict ||
              Boolean(previous.surveyRejected) !== convertToRegular)
            return false;
        }
        if (edit && !replaceDraft) {
          await database.queue.put(queued);
        } else {
          await database.queue.add(queued);
          if (edit) await database.queue.delete(edit.id);
        }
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
    plotId,
    setPlotId,
    photo,
    classification,
    changeCrop,
    changeFinding,
    idConflict,
    preview,
    coordinates,
    setCoordinates,
    issue,
    busy,
    processing,
    aiBusy,
    aiPrediction,
    aiIssue,
    applyAiPrediction,
    choosePhoto,
    keepPreviousPhoto,
    submit,
  };
}
