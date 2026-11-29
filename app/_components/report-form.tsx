"use client";

import { ClipboardList, Save } from "lucide-react";
import { useId, useRef, useState } from "react";
import {
  conditionIdsByCrop,
  cropIds,
  cropLabels,
  findings,
  isFindingForCrop,
  type Crop,
  type Finding,
  type MapPackage,
} from "@/lib/domain";
import type { OfflineMap, QueuedReport } from "@/lib/pwa/storage";
import { FieldLabel } from "./field-label";
import { ReportPhotoFields } from "./report-photo-fields";
import { LocationFields } from "./location-fields";
import { useReportForm } from "./use-report-form";
import { tw } from "@/lib/tw";
import { ReportPlotPicker } from "./report-plot-picker";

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
  variant = "page",
  onSaved,
}: {
  ownerId: string;
  online: boolean;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  edit?: QueuedReport;
  variant?: "page" | "dialog" | "edit";
  onSaved: () => void;
}) {
  const [crop, setCrop] = useState<Crop>(edit?.report.crop ?? "rice");
  const [finding, setFinding] = useState<Finding>(edit?.report.finding ?? "unknown");
  const dateHint = useId();
  const issueId = useId();
  const photoTriggerButton = useRef<HTMLButtonElement>(null);
  const form = useReportForm({ ownerId, online, edit, onSaved, photoTriggerButton });
  const { coordinates, setCoordinates, issue, busy, processing, submit } = form;

  const dateIssue = issue?.field === "date" ? issue : undefined;

  const photoFields = (
    <ReportPhotoFields
      form={form}
      photoTriggerButton={photoTriggerButton}
      onUsePrediction={(prediction) => {
        setCrop(prediction.crop.label);
        setFinding(prediction.condition.label);
      }}
    />
  );
  const detailFields = (
    <>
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
          <p className={tw("field-hint report-field-hint")} id={dateHint}>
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
            onChange={(event) => {
              const next = event.currentTarget.value as Crop;
              setCrop(next);
              if (!isFindingForCrop(next, finding)) setFinding("unknown");
            }}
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
        <select name="finding" value={finding} onChange={(event) => setFinding(event.currentTarget.value as Finding)}>
          <option value="unknown">Pilih dugaan temuan bila diketahui</option>
          {conditionIdsByCrop[crop].map((value) => (
            <option key={value} value={value}>
              {findings[value]}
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
      <ReportPlotPicker online={online} coordinates={coordinates} onSelect={setCoordinates} allowPrefill={!edit} />
    </>
  );

  return (
    <form
      className={tw(
        variant === "edit" ? "field-form report-edit-form" : variant === "dialog" ? "field-form" : "panel field-form",
      )}
      onSubmit={submit}
    >
      {variant === "page" && <h1>{edit ? "Perbaiki laporan" : "Catat temuan tanaman"}</h1>}
      {variant === "edit" ? (
        <div className="report-edit-top-grid">
          <section className="report-edit-photo">{photoFields}</section>
          <section className="report-edit-observation">
            <h2>
              <ClipboardList size={19} aria-hidden="true" />
              Detail pengamatan
            </h2>
            {detailFields}
          </section>
        </div>
      ) : (
        <>
          {photoFields}
          {detailFields}
        </>
      )}

      <LocationFields
        value={coordinates}
        onChange={setCoordinates}
        tiles={tiles}
        offlineMap={offlineMap}
        error={issue?.field === "location" ? issue.message : undefined}
      />
      {issue?.field === "form" && (
        <p className={tw("error-text")} role="alert">
          {issue.message}
        </p>
      )}
      <button className={tw("primary")} disabled={busy || processing}>
        <Save size={17} /> {busy ? "Menyimpan…" : "Simpan laporan"}
      </button>
    </form>
  );
}
