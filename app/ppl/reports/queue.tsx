"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { reportPageResponseSchema } from "@/lib/api-contracts";
import { officerReportCorrectPath, officerReportPath, officerReportsPath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import { DashboardPageHeading } from "../../_components/dashboard-page-heading";
import { DashboardSkeleton, DashboardState } from "../../_components/dashboard-state";
import { Pagination } from "../../_components/pagination";
import { ReportList } from "../../_components/report-list";
import { ReportFiltersDialog } from "../../_components/report-filters-dialog";
import { useOfficerData } from "../use-ppl-dashboard";
import { reportQueueFilters, reportQueueQuery, withReportQuery } from "./filters";
import { normalizeBrowserPage, pageQueryValue, patchBrowserQuery } from "@/lib/query-state";
import { OfficerReviewDialog } from "./review-dialog";
import { showToast } from "@/app/_components/toast";

export function OfficerQueue() {
  const router = useRouter();
  const search = useSearchParams();
  const filters = reportQueueFilters(search);
  const rawStatus = search.get("status");
  const rawCrop = search.get("crop");
  const rawFinding = search.get("finding");
  const rawPage = search.get("page");
  const notice = search.get("notice");
  const lastAnnouncedNotice = useRef<string | null>(null);
  const { status, crop, finding, page } = filters;
  const query = reportQueueQuery(filters);
  const detailQuery = new URLSearchParams(search.toString());
  for (const key of ["status", "crop", "finding", "page", "notice"]) detailQuery.delete(key);
  query.forEach((value, key) => detailQuery.set(key, value));
  const apiQuery = new URLSearchParams({ scope: "ppl", status, crop, finding, page: String(page) });
  const { data, issue, retry, loading } = useOfficerData(`reports?${apiQuery}`, reportPageResponseSchema);
  const currentPage =
    data?.totalPages === undefined ? page : data.totalPages > 0 ? Math.min(page, data.totalPages - 1) : 0;

  useEffect(() => {
    const normalizedStatus = status === "pending" ? null : status;
    const normalizedCrop = crop || null;
    const normalizedFinding = finding || null;
    const normalizedPage = pageQueryValue(page);
    if (
      rawStatus !== normalizedStatus ||
      rawCrop !== normalizedCrop ||
      rawFinding !== normalizedFinding ||
      rawPage !== normalizedPage
    ) {
      patchBrowserQuery(
        { status: normalizedStatus, crop: normalizedCrop, finding: normalizedFinding, page: normalizedPage },
        "replace",
      );
    }
  }, [crop, finding, page, rawCrop, rawFinding, rawPage, rawStatus, status]);

  useEffect(() => {
    if (data) normalizeBrowserPage("page", rawPage, currentPage);
  }, [currentPage, data, rawPage]);

  useEffect(() => {
    if (notice !== "review-saved") {
      lastAnnouncedNotice.current = null;
      return;
    }
    if (lastAnnouncedNotice.current === notice) return;
    lastAnnouncedNotice.current = notice;
    showToast("Keputusan verifikasi tersimpan.");
    patchBrowserQuery({ notice: null }, "replace");
  }, [notice]);

  function change(next: Partial<typeof filters>) {
    const patch: Record<string, string | null> = {};
    if (next.status !== undefined) patch.status = next.status === "pending" ? null : next.status;
    if (next.crop !== undefined) patch.crop = next.crop || null;
    if (next.finding !== undefined) patch.finding = next.finding || null;
    if (next.page !== undefined) patch.page = pageQueryValue(next.page);
    patchBrowserQuery(patch);
  }

  function reviewed() {
    const next = new URLSearchParams(search.toString());
    next.delete("notice");
    showToast("Keputusan verifikasi tersimpan.");
    router.replace(withReportQuery(officerReportsPath, next));
    retry();
  }

  return (
    <>
      <DashboardPageHeading
        title="Antrean laporan"
        description="Pilih laporan untuk memeriksa foto dan lokasi."
        actions={
          <ReportFiltersDialog
            filters={{ status, crop, finding }}
            onApply={(next) => change({ status: next.status, crop: next.crop, finding: next.finding, page: 0 })}
          />
        }
      />
      <section className={tw("panel dashboard-staff-table-panel")} aria-label="Antrean verifikasi">
        {issue && (
          <DashboardState
            compact
            kind="error"
            title="Antrean belum dapat diperbarui"
            description={issue}
            action={
              <button className={tw("secondary")} onClick={retry}>
                Coba lagi
              </button>
            }
          />
        )}
        {data?.reports.length ? (
          <ReportList
            reports={data.reports}
            busy={loading}
            reviewDialog={(report) => (
              <OfficerReviewDialog
                key={report.id}
                report={report}
                correctionHref={withReportQuery(officerReportCorrectPath(report.id), detailQuery)}
                detailHref={withReportQuery(officerReportPath(report.id), detailQuery)}
                onReviewed={reviewed}
              />
            )}
          />
        ) : loading ? (
          <DashboardSkeleton kind="table" columns={8} label="Memuat laporan…" />
        ) : !issue && (finding || status !== "pending") ? (
          <DashboardState
            kind="filtered"
            title="Tidak ada laporan untuk filter ini"
            action={
              <button
                className={tw("secondary")}
                onClick={() => change({ status: "pending", crop: "", finding: "", page: 0 })}
              >
                Hapus filter
              </button>
            }
          />
        ) : (
          !issue && (
            <DashboardState
              title="Antrean verifikasi kosong"
              description="Laporan yang perlu ditinjau akan muncul di sini."
            />
          )
        )}
        <Pagination
          label="Halaman antrean laporan"
          page={currentPage}
          hasNext={data?.hasMore ?? false}
          totalPages={data?.totalPages}
          busy={loading}
          onPage={(next) => change({ page: next })}
        />
      </section>
    </>
  );
}
