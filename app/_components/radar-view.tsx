"use client";

import { ArrowRight, Clock3, LocateFixed, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  cropIds,
  cropLabels,
  cropSchema,
  conditionIdsByCrop,
  findings,
  findLabel,
  formatDate,
  isModelCondition,
  normalizeFinding,
  type Crop,
  type Finding,
} from "@/lib/domain";
import { dashboardPageSize } from "@/lib/pagination";
import { tw } from "@/lib/tw";
import { DataTable } from "./data-table";
import { Pagination } from "./pagination";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Map } from "./map";
import { RadarLegend } from "./radar-legend";
import { RadarClusters, RadarOverview } from "./radar-overview";
import { FieldReadiness } from "./field-readiness";
import { ObservationTrend } from "./observation-trend";
import { WeatherPanel } from "./weather-panel";
import type { useRadar } from "./use-radar";
import { normalizeBrowserPage, pageQueryValue, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";
import { radarCreateReportPath, radarReportsPath } from "@/lib/routes";
import { RadarDistrictDetails } from "./radar-district-details";

type RadarData = ReturnType<typeof useRadar>;
const noFindings: NonNullable<RadarData["radar"]>["summaries"] = [];
const number = new Intl.NumberFormat("id-ID");

export function RadarView({
  data,
  readiness,
}: {
  data: RadarData;
  readiness: {
    online: boolean;
    queueReady: boolean;
    queueIssue: boolean;
    queued: number;
    needsReview: number;
  };
}) {
  const search = useSearchParams();
  const requestedCrop = search.get("crop") ?? "";
  const parsedCrop = cropSchema.safeParse(requestedCrop);
  const crop: Crop | "" = parsedCrop.success ? parsedCrop.data : "";
  const requestedFinding = search.get("finding") ?? "";
  const parsedFinding = findLabel.safeParse(requestedFinding);
  const normalizedFinding = parsedFinding.success ? normalizeFinding(parsedFinding.data) : "";
  const finding: Finding | "" =
    normalizedFinding && crop && !(conditionIdsByCrop[crop] as readonly string[]).includes(normalizedFinding)
      ? ""
      : normalizedFinding;
  const [focusedDistrict, setFocusedDistrict] = useState<string>();
  const rawFindingsPage = search.get("findingsPage");
  const findingsPage = parsePageIndex(rawFindingsPage);
  const mapRegion = useRef<HTMLElement>(null);
  const summaries = data.radar?.summaries ?? noFindings;
  const visible = summaries.filter((row) => (!crop || row.crop === crop) && (!finding || row.finding === finding));
  const findingsTotalPages = Math.ceil(visible.length / dashboardPageSize);
  const currentFindingsPage = Math.min(findingsPage, Math.max(0, findingsTotalPages - 1));
  const activeDistrict = visible.some((row) => row.clustered && row.id === focusedDistrict)
    ? focusedDistrict
    : undefined;
  const time = data.radar
    ? `${data.radarIssue ? "Cuplikan tersimpan" : "Diperbarui"} ${formatDate(data.radar.updatedAt)} WIB`
    : undefined;

  function changeFilter(nextCrop: Crop | "", value: Finding | "") {
    setFocusedDistrict(undefined);
    patchBrowserQuery({ crop: nextCrop || null, finding: value || null, clustersPage: null, findingsPage: null });
  }

  useEffect(() => {
    if (requestedCrop !== crop || (search.has("crop") && !crop)) {
      patchBrowserQuery({ crop: crop || null }, "replace");
    }
  }, [crop, requestedCrop, search]);

  useEffect(() => {
    if (requestedFinding !== finding || (search.has("finding") && !finding)) {
      patchBrowserQuery({ finding: finding || null }, "replace");
    }
  }, [finding, requestedFinding, search]);

  useEffect(() => {
    normalizeBrowserPage("findingsPage", rawFindingsPage, data.radar ? currentFindingsPage : findingsPage);
  }, [currentFindingsPage, data.radar, findingsPage, rawFindingsPage]);

  function focusDistrict(id: string) {
    setFocusedDistrict(activeDistrict === id ? undefined : id);
    const region = mapRegion.current;
    if (region && region.getBoundingClientRect().top < 66) {
      region.focus({ preventScroll: true });
      region.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div className="radar-workspace">
      <div className="farmer-radar-heading">
        <div><span>Pemantauan tanaman · Karawang</span><h1 className="dashboard-radar-title">Radar wilayah</h1><p>Lihat kondisi wilayah, catat temuan, dan ikuti hasil pemeriksaan laporan Anda.</p></div>
        <a className={tw("primary")} href={radarCreateReportPath()}><Plus size={17} aria-hidden="true" /> Buat laporan</a>
      </div>
      {readiness.queueReady && readiness.queued > 0 && (
        <section className="farmer-attention" aria-label="Status laporan perangkat">
          <TriangleAlert size={23} aria-hidden="true" />
          <div><strong>{readiness.queued} laporan belum terkirim.</strong><p>{readiness.needsReview > 0 ? `${readiness.needsReview} perlu diperbaiki sebelum dikirim.` : "Laporan masih tersimpan di perangkat dan menunggu pengiriman."}</p></div>
          <a href={radarReportsPath}>Lihat laporan <ArrowRight size={17} aria-hidden="true" /></a>
        </section>
      )}
      <div className="dashboard-radar-main-grid">
        <RadarOverview snapshot={data.radar} loading={data.loading} issue={data.radarIssue} onRetry={data.refresh} />
        <section
          ref={mapRegion}
          id="radar-map"
          className={tw("panel dashboard-map-panel dashboard-field-map dashboard-radar-map dashboard-page-anchor")}
          aria-labelledby="radar-map-title"
          tabIndex={-1}
        >
          <div className="dashboard-radar-map-header">
            <div className="dashboard-radar-map-title">
              <h2 id="radar-map-title">Peta Karawang</h2>
              {time && <p role="status"><Clock3 size={14} aria-hidden="true" /> {time}</p>}
            </div>
            <div className="dashboard-radar-filter">
              <label><span>Komoditas</span><select
                aria-label="Filter komoditas radar"
                value={crop}
                onChange={(event) => {
                  const choice = cropSchema.safeParse(event.currentTarget.value);
                  changeFilter(choice.success ? choice.data : "", finding);
                }}
              >
                <option value="">Semua komoditas</option>
                {cropIds.map((value) => (
                  <option key={value} value={value}>
                    {cropLabels[value]}
                  </option>
                ))}
              </select></label>
              <label><span>Temuan</span><select
                aria-label="Filter temuan radar"
                value={finding}
                onChange={(event) => {
                  const choice = findLabel.safeParse(event.currentTarget.value);
                  changeFilter(crop, choice.success ? choice.data : "");
                }}
              >
                <option value="">Semua temuan</option>
                {Object.entries(findings)
                  .filter(
                    ([key]) =>
                      key !== "healthy" &&
                      isModelCondition(key as Finding) &&
                      (crop ? (conditionIdsByCrop[crop] as readonly string[]).includes(key) : summaries.some((row) => row.finding === key) || finding === key),
                  )
                  .map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                {!crop && <option disabled>Pilih komoditas untuk jenis temuan lain</option>}
              </select></label>
            </div>
            {activeDistrict && (
              <button
                type="button"
                className="dashboard-map-reset"
                aria-label="Tampilkan seluruh Karawang"
                title="Tampilkan seluruh Karawang"
                onClick={() => {
                  setFocusedDistrict(undefined);
                  mapRegion.current?.focus({ preventScroll: true });
                }}
              >
                <LocateFixed size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          <Map
            summaries={data.radar ? visible : undefined}
            tileUrl={data.tiles?.url}
            mapTilerKey={data.tiles?.mapTilerKey}
            offlineMap={data.offlineMap}
            fitDistricts
            limitOverviewZoom
            focusedDistrict={activeDistrict}
          />
          <div className="dashboard-radar-map-key">
            <RadarLegend />
          </div>
        </section>
      </div>
      <div className="dashboard-radar-support-grid">
        <WeatherPanel
          variant="workspace"
          weather={data.weather}
          issue={data.weatherIssue}
          loading={data.weatherLoading}
          onRetry={data.refresh}
        />
        <ObservationTrend weeks={data.radar?.trend} loading={data.loading} cached={data.radarIssue} showIcon />
        <FieldReadiness data={data} {...readiness} />
      </div>
      <RadarDistrictDetails>
      <div className="dashboard-radar-detail-grid">
        <RadarClusters
          visible={visible}
          available={Boolean(data.radar)}
          loading={data.loading}
          crop={crop}
          finding={finding}
          focusedDistrict={activeDistrict}
          onFocusDistrict={focusDistrict}
        />
        <section
          className={tw("panel dashboard-radar-findings dashboard-page-anchor")}
          id="radar-findings"
          aria-labelledby="district-findings"
        >
          <div className="dashboard-radar-detail-heading">
            <h2 id="district-findings">Temuan per kecamatan</h2>
          </div>
          {visible.length ? (
            <>
              <DataTable
                label="Temuan per kecamatan"
                columns={["Kecamatan", "Komoditas", "Temuan", "Status", { label: "Jumlah laporan", numeric: true }]}
              >
                {visible
                  .slice(currentFindingsPage * dashboardPageSize, (currentFindingsPage + 1) * dashboardPageSize)
                  .map((row) => (
                    <tr key={`${row.id}-${row.crop}-${row.finding}`}>
                      <th scope="row">{row.name}</th>
                      <td>{cropLabels[row.crop]}</td>
                      <td>{findings[row.finding]}</td>
                      <td>
                        <span className={tw(`tag ${row.clustered ? "tag-alert" : "tag-pending"}`)}>
                          {row.clustered ? "Klaster aktif" : "Sporadis"}
                        </span>
                      </td>
                      <td className="dashboard-table-number">{number.format(row.count)} laporan</td>
                    </tr>
                  ))}
              </DataTable>
              <Pagination
                label="Halaman temuan per kecamatan"
                page={currentFindingsPage}
                hasNext={currentFindingsPage < findingsTotalPages - 1}
                totalPages={findingsTotalPages}
                onPage={(nextPage) => patchBrowserQuery({ findingsPage: pageQueryValue(nextPage) })}
              />
            </>
          ) : data.loading && !data.radar ? (
            <DashboardSkeleton label="Memuat laporan…" kind="table" columns={5} />
          ) : data.radarIssue && !data.radar ? (
            <DashboardState
              kind="error"
              title="Radar belum dapat diperbarui"
              description="Periksa koneksi untuk memuat temuan terbaru."
              action={
                <button className={tw("secondary")} onClick={() => void data.refresh()}>
                  Coba lagi
                </button>
              }
            />
          ) : finding ? (
            <DashboardState
              kind="filtered"
              title="Tidak ada temuan untuk filter ini"
              action={
                <button className={tw("secondary")} onClick={() => changeFilter("", "")}>
                  Hapus filter
                </button>
              }
            />
          ) : (
            <DashboardState
              title="Belum ada temuan terverifikasi"
              description="Temuan akan muncul setelah diverifikasi oleh PPL."
            />
          )}
        </section>
      </div>
      </RadarDistrictDetails>
    </div>
  );
}
