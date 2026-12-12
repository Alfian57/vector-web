"use client";

import { Map as MapIcon, Satellite } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import type { DistrictSummary, Position, RadarPoint, Weather } from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import { tw } from "@/lib/tw";
import { useRadarMapFeatures } from "./use-radar-map-features";
import { useRadarMapInstance } from "./use-radar-map-instance";
import { useRadarMapProvider, type MapChoice } from "./use-radar-map-provider";
import "maplibre-gl/dist/maplibre-gl.css";
import { DashboardSkeleton } from "./dashboard-state";
import { RadarPointControls } from "./radar-point-controls";
import { noRadarPoints, radarPointExtent } from "./radar-points";
import { useRadarMapWind } from "./use-radar-map-wind";

export function RadarMap({
  summaries,
  points = noRadarPoints,
  demoPoints = false,
  weather = null,
  tileUrl,
  offlineMap,
  online,
  mapTilerKey,
  selected,
  plotLocations,
  focusedDistrict,
  fitDistricts,
  onPick,
  fullscreenFrame,
}: {
  summaries?: readonly DistrictSummary[];
  points?: readonly RadarPoint[];
  demoPoints?: boolean;
  weather?: Weather | null;
  tileUrl?: string;
  offlineMap?: OfflineMap;
  online: boolean;
  mapTilerKey?: string;
  selected?: Position;
  plotLocations?: readonly Position[];
  focusedDistrict?: string;
  fitDistricts?: boolean;
  onPick?: (point: Position) => void;
  fullscreenFrame?: RefObject<HTMLDivElement | null>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<MapChoice>({ mode: "map" });
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const wind = useRadarMapWind(weather);
  const runtime = useRadarMapInstance({
    container,
    summaries,
    tileUrl,
    offlineMap,
    onPick,
    fullscreenFrame,
    onPointsPicked: setPickedIds,
  });
  const { providerState } = useRadarMapProvider({
    mapRef: runtime.map,
    localStyleRef: runtime.localStyle,
    usingProviderRef: runtime.usingProvider,
    popupRef: runtime.popup,
    choice,
    mapTilerKey,
    online,
    tileUrl,
    offlineMap,
  });
  useRadarMapFeatures({
    map: runtime.map,
    currentDistrictsRef: runtime.currentDistricts,
    popupRef: runtime.popup,
    summaries,
    points,
    towardDegrees: wind.kind === "directional" ? wind.towardDegrees : undefined,
    selected,
    plotLocations,
    focusedDistrict,
    fitDistricts,
    ready: runtime.ready,
    tileUrl,
    offlineMap,
  });

  const showSatelliteChoice = online && providerState !== "failed" && choice.mode === "satellite";
  return (
    <>
      <div
        ref={container}
        className={onPick ? `map-canvas dashboard-map-canvas ${tw("map-picker")}` : "map-canvas dashboard-map-canvas"}
        aria-label="Peta kecamatan Karawang"
      />
      {mapTilerKey && !runtime.mapIssue && (
        <div className="dashboard-map-modes" role="group" aria-label="Jenis peta">
          <button type="button" aria-pressed={!showSatelliteChoice} onClick={() => setChoice({ mode: "map" })}>
            <MapIcon size={15} aria-hidden="true" /> Peta
          </button>
          <button
            type="button"
            aria-pressed={showSatelliteChoice}
            disabled={!online}
            onClick={() => setChoice({ mode: "satellite" })}
          >
            <Satellite size={15} aria-hidden="true" /> Satelit
          </button>
        </div>
      )}
      {providerState === "ready" && (
        <a
          className="dashboard-map-provider"
          href="https://www.maptiler.com/"
          target="_blank"
          rel="noreferrer"
          aria-label="MapTiler"
        />
      )}
      {(runtime.ready || runtime.mapIssue) && (
        <RadarPointControls
          points={points}
          pickedIds={pickedIds}
          demo={demoPoints}
          wind={wind}
          onClose={() => setPickedIds([])}
          onSelect={(point) => {
            setPickedIds([point.id]);
            runtime.popup.current?.popup.remove();
            const ring = radarPointExtent(point);
            const latitudes = ring.map(([, lat]) => lat);
            const longitudes = ring.map(([lng]) => lng);
            runtime.map.current?.fitBounds(
              [Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)],
              { padding: 40, maxZoom: 15, animate: false },
            );
          }}
        />
      )}
      {runtime.mapIssue ? (
        <p className="dashboard-map-note" role="status">
          Peta memerlukan WebGL. Gunakan daftar temuan atau isi koordinat secara manual.
        </p>
      ) : providerState === "failed" ? (
        <p className="dashboard-map-note" role="status">
          {choice.mode === "satellite" ? "Citra satelit belum tersedia." : "Peta online belum tersedia."} Peta Karawang
          ditampilkan.
        </p>
      ) : providerState === "loading" && runtime.ready ? (
        <DashboardSkeleton
          kind="map"
          label={choice.mode === "satellite" ? "Memuat citra satelit…" : "Memuat peta online…"}
        />
      ) : !runtime.ready ? (
        <DashboardSkeleton kind="map" label="Memuat peta Karawang…" />
      ) : (
        runtime.tileIssue &&
        providerState !== "ready" && (
          <p className="dashboard-map-note" role="status">
            Peta dasar belum dapat dimuat.
          </p>
        )
      )}
    </>
  );
}
