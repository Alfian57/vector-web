"use client";

import { LocateFixed } from "lucide-react";
import { useEffect, type Ref } from "react";
import { formatDate, type Report } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { RadarLegend } from "../_components/radar-legend";
import { Map } from "../_components/map";
import { useRadar } from "../_components/use-radar";
import { useOfficerRevision } from "./officer-shell";

export function useOfficerRadar() {
  const revision = useOfficerRevision();
  const data = useRadar();
  const { refresh } = data;

  useEffect(() => {
    if (revision) void refresh();
  }, [revision, refresh]);

  return data;
}

export function OfficerMap({ selected }: { selected: Report }) {
  return <OfficerMapPanel data={useOfficerRadar()} selected={selected} />;
}

export function OfficerMapPanel({
  data,
  selected,
  mapRegion,
  focusedDistrict,
  onResetFocus,
}: {
  data: Pick<ReturnType<typeof useRadar>, "radar" | "radarIssue" | "refresh" | "tiles" | "offlineMap">;
  selected?: Report;
  mapRegion?: Ref<HTMLElement>;
  focusedDistrict?: string;
  onResetFocus?: () => void;
}) {
  const { radar, radarIssue, refresh, tiles, offlineMap } = data;
  const workspace = selected === undefined;

  return (
    <section
      className={tw(
        `panel dashboard-map-panel ${workspace ? "dashboard-field-map dashboard-officer-map dashboard-page-anchor" : ""}`,
      )}
      aria-labelledby="officer-map-title"
      id={workspace ? "officer-map" : undefined}
      ref={mapRegion}
      tabIndex={workspace ? -1 : undefined}
    >
      <header className="dashboard-map-heading">
        <div>
          <h2 id="officer-map-title">{workspace ? "Peta Karawang" : "Peta radar"}</h2>
          <p>{selected ? `Lokasi laporan di ${selected.districtName}` : "Temuan terverifikasi per kecamatan"}</p>
          {workspace && (radar || radarIssue) && (
            <p role="status">
              {radar ? (
                <>
                  {radarIssue ? "Cuplikan tersimpan" : "Diperbarui"}{" "}
                  <time dateTime={radar.updatedAt}>{formatDate(radar.updatedAt)} WIB</time>
                </>
              ) : (
                "Data temuan belum tersedia"
              )}
            </p>
          )}
        </div>
        {(focusedDistrict || (workspace && radarIssue)) && (
          <div className="dashboard-officer-map-status">
            {workspace && radarIssue && (
              <button className="dashboard-inline-link" type="button" onClick={() => void refresh()}>
                Coba lagi
              </button>
            )}
            {focusedDistrict && (
              <button
                className="dashboard-map-reset"
                type="button"
                aria-label="Tampilkan seluruh Karawang"
                title="Tampilkan seluruh Karawang"
                onClick={onResetFocus}
              >
                <LocateFixed size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </header>
      <Map
        summaries={radar?.summaries}
        tileUrl={tiles?.url}
        mapTilerKey={tiles?.mapTilerKey}
        offlineMap={offlineMap}
        selected={selected}
        focusedDistrict={focusedDistrict}
        fitDistricts={workspace}
      />
      <RadarLegend />
    </section>
  );
}
