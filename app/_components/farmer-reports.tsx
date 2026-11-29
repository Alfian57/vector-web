"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ClipboardList, Inbox } from "lucide-react";
import type { MapPackage } from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import { tw } from "@/lib/tw";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Pagination } from "./pagination";
import { ReportCreateDialog } from "./report-create-dialog";
import { ReportFiltersDialog } from "./report-filters-dialog";
import { ReportQueueDialog } from "./report-queue-dialog";
import { ReportList } from "./report-list";
import { showToast } from "./toast";
import type { useFarmerWorkspace } from "./use-farmer-workspace";
import { pageQueryValue, patchBrowserQuery } from "@/lib/query-state";
import { ReportJourney } from "./report-journey";
import { PendingReportList } from "./pending-report-list";

export function FarmerReports({
  ownerId,
  tiles,
  offlineMap,
  online,
  queue,
  queueReady,
  queueIssue,
  sent,
  syncing,
  syncCurrentPage,
  discard,
  discarding,
  discardIssue,
  discardReport,
  cancelDiscard,
  confirmDiscard,
  reports,
  reportFilters,
  applyReportFilters,
  reportsLoading,
  page,
  more,
  totalPages,
  loadReports,
  listIssue,
}: ReturnType<typeof useFarmerWorkspace> & {
  ownerId: string;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [createFormInstance, setCreateFormInstance] = useState(0);
  const createFormInstanceRef = useRef(0);

  function setCreateDialogOpen(open: boolean) {
    setCreateOpen(open);
    if (!open) patchBrowserQuery({ plot: null }, "replace");
    if (open) {
      setCreateFormInstance((instance) => instance + 1);
      createFormInstanceRef.current += 1;
    }
  }

  const openDialogFromHash = useEffectEvent(() => {
    if (window.location.hash === "#buat-laporan") {
      setCreateDialogOpen(true);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    }
  });
  const hasActiveFilters = Boolean(reportFilters.status || reportFilters.crop || reportFilters.finding);

  useEffect(() => {
    let mounted = true;
    function onHashChange() {
      openDialogFromHash();
    }

    queueMicrotask(() => {
      if (mounted) openDialogFromHash();
    });
    window.addEventListener("hashchange", onHashChange);
    return () => {
      mounted = false;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  return (
    <div className="farmer-reports-workspace">
      <div className={tw("page-heading farmer-reports-heading")}>
        <div className="farmer-reports-title">
          <span className="farmer-reports-title-icon">
            <ClipboardList size={27} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h1>Laporan saya</h1>
            <p>Pantau laporan dari perangkat hingga verifikasi PPL.</p>
          </div>
        </div>
        <div className={tw("button-row farmer-reports-controls")}>
          <ReportFiltersDialog filters={reportFilters} onApply={applyReportFilters} disabled={!online} />
          <ReportCreateDialog
            open={createOpen}
            onOpenChange={setCreateDialogOpen}
            formInstance={createFormInstance}
            ownerId={ownerId}
            online={online}
            tiles={tiles}
            offlineMap={offlineMap}
            isCurrentForm={(instance) => instance === createFormInstanceRef.current}
            onSaved={() => {
              showToast(
                online
                  ? "Laporan tersimpan. Pengiriman ke server akan dicoba."
                  : "Laporan tersimpan di perangkat. Kirim saat kembali terhubung.",
              );
              syncCurrentPage();
            }}
          />
        </div>
      </div>
      <ReportJourney />
      <PendingReportList queue={queue} reports={reports} online={online} syncing={syncing} onSync={syncCurrentPage} />
      <section className={tw("panel farmer-received-reports")} aria-label="Laporan terkirim">
        <div className="farmer-received-heading">
          <div className="farmer-received-title">
            <span className="farmer-received-icon">
              <Inbox size={24} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <h2>Laporan diterima server</h2>
              <p>Lihat status pemeriksaan dan catatan PPL melalui detail laporan.</p>
            </div>
          </div>
          <ReportQueueDialog
            online={online}
            queue={queue}
            queueReady={queueReady}
            queueIssue={queueIssue}
            sent={sent}
            syncing={syncing}
            syncCurrentPage={syncCurrentPage}
            discard={discard}
            discarding={discarding}
            discardIssue={discardIssue}
            discardReport={discardReport}
            cancelDiscard={cancelDiscard}
            confirmDiscard={confirmDiscard}
          />
        </div>
        {!online && (
          <DashboardState
            compact
            kind="offline"
            title={
              reports
                ? "Status terakhir saat terhubung. Buka kembali saat daring untuk pembaruan."
                : "Riwayat laporan terkirim tersedia saat perangkat terhubung."
            }
          />
        )}
        {online && listIssue && (
          <DashboardState
            compact
            kind="error"
            title="Status laporan terbaru belum tersedia"
            description="Periksa koneksi Anda."
            action={
              <button className={tw("secondary")} onClick={() => void loadReports(page)}>
                Coba lagi
              </button>
            }
          />
        )}
        <div className="dashboard-report-list">
          {reports ? (
            reportsLoading && !reports.length ? (
              <DashboardSkeleton label="Memuat laporan…" kind="list" rows={3} />
            ) : reports.length === 0 && hasActiveFilters ? (
              <DashboardState
                kind="filtered"
                title="Tidak ada laporan yang cocok"
                action={
                  <button
                    type="button"
                    className={tw("secondary")}
                    disabled={!online}
                    onClick={() => applyReportFilters({ status: "", crop: "", finding: "" })}
                  >
                    Hapus filter
                  </button>
                }
              />
            ) : (
              <ReportList reports={reports} busy={reportsLoading} showJourney />
            )
          ) : (
            online && !listIssue && <DashboardSkeleton label="Memuat laporan…" kind="list" rows={3} />
          )}
        </div>
        <Pagination
          label="Halaman laporan terkirim"
          page={page}
          totalPages={totalPages}
          hasNext={more}
          busy={!online || reportsLoading}
          onPage={(nextPage) => patchBrowserQuery({ page: pageQueryValue(nextPage) })}
        />
      </section>
    </div>
  );
}
