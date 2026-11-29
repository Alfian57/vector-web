"use client";

import { MapPin } from "lucide-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { Coordinates } from "./location-fields";
import { usePlots } from "./use-plots";

export function ReportPlotPicker({
  online,
  coordinates,
  onSelect,
  allowPrefill,
}: {
  online: boolean;
  coordinates: Coordinates;
  onSelect: (value: Coordinates) => void;
  allowPrefill: boolean;
}) {
  const { plots, issue, retryPlots } = usePlots(online);
  const preferred = useSearchParams().get("plot");
  const applied = useRef(false);
  const applyPreferred = useEffectEvent(() => {
    if (!allowPrefill || applied.current || !plots || !preferred) return;
    applied.current = true;
    if (coordinates.longitude || coordinates.latitude) return;
    const plot = plots.find((item) => item.id === preferred);
    if (plot) onSelect({ longitude: String(plot.longitude), latitude: String(plot.latitude) });
  });
  useEffect(() => {
    applyPreferred();
  }, [plots, preferred]);
  const selected = plots?.find(
    (plot) => String(plot.longitude) === coordinates.longitude && String(plot.latitude) === coordinates.latitude,
  );

  return (
    <div className="farmer-plot-picker">
      <label>
        <span>
          <MapPin size={16} aria-hidden="true" /> Gunakan lokasi petak pantauan <small>(opsional)</small>
        </span>
        <select
          aria-label="Lokasi dari petak pantauan"
          value={selected?.id ?? ""}
          disabled={!online || !plots?.length}
          onChange={(event) => {
            const plot = plots?.find((item) => item.id === event.currentTarget.value);
            if (plot) onSelect({ longitude: String(plot.longitude), latitude: String(plot.latitude) });
          }}
        >
          <option value="">
            {!online
              ? "Pilih lokasi secara manual saat offline"
              : !plots && !issue
                ? "Memuat petak pantauan…"
                : plots?.length
                  ? "Tentukan lokasi sendiri atau pilih petak"
                  : "Belum ada petak pantauan"}
          </option>
          {plots?.map((plot) => (
            <option key={plot.id} value={plot.id}>
              {plot.name} · {plot.districtName}
            </option>
          ))}
        </select>
      </label>
      <p>
        {selected
          ? `Lokasi awal mengikuti ${selected.name}. Anda tetap bisa menggeser titik pada peta.`
          : "Pilih petak untuk mengisi titik awal, atau tentukan lokasi pengamatan langsung pada peta."}
      </p>
      {online && issue && (
        <p role="status">
          Pilihan petak belum tersedia. Lokasi tetap bisa diisi manual.{" "}
          <button type="button" onClick={retryPlots}>
            Coba lagi
          </button>
        </p>
      )}
    </div>
  );
}
