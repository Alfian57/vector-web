"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { MapPackage } from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import { tw } from "@/lib/tw";
import { DashboardFormDialog } from "./dashboard-form-dialog";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Pagination } from "./pagination";
import { ReportCreateDialog } from "./report-create-dialog";
import { ReportFiltersDialog } from "./report-filters-dialog";
import { ReportForm } from "./report-form";
import { ReportQueueDialog } from "./report-queue-dialog";
import { ReportList } from "./report-list";
import { FarmerClarificationDialog } from "./farmer-clarification-dialog";
import { showToast } from "./toast";
import type { useFarmerWorkspace } from "./use-farmer-workspace";
import { pageQueryValue, patchBrowserQuery } from "@/lib/query-state";
import { dashboardReturnPath, radarCreateReportHash, radarReportQueueHash } from "@/lib/routes";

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
  const search = useSearchParams();
  const dialog = search.get("dialog");
  const reportId = search.get("reportId");
  const editOpen = dialog === "edit";
  const edit = editOpen
    ? queue.find((item) => item.id === reportId && item.ownerId === ownerId && item.error && !item.datasetChanged)
    : undefined;
  const queueTrigger = useRef<HTMLButtonElement>(null);
  const [createFormInstance, setCreateFormInstance] = useState(0);
  const createFormInstanceRef = useRef(0);

  function closeDialog(expected: "create" | "queue" | "edit" | "clarify", expectedReportId?: string | null) {
    const current = new URLSearchParams(window.location.search);
    if (current.get("dialog") !== expected) return;
    if ((expected === "edit" || expected === "clarify") && current.get("reportId") !== expectedReportId) return;
    patchBrowserQuery({ dialog: null, plot: null, reportId: null, surveyId: null, alertId: null }, "replace");
  }

  function setCreateDialogOpen(open: boolean) {
    createFormInstanceRef.current += 1;
    setCreateFormInstance(createFormInstanceRef.current);
    if (open) patchBrowserQuery({ dialog: "create", reportId: null, surveyId: null, alertId: null });
    else closeDialog("create");
  }

  function onReportSaved() {
    showToast("Laporan tersimpan di perangkat.");
    syncCurrentPage();
  }

  const hasActiveFilters = Boolean(reportFilters.status || reportFilters.crop || reportFilters.finding);

  useEffect(() => {
    function normalizeLegacyLink() {
      const { pathname, search, hash } = window.location;
      if (hash !== radarCreateReportHash && hash !== radarReportQueueHash) return;
      const destination = dashboardReturnPath(`${pathname}${search}${hash}`, "farmer");
      if (destination) window.history.replaceState(null, "", destination);
    }

    normalizeLegacyLink();
    window.addEventListener("hashchange", normalizeLegacyLink);
    return () => window.removeEventListener("hashchange", normalizeLegacyLink);
  }, []);

  return (
    <>
      <div className={tw("page-heading")}>
        <div>
          <h1>Laporan saya</h1>
          <p>Pantau laporan dari perangkat hingga verifikasi PPL.</p>
        </div>
        <div className={tw("button-row")}>
          <ReportFiltersDialog filters={reportFilters} onApply={applyReportFilters} disabled={!online} />
          <ReportQueueDialog
            open={dialog === "queue"}
            onOpenChange={(open) => {
              if (open) patchBrowserQuery({ dialog: "queue", plot: null, reportId: null, surveyId: null, alertId: null });
              else closeDialog("queue");
            }}
            onEdit={(id) => patchBrowserQuery({ dialog: "edit", plot: null, reportId: id, surveyId: null, alertId: null })}
            trigger={queueTrigger}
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
          <ReportCreateDialog
            open={dialog === "create"}
            onOpenChange={setCreateDialogOpen}
            formInstance={createFormInstance}
            ownerId={ownerId}
            online={online}
            tiles={tiles}
            offlineMap={offlineMap}
            isCurrentForm={(instance) => instance === createFormInstanceRef.current}
            onSaved={onReportSaved}
            surveyId={dialog === "create" ? search.get("surveyId") : null}
            alertId={dialog === "create" ? search.get("alertId") : null}
          />
          <DashboardFormDialog
            open={editOpen}
            onOpenChange={(open) => {
              if (!open) closeDialog("edit", reportId);
            }}
            title="Perbaiki laporan"
            description="Perbarui data laporan yang tersimpan di perangkat ini."
            finalFocus={() => (new URLSearchParams(window.location.search).get("dialog") ? false : queueTrigger.current)}
          >
            {edit ? (
              <ReportForm
                key={edit.id}
                ownerId={ownerId}
                online={online}
                tiles={tiles}
                offlineMap={offlineMap}
                edit={edit}
                onSaved={() => {
                  closeDialog("edit", edit.id);
                  onReportSaved();
                }}
              />
            ) : editOpen && queueIssue ? (
              <DashboardState kind="error" title="Antrean perangkat belum dapat dibuka" />
            ) : editOpen && queueReady ? (
              <DashboardState
                kind="error"
                title="Laporan tidak ditemukan"
                description="Laporan yang perlu diperbaiki tidak tersedia untuk akun ini di perangkat."
              />
            ) : editOpen ? (
              <DashboardSkeleton kind="report-form" label="Memuat laporan lokal…" />
            ) : null}
          </DashboardFormDialog>
        </div>
      </div>
      {dialog === "clarify" && reportId && (
        <FarmerClarificationDialog
          key={reportId}
          reportId={reportId}
          ownerId={ownerId}
          online={online}
          onClose={() => closeDialog("clarify", reportId)}
          onSaved={() => {
            closeDialog("clarify", reportId);
            void loadReports();
          }}
        />
      )}
      <section className={tw("panel")} aria-label="Laporan terkirim">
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
              <button className={tw("secondary")} onClick={() => void loadReports()}>
                Coba lagi
              </button>
            }
          />
        )}
        <div className="dashboard-report-list">
          {reports ? (
            reportsLoading && !reports.length ? (
              <DashboardSkeleton label="Memuat laporan…" kind="table" columns={7} />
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
              <ReportList ownerId={ownerId} reports={reports} busy={reportsLoading} />
            )
          ) : (
            online && !listIssue && <DashboardSkeleton label="Memuat laporan…" kind="table" columns={7} />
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
    </>
  );
}
