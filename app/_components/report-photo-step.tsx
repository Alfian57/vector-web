"use client";

import { Camera, Check } from "lucide-react";
import { useEffect, useId, useRef, type RefObject } from "react";
import { cropLabels, findings, type AiPrediction } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { FieldLabel } from "./field-label";
import { ImageDropzone } from "./image-dropzone";
import { ReportAnalysis } from "./report-analysis";
import styles from "./report-form.module.css";

export type ReportStep = "scan" | "details";

export function ReportStepBar({
  activeStep,
  canContinue,
  disabled,
  scanButtonRef,
  detailsButtonRef,
  onSelectStep,
}: {
  activeStep: ReportStep;
  canContinue: boolean;
  disabled: boolean;
  scanButtonRef: RefObject<HTMLButtonElement | null>;
  detailsButtonRef: RefObject<HTMLButtonElement | null>;
  onSelectStep: (step: ReportStep) => void;
}) {
  return (
    <ol className={styles.stepper} aria-label="Tahapan buat laporan">
      <li className={styles.stepItem}>
        <button
          ref={scanButtonRef}
          type="button"
          className={styles.stepButton}
          data-state={activeStep === "scan" ? "active" : "done"}
          aria-current={activeStep === "scan" ? "step" : undefined}
          disabled={disabled}
          onClick={() => onSelectStep("scan")}
        >
          <span className={styles.stepBadge} aria-hidden="true">
            {activeStep === "details" ? <Check size={14} strokeWidth={2.6} /> : "1"}
          </span>
          <span>Pindai tanaman</span>
        </button>
      </li>
      <li className={styles.stepConnector} data-done={activeStep === "details"} aria-hidden="true" />
      <li className={styles.stepItem}>
        <button
          ref={detailsButtonRef}
          type="button"
          className={styles.stepButton}
          data-state={activeStep === "details" ? "active" : "pending"}
          aria-current={activeStep === "details" ? "step" : undefined}
          disabled={!canContinue || disabled}
          onClick={() => onSelectStep("details")}
        >
          <span className={styles.stepBadge} aria-hidden="true">
            2
          </span>
          <span>Buat laporan</span>
        </button>
      </li>
    </ol>
  );
}

export function PhotoPreview({
  photo,
  className,
  alt,
}: {
  photo: Blob;
  className: string;
  alt: string;
}) {
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = imageRef.current;
    if (!element) return;
    const url = URL.createObjectURL(photo);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // eslint-disable-next-line @next/next/no-img-element -- This preview comes from a local object URL.
  return <img ref={imageRef} className={className} alt={alt} />;
}

export function ReportPhotoSection({
  photo,
  photoIssue,
  issueId,
  processing,
  busy,
  aiBusy,
  aiPrediction,
  aiIssue,
  canApplyAi,
  spacious = false,
  photoTriggerButton,
  onChoosePhoto,
  onKeepPreviousPhoto,
  onApplyAi,
}: {
  photo?: Blob;
  photoIssue?: { message: string };
  issueId: string;
  processing: boolean;
  busy: boolean;
  aiBusy: boolean;
  aiPrediction?: AiPrediction;
  aiIssue: string;
  canApplyAi: boolean;
  spacious?: boolean;
  photoTriggerButton: RefObject<HTMLButtonElement | null>;
  onChoosePhoto: (file?: File) => void;
  onKeepPreviousPhoto: () => void;
  onApplyAi: () => void;
}) {
  const photoHint = useId();
  const dropzoneClass = spacious
    ? `dashboard-image-dropzone--report ${photo ? styles.dropzoneCompact : styles.dropzoneSpacious}`
    : "dashboard-image-dropzone--report";

  return (
    <fieldset>
      <legend>
        <FieldLabel required>Foto daun</FieldLabel>
        <span className={tw("sr-only")}> (wajib)</span>
      </legend>
      <p className={tw("field-hint")} id={photoHint}>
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
        onFile={onChoosePhoto}
        triggerButtonRef={photoTriggerButton}
        className={dropzoneClass}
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
              onChoosePhoto(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </ImageDropzone>
      {photoIssue && (
        <>
          <p id={issueId} className={tw("error-text")} role="alert">
            {photoIssue.message}
          </p>
          {photo && (
            <button type="button" className={tw("secondary")} onClick={onKeepPreviousPhoto}>
              Gunakan foto sebelumnya
            </button>
          )}
        </>
      )}
      {processing && <p role="status">Memproses foto…</p>}
      {photo && (
        <>
          {spacious ? (
            <div className={styles.previewFrame}>
              <PhotoPreview photo={photo} className={styles.previewImage} alt="Pratinjau foto daun" />
            </div>
          ) : (
            <PhotoPreview photo={photo} className={tw("photo-preview")} alt="Pratinjau foto daun" />
          )}
          <ReportAnalysis
            prediction={aiPrediction}
            pending={aiBusy}
            issue={aiIssue}
            onApply={canApplyAi ? onApplyAi : undefined}
            disabled={busy || processing}
          />
        </>
      )}
    </fieldset>
  );
}

export function ReportPhotoSummary({
  photo,
  aiBusy,
  aiPrediction,
  aiIssue,
  canApplyAi,
  disabled,
  onApplyAi,
  onChangePhoto,
}: {
  photo: Blob;
  aiBusy: boolean;
  aiPrediction?: AiPrediction;
  aiIssue: string;
  canApplyAi: boolean;
  disabled: boolean;
  onApplyAi: () => void;
  onChangePhoto: () => void;
}) {
  const heading = aiBusy
    ? "Menganalisis foto dengan AI…"
    : aiPrediction
      ? `${cropLabels[aiPrediction.crop.label]} · ${findings[aiPrediction.condition.label]}`
      : "Foto daun siap";
  const detail = aiBusy
    ? "Saran AI akan muncul di sini saat analisis selesai."
    : aiPrediction
      ? `Saran AI · Keyakinan temuan ${Math.round(aiPrediction.condition.confidence * 100)}%`
      : aiIssue || "Foto siap dilampirkan ke laporan.";

  return (
    <div className={styles.scanSummary}>
      <PhotoPreview photo={photo} className={styles.summaryThumb} alt="Pratinjau foto daun" />
      <div className={styles.summaryText} role="status">
        <strong>{heading}</strong>
        <p>{detail}</p>
      </div>
      <div className={styles.summaryActions}>
        {canApplyAi && (
          <button type="button" className={tw("secondary")} disabled={disabled} onClick={onApplyAi}>
            Gunakan saran AI
          </button>
        )}
        <button type="button" className={tw("secondary")} disabled={disabled} onClick={onChangePhoto}>
          Ganti foto
        </button>
      </div>
    </div>
  );
}
