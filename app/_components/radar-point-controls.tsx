"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useId, useState } from "react";
import { cropLabels, findings, formatDate, severities, type RadarDemoZone, type RadarPoint } from "@/lib/domain";
import { windCardinal, type RadarWind } from "@/lib/radar-wind";
import { officerReportPath } from "@/lib/routes";

function severityLabel(point: RadarPoint) {
  return point.severity ? severities[point.severity] : "Keparahan belum tercatat";
}

const meters = new Intl.NumberFormat("id-ID");
const zoneShapes = {
  circle: "Lingkaran",
  fan: "Kipas",
  oval: "Oval",
  wide: "Oval lebar",
  narrow: "Oval sempit",
} satisfies Record<RadarDemoZone["shape"], string>;

function demoZoneLabel(zone: RadarDemoZone) {
  const shape = zoneShapes[zone.shape];
  return zone.shape === "circle" ? `${shape} tanpa arah` : `${shape} ke ${windCardinal(zone.towardDegrees)}`;
}

function windLabel(wind: RadarWind) {
  switch (wind.kind) {
    case "directional":
      return `Angin menuju ${windCardinal(wind.towardDegrees)} (${meters.format(wind.towardDegrees)}°)`;
    case "calm":
      return "Angin tenang";
    case "stale":
      return "Data angin kedaluwarsa";
    case "unavailable":
      return "Data angin belum tersedia";
  }
}

export function RadarPointControls({
  points,
  pickedIds,
  demo,
  wind,
  onSelect,
  onClose,
}: {
  points: readonly RadarPoint[];
  pickedIds: readonly string[];
  demo: boolean;
  wind: RadarWind;
  onSelect: (point: RadarPoint) => void;
  onClose: () => void;
}) {
  const [allOpen, setAllOpen] = useState(false);
  const listId = useId();
  const picked = points.filter((point) => pickedIds.includes(point.id));
  const selected = picked.length === 1 ? picked[0] : undefined;
  if (!points.length) return null;
  const list = allOpen ? points : picked.length > 1 ? picked : [];

  return (
    <div className="dashboard-radar-point-controls">
      {selected && !allOpen && (
        <div className="dashboard-radar-point-panel" aria-label="Detail titik laporan">
          <button type="button" aria-label="Tutup detail titik" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
          <strong>
            {findings[selected.finding]} · {cropLabels[selected.crop]}
          </strong>
          <p>
            {selected.districtName} · {severityLabel(selected)}
          </p>
          {selected.windObservations && (
            <>
              <p>Jangkauan pantau awal {selected.radiusMeters} m</p>
              {selected.demoZone ? (
                <p>Zona contoh · {demoZoneLabel(selected.demoZone)}</p>
              ) : (
                <p aria-live="polite">
                  {windLabel(wind)}
                  {"observedAt" in wind && (
                    <>
                      {" "}
                      · <time dateTime={wind.observedAt}>{formatDate(wind.observedAt)} WIB</time>
                    </>
                  )}
                </p>
              )}
              <p>
                {selected.windObservations.farthestMeters === null
                  ? "Belum ada temuan pendukung"
                  : `Temuan terverifikasi terjauh ${meters.format(selected.windObservations.farthestMeters)} m · ${meters.format(selected.windObservations.nearbyCount)} lokasi pendukung`}
              </p>
            </>
          )}
          {!demo && <Link href={officerReportPath(selected.id)}>Buka laporan</Link>}
        </div>
      )}
      {!!list.length && (
        <ul className="dashboard-radar-point-list" id={listId} aria-label="Daftar titik laporan">
          {list.map((point, index) => (
            <li key={point.id}>
              <button
                type="button"
                aria-pressed={point.id === selected?.id}
                onClick={() => {
                  setAllOpen(false);
                  onSelect(point);
                }}
              >
                <strong>
                  {index + 1}. {findings[point.finding]} · {cropLabels[point.crop]}
                </strong>
                <span>
                  {point.districtName} · {severityLabel(point)}
                  {point.windObservations && ` · Pantau awal ${point.radiusMeters} m`}
                </span>
                {point.demoZone && <span>{demoZoneLabel(point.demoZone)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="dashboard-radar-point-toggle"
        aria-expanded={list.length > 0}
        aria-controls={list.length ? listId : undefined}
        onClick={() => {
          if (list.length) {
            setAllOpen(false);
            onClose();
          } else {
            setAllOpen(true);
          }
        }}
      >
        {demo ? "Titik demo" : "Titik laporan"} ({points.length})
      </button>
    </div>
  );
}
