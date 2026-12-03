"use client";

import { Camera, Save } from "lucide-react";
import { useId, useRef } from "react";
import {
  conditionIdsByCrop,
  cropIds,
  cropLabels,
  findings,
  type Crop,
  type Finding,
  type MapPackage,
} from "@/lib/domain";
import type { OfflineMap, QueuedReport } from "@/lib/pwa/storage";
import type { FarmerSurvey } from "@/lib/surveys";
import { FieldLabel } from "./field-label";
import { ImageDropzone } from "./image-dropzone";
import { LocationFields } from "./location-fields";
import { ReportAnalysis } from "./report-analysis";
import { useReportForm } from "./use-report-form";
import { tw } from "@/lib/tw";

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
  onSaved,
}: {
  ownerId: string;
  online: boolean;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  edit?: QueuedReport;
  survey?: FarmerSurvey;
  onSaved: () => void;
}) {
  const photoHint = useId();
  const dateHint = useId();
  const issueId = useId();
  const photoTriggerButton = useRef<HTMLButtonElement>(null);
  const {
    photo,
    classification: { crop, finding },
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
    plotId,
    setPlotId,
  } = useReportForm({ ownerId, online, edit, survey, onSaved, photoTriggerButton });

  const photoIssue = issue?.field === "photo" ? issue : undefined;
  const dateIssue = issue?.field === "date" ? issue : undefined;
  const canApplyAi = aiPrediction && (!survey || survey.crop === aiPrediction.crop.label) &&
    (crop !== aiPrediction.crop.label || finding !== aiPrediction.condition.label);

  return (
    <form className={tw("field-form")} onSubmit={submit}>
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
            {survey.plots.map((plot) => <option key={plot.id} value={plot.id}>{plot.name}</option>)}
          </select>
        </label>
      )}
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
          <>
            <p id={issueId} className={tw("error-text")} role="alert">
              {photoIssue.message}
            </p>
            {photo && (
              <button type="button" className={tw("secondary")} onClick={keepPreviousPhoto}>
                Gunakan foto sebelumnya
              </button>
            )}
          </>
        )}
        {processing && <p role="status">Memproses foto…</p>}
        {photo && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- This preview comes from a local object URL. */}
            <img className={tw("photo-preview")} ref={preview} alt="Pratinjau foto daun" />
            <ReportAnalysis
              prediction={aiPrediction}
              pending={aiBusy}
              issue={aiIssue}
              onApply={canApplyAi ? applyAiPrediction : undefined}
              disabled={busy || processing}
            />
          </>
        )}
      </fieldset>
      <div className={tw("form-two")}>
        <div>
          <label>
            <FieldLabel required>Waktu pengamatan</FieldLabel>
            <input
              type="datetime-local"
              name="observedAt"
              required
              aria-describedby={dateIssue ? `${dateHint} ${issueId}` : dateHint}
              aria-invalid={dateIssue ? true : undefined}
              defaultValue={localDate(edit?.report.observedAt)}
            />
          </label>
          <p className={tw("field-hint")} id={dateHint}>
            Pilih tanggal dan jam saat temuan diamati.
          </p>
          {dateIssue && (
            <p id={issueId} className={tw("error-text")} role="alert">
              {dateIssue.message}
            </p>
          )}
        </div>
        <label>
          <FieldLabel required>Komoditas</FieldLabel>
          <select
            name="crop"
            value={crop}
            disabled={Boolean(survey)}
            onChange={(event) => changeCrop(event.currentTarget.value as Crop)}
          >
            {cropIds.map((value) => (
              <option key={value} value={value}>
                {cropLabels[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <FieldLabel>Dugaan temuan</FieldLabel>
        <select name="finding" value={finding} onChange={(event) => changeFinding(event.currentTarget.value as Finding)}>
          <option value="unknown">Pilih dugaan temuan bila diketahui</option>
          {conditionIdsByCrop[crop].map((value) => (
            <option key={value} value={value}>
              {survey && value === "healthy" ? "Tidak terlihat gejala" : findings[value]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <FieldLabel>Catatan gejala</FieldLabel>
        <textarea
          name="notes"
          rows={3}
          maxLength={600}
          defaultValue={edit?.report.notes}
          placeholder="Contoh: bercak terlihat di tiga rumpun."
        />
      </label>
      {!survey && (
        <LocationFields
          value={coordinates}
          onChange={setCoordinates}
          tiles={tiles}
          offlineMap={offlineMap}
          error={issue?.field === "location" ? issue.message : undefined}
        />
      )}
      {issue?.field === "form" && (
        <p className={tw("error-text")} role="alert">
          {issue.message}
        </p>
      )}
      <button className={tw("primary")} disabled={busy || processing || aiBusy || Boolean(photo && photoIssue)}>
        <Save size={17} /> {busy ? "Menyimpan…" : edit?.surveyRejected ? "Simpan sebagai laporan biasa"
          : idConflict ? "Simpan sebagai laporan baru" : "Simpan laporan"}
      </button>
    </form>
  );
}
