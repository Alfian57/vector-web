"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Bug, CalendarDays, MapPin, Network } from "lucide-react";
import { dashboardPageSize } from "@/lib/pagination";
import { cropLabels, findings, type Crop, type DistrictSummary, type Finding, type RadarSnapshot } from "@/lib/domain";
import { DataTable } from "./data-table";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Pagination } from "./pagination";
import { normalizeBrowserPage, pageQueryValue, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";

const number = new Intl.NumberFormat("id-ID");
const compactNumber = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

export function RadarOverview({
  snapshot,
  loading,
  issue,
  onRetry,
}: {
  snapshot?: RadarSnapshot;
  loading: boolean;
  issue: boolean;
  onRetry: () => void;
}) {
  const districts = new Set(snapshot?.summaries.map((row) => row.id));
  const clusters = new Set(snapshot?.summaries.filter((row) => row.clustered).map((row) => row.id));
  const total = snapshot?.summaries.reduce((count, row) => count + row.count, 0) ?? 0;

  return (
    <section className="dashboard-radar-overview" aria-labelledby="radar-overview-title">
      <div className="dashboard-radar-overview-top">
        <h2 id="radar-overview-title">Ringkasan pemantauan</h2>
        <p className="dashboard-radar-place">
          <MapPin size={16} aria-hidden="true" /> Kabupaten Karawang, Jawa Barat
        </p>
      </div>
      {snapshot ? (
        <>
          <div className="dashboard-radar-verified">
            <strong title={number.format(total)} data-compact={total >= 1000 || undefined}>
              <span aria-hidden="true">{total >= 1000 ? compactNumber.format(total) : number.format(total)}</span>
              <span className="sr-only">{number.format(total)}</span>
            </strong>
            <span>Temuan terverifikasi</span>
            <small><CalendarDays size={14} aria-hidden="true" /> 7 hari terakhir</small>
          </div>
          <dl className="dashboard-radar-overview-stats">
            <div>
              <dt><MapPin size={19} aria-hidden="true" /> Kecamatan terpantau</dt>
              <dd>{number.format(districts.size)}</dd>
            </div>
            <div data-attention={clusters.size > 0 || undefined}>
              <dt><Network size={19} aria-hidden="true" /> Kecamatan berklaster</dt>
              <dd>{number.format(clusters.size)}</dd>
            </div>
          </dl>
        </>
      ) : loading ? (
        <DashboardSkeleton label="Memuat ringkasan wilayah…" kind="metric" />
      ) : (
        <DashboardState
          compact
          kind={issue ? "error" : "empty"}
          title={issue ? "Ringkasan belum dapat dimuat" : "Ringkasan belum tersedia"}
          action={
            issue && (
              <button className="dashboard-inline-link" type="button" onClick={onRetry}>
                Coba lagi
              </button>
            )
          }
        />
      )}
      <div className="radar-summary-art" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- Existing public illustration is cached by the service worker. */}
        <img className="dashboard-radar-illustration" src="/landing-features/map.webp" width={864} height={388} alt="" />
        <span className="radar-summary-bug"><Bug size={22} /></span>
      </div>
    </section>
  );
}

export function RadarClusters({
  visible,
  available,
  loading,
  crop,
  finding,
  focusedDistrict,
  onFocusDistrict,
}: {
  visible: readonly DistrictSummary[];
  available: boolean;
  loading: boolean;
  crop: Crop | "";
  finding: Finding | "";
  focusedDistrict?: string;
  onFocusDistrict: (id: string) => void;
}) {
  const search = useSearchParams();
  const rawPage = search.get("clustersPage");
  const page = parsePageIndex(rawPage);
  const districtClusters = new Map<
    string,
    { id: string; name: string; crop: Crop; count: number; findings: Finding[] }
  >();
  for (const row of visible) {
    if (!row.clustered) continue;
    const key = `${row.id}:${row.crop}`;
    const existing = districtClusters.get(key);
    if (existing) {
      existing.count += row.count;
      existing.findings.push(row.finding);
    } else {
      districtClusters.set(key, {
        id: row.id,
        name: row.name,
        crop: row.crop,
        count: row.count,
        findings: [row.finding],
      });
    }
  }
  const clusters = [...districtClusters.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, "id") || a.crop.localeCompare(b.crop),
  );
  const districtCount = new Set(clusters.map((cluster) => cluster.id)).size;
  const totalPages = Math.ceil(clusters.length / dashboardPageSize);
  const currentPage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;

  useEffect(() => {
    normalizeBrowserPage("clustersPage", rawPage, available ? currentPage : page);
  }, [available, currentPage, page, rawPage]);

  return (
    <section className="dashboard-panel dashboard-radar-clusters" aria-labelledby="radar-clusters-title">
      <header className="dashboard-radar-detail-heading">
        <h2 id="radar-clusters-title">Klaster aktif</h2>
        {available && (
          <p>
            {number.format(clusters.length)} kombinasi komoditas-kecamatan · {number.format(districtCount)} kecamatan
            {crop || finding ? " untuk filter ini" : ""}
          </p>
        )}
      </header>
      {!available && loading ? (
        <DashboardSkeleton label="Memuat klaster aktif…" kind="table" columns={4} rows={2} />
      ) : clusters.length ? (
        <>
          <DataTable
            label="Kecamatan dengan klaster aktif"
            columns={["Kecamatan", "Komoditas", "Temuan", { label: "Laporan", numeric: true }]}
          >
            {clusters.slice(currentPage * dashboardPageSize, (currentPage + 1) * dashboardPageSize).map((cluster) => (
              <tr key={`${cluster.id}-${cluster.crop}`}>
                <th scope="row">
                  <button
                    type="button"
                    className="dashboard-district-focus"
                    aria-controls="radar-map"
                    aria-pressed={focusedDistrict === cluster.id}
                    onClick={() => onFocusDistrict(cluster.id)}
                  >
                    {cluster.name}
                  </button>
                </th>
                <td>{cropLabels[cluster.crop]}</td>
                <td>{cluster.findings.map((value) => findings[value]).join(", ")}</td>
                <td className="dashboard-table-number">{number.format(cluster.count)} laporan</td>
              </tr>
            ))}
          </DataTable>
          <Pagination
            label="Halaman klaster aktif"
            page={currentPage}
            hasNext={currentPage < totalPages - 1}
            totalPages={totalPages}
            onPage={(nextPage) => patchBrowserQuery({ clustersPage: pageQueryValue(nextPage) })}
          />
        </>
      ) : (
        <DashboardState
          compact
          kind={available && (crop || finding) ? "filtered" : "empty"}
          title={
            !available
              ? "Data klaster belum tersedia"
              : crop || finding
                ? "Tidak ada klaster untuk filter ini"
                : "Belum ada klaster aktif"
          }
          description={
            available && !crop && !finding
              ? "Klaster terverifikasi dalam 7 hari terakhir akan muncul di sini."
              : undefined
          }
        />
      )}
    </section>
  );
}
