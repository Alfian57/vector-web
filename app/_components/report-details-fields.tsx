"use client";

import { useId } from "react";
import {
  conditionIdsByCrop,
  cropIds,
  cropLabels,
  findings,
  type Crop,
  type Finding,
  type MapPackage,
} from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import type { FarmerSurvey } from "@/lib/surveys";
import { tw } from "@/lib/tw";
import { FieldLabel } from "./field-label";
import { LocationFields, type Coordinates } from "./location-fields";

export function ReportDetailsFields({
  observedAt,
  onObservedAtChange,
  crop,
  onCropChange,
  finding,
  onFindingChange,
  notes,
  onNotesChange,
  coordinates,
  onCoordinatesChange,
  tiles,
  offlineMap,
  survey,
  dateIssue,
  locationIssue,
  issueId,
}: {
  observedAt: string;
  onObservedAtChange: (value: string) => void;
  crop: Crop;
  onCropChange: (crop: Crop) => void;
  finding: Finding;
  onFindingChange: (finding: Finding) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  coordinates: Coordinates;
  onCoordinatesChange: (value: Coordinates) => void;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  survey?: FarmerSurvey;
  dateIssue?: { message: string };
  locationIssue?: string;
  issueId: string;
}) {
  const dateHint = useId();

  return (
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
              value={observedAt}
              onChange={(event) => onObservedAtChange(event.currentTarget.value)}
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
            onChange={(event) => onCropChange(event.currentTarget.value as Crop)}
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
        <select
          name="finding"
          value={finding}
          onChange={(event) => onFindingChange(event.currentTarget.value as Finding)}
        >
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
          value={notes}
          onChange={(event) => onNotesChange(event.currentTarget.value)}
          placeholder="Contoh: bercak terlihat di tiga rumpun."
        />
      </label>
      {!survey && (
        <LocationFields
          value={coordinates}
          onChange={onCoordinatesChange}
          tiles={tiles}
          offlineMap={offlineMap}
          error={locationIssue}
        />
      )}
    </>
  );
}
