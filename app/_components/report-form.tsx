"use client";

import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { MapPackage } from "@/lib/domain";
import type { OfflineMap, QueuedReport } from "@/lib/pwa/storage";
import type { FarmerSurvey } from "@/lib/surveys";
import { tw } from "@/lib/tw";
import { FieldLabel } from "./field-label";
import { ReportDetailsFields } from "./report-details-fields";
import { ReportPhotoSection, ReportPhotoSummary, ReportStepBar, type ReportStep } from "./report-photo-step";
import { useReportForm } from "./use-report-form";
import styles from "./report-form.module.css";

function localDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function ReportForm({
  ownerId,
  online,
  tiles,
  offlineMap,
  edit,
  survey,
  context,
  onSaved,
}: {
  ownerId: string;
  online: boolean;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  edit?: QueuedReport;
  survey?: FarmerSurvey;
  context?: ReactNode;
  onSaved: () => void;
}) {
  const issueId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const photoTriggerButton = useRef<HTMLButtonElement>(null);
  const scanStepButton = useRef<HTMLButtonElement>(null);
  const detailsStepButton = useRef<HTMLButtonElement>(null);
  const twoStep = !edit && !survey;
  const [step, setStep] = useState<ReportStep>("scan");
  const [observedAt, setObservedAt] = useState(() => localDate(edit?.report.observedAt));
  const [notes, setNotes] = useState(edit?.report.notes ?? "");

  const {
    photo,
    classification: { crop, finding },
    changeCrop,
    changeFinding,
    idConflict,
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
    plotId,
    setPlotId,
  } = useReportForm({ ownerId, online, edit, survey, onSaved, photoTriggerButton });

  const photoIssue = issue?.field === "photo" ? issue : undefined;
  const dateIssue = issue?.field === "date" ? issue : undefined;
  const canApplyAi = Boolean(
    aiPrediction &&
      (!survey || survey.crop === aiPrediction.crop.label) &&
      (crop !== aiPrediction.crop.label || finding !== aiPrediction.condition.label),
  );
  const canContinueToDetails = Boolean(photo) && !processing && !photoIssue;
  const activeStep: ReportStep = twoStep ? step : "details";

  function goToStep(next: ReportStep) {
    if (!twoStep || (next === "details" && !canContinueToDetails)) return;
    setStep(next);
    formRef.current?.closest(".dialog-scroll")?.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => {
      if (next === "details") detailsStepButton.current?.focus();
      else scanStepButton.current?.focus();
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (twoStep && activeStep === "scan") {
      event.preventDefault();
      if (canContinueToDetails && !busy) goToStep("details");
      return;
    }
    void submit(event);
  }

  const scanHint = !photo
    ? "Pilih atau potret foto daun untuk mulai memindai."
    : processing
      ? "Memproses foto sebelum melanjutkan…"
      : photoIssue
        ? "Perbaiki foto atau gunakan foto sebelumnya untuk melanjutkan."
        : aiBusy
          ? "Menunggu saran AI, atau langsung lanjut untuk mengisi laporan."
          : aiPrediction
            ? "Hasil pindai siap. Lanjut jika ingin membuat laporan."
            : "Foto siap. Anda dapat mengisi komoditas dan dugaan secara manual.";

  return (
    <>
      {twoStep && (
        <ReportStepBar
          activeStep={activeStep}
          canContinue={canContinueToDetails}
          disabled={busy}
          scanButtonRef={scanStepButton}
          detailsButtonRef={detailsStepButton}
          onSelectStep={goToStep}
        />
      )}
      {context}
      <form ref={formRef} className={tw("field-form")} onSubmit={handleSubmit}>
        {idConflict && (
          <p className={tw("field-hint")}>
            ID draf ini sudah dipakai oleh laporan di server. Simpan draf ini sebagai laporan baru untuk mengirimnya secara terpisah.
          </p>
        )}
        {edit?.surveyRejected && (
          <p className={tw("field-hint")}>
            {edit.error} Anda dapat menyimpan foto dan pengamatan ini sebagai laporan biasa.
          </p>
        )}
        {survey && (
          <label>
            <FieldLabel required>Petak pengamatan</FieldLabel>
            <select required value={plotId} onChange={(event) => setPlotId(event.currentTarget.value)}>
              <option value="">Pilih petak di {survey.districtName}</option>
              {survey.plots.map((plot) => (
                <option key={plot.id} value={plot.id}>
                  {plot.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {(!twoStep || activeStep === "scan") && (
          <div className={twoStep ? styles.scanStage : undefined}>
            <ReportPhotoSection
              photo={photo}
              photoIssue={photoIssue}
              issueId={issueId}
              processing={processing}
              busy={busy}
              aiBusy={aiBusy}
              aiPrediction={aiPrediction}
              aiIssue={aiIssue}
              canApplyAi={canApplyAi}
              spacious={twoStep}
              photoTriggerButton={photoTriggerButton}
              onChoosePhoto={(file) => void choosePhoto(file)}
              onKeepPreviousPhoto={keepPreviousPhoto}
              onApplyAi={applyAiPrediction}
            />
            {twoStep && (
              <div className={styles.stepFooter}>
                <p className={styles.stepHint} role="status">
                  {scanHint}
                </p>
                <button
                  type="button"
                  className={`${tw("primary")} ${styles.stepActionPrimary}`}
                  disabled={!canContinueToDetails || busy}
                  onClick={() => goToStep("details")}
                >
                  Lanjut buat laporan <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {(!twoStep || activeStep === "details") && (
          <>
            {twoStep && photo && (
              <ReportPhotoSummary
                photo={photo}
                aiBusy={aiBusy}
                aiPrediction={aiPrediction}
                aiIssue={aiIssue}
                canApplyAi={canApplyAi}
                disabled={busy || processing}
                onApplyAi={applyAiPrediction}
                onChangePhoto={() => goToStep("scan")}
              />
            )}
            <ReportDetailsFields
              observedAt={observedAt}
              onObservedAtChange={setObservedAt}
              crop={crop}
              onCropChange={changeCrop}
              finding={finding}
              onFindingChange={changeFinding}
              notes={notes}
              onNotesChange={setNotes}
              coordinates={coordinates}
              onCoordinatesChange={setCoordinates}
              tiles={tiles}
              offlineMap={offlineMap}
              survey={survey}
              dateIssue={dateIssue}
              locationIssue={issue?.field === "location" ? issue.message : undefined}
              issueId={issueId}
            />
            {issue?.field === "form" && (
              <p className={tw("error-text")} role="alert">
                {issue.message}
              </p>
            )}
            {twoStep ? (
              <div className={styles.stepFooter}>
                <button type="button" className={tw("secondary")} disabled={busy} onClick={() => goToStep("scan")}>
                  <ArrowLeft size={16} aria-hidden="true" /> Kembali ke pindai
                </button>
                <button
                  type="submit"
                  className={`${tw("primary")} ${styles.stepActionPrimary}`}
                  disabled={busy || processing || aiBusy || Boolean(photo && photoIssue)}
                >
                  <Save size={17} aria-hidden="true" /> {busy ? "Menyimpan…" : "Simpan laporan"}
                </button>
              </div>
            ) : (
              <button className={tw("primary")} disabled={busy || processing || aiBusy || Boolean(photo && photoIssue)}>
                <Save size={17} aria-hidden="true" />{" "}
                {busy
                  ? "Menyimpan…"
                  : edit?.surveyRejected
                    ? "Simpan sebagai laporan biasa"
                    : idConflict
                      ? "Simpan sebagai laporan baru"
                      : "Simpan laporan"}
              </button>
            )}
          </>
        )}
      </form>
    </>
  );
}
