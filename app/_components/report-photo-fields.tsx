"use client";

import { Camera } from "lucide-react";
import { useId, type RefObject } from "react";
import { cropLabels, findings, type AiPrediction } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { FieldLabel } from "./field-label";
import { ImageDropzone } from "./image-dropzone";
import type { useReportForm } from "./use-report-form";

type PhotoForm = Pick<
  ReturnType<typeof useReportForm>,
  "photo" | "preview" | "issue" | "busy" | "processing" | "aiBusy" | "aiPrediction" | "aiIssue" | "choosePhoto"
>;

export function ReportPhotoFields({
  form,
  photoTriggerButton,
  onUsePrediction,
}: {
  form: PhotoForm;
  photoTriggerButton: RefObject<HTMLButtonElement | null>;
  onUsePrediction: (prediction: AiPrediction) => void;
}) {
  const { photo, preview, issue, busy, processing, aiBusy, aiPrediction, aiIssue, choosePhoto } = form;
  const photoHint = useId();
  const issueId = useId();
  const photoIssue = issue?.field === "photo" ? issue : undefined;
  return (
    <fieldset>
      <legend>
        <FieldLabel required>Foto daun</FieldLabel>
        <span className={tw("sr-only")}> (wajib)</span>
      </legend>
      <p className={tw("field-hint report-field-hint")} id={photoHint}>
        Seret foto daun ke area ini, pilih dari galeri, atau gunakan kamera.
      </p>
      <ImageDropzone
        inputId={`report-photo-${photoHint}`}
        inputLabel="Pilih foto daun"
        accept="image/jpeg,image/png,image/webp,image/heic"
        description="JPEG, PNG, WebP, atau HEIC · maksimal 20 MB"
        describedBy={photoIssue ? `${photoHint} ${issueId}` : photoHint}
        invalid={Boolean(photoIssue)}
        disabled={busy || processing || aiBusy}
        onFile={(file) => void choosePhoto(file)}
        triggerButtonRef={photoTriggerButton}
        className="dashboard-image-dropzone--report"
      >
        <label className={tw("secondary file-button dashboard-image-dropzone-camera")}>
          <Camera size={16} aria-hidden="true" /> Ambil foto
          <input
            type="file"
            aria-describedby={photoIssue ? `${photoHint} ${issueId}` : photoHint}
            aria-invalid={photoIssue ? true : undefined}
            accept="image/jpeg,image/png,image/webp,image/heic"
            capture="environment"
            disabled={busy || processing || aiBusy}
            onChange={(event) => {
              void choosePhoto(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </ImageDropzone>
      {photoIssue && (
        <p id={issueId} className={tw("error-text")} role="alert">
          {photoIssue.message}
        </p>
      )}
      {processing && <p role="status">Memproses foto…</p>}
      {aiBusy && <p role="status">Menganalisis foto dengan AI…</p>}
      {photo && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- This preview comes from a local object URL. */}
          <img className={tw("photo-preview report-edit-preview")} ref={preview} alt="Pratinjau foto daun" />
          {aiPrediction ? (
            <div className={tw("panel-note")}>
              <p>
                Saran AI:{" "}
                <strong>
                  {cropLabels[aiPrediction.crop.label]} · {findings[aiPrediction.condition.label]}
                </strong>
              </p>
              <p className={tw("inline-note")}>
                Keyakinan tanaman {Math.round(aiPrediction.crop.confidence * 100)}% · kondisi{" "}
                {Math.round(aiPrediction.condition.confidence * 100)}%
              </p>
              <p className={tw("inline-note")}>Saran model belum diverifikasi; PPL menetapkan temuan akhir.</p>
              {aiPrediction.condition.confidence < 0.75 && (
                <ul>
                  {aiPrediction.topConditions.map((candidate) => (
                    <li key={candidate.label}>
                      {findings[candidate.label]} · {Math.round(candidate.confidence * 100)}%
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className={tw("secondary")}
                onClick={() => {
                  onUsePrediction(aiPrediction);
                }}
              >
                Gunakan saran AI
              </button>
            </div>
          ) : aiIssue ? (
            <p className={tw("inline-note")} role="status">
              {aiIssue}
            </p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
