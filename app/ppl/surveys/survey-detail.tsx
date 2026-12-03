"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cropLabels, findings, formatDate, statuses } from "@/lib/domain";
import { officerReportPath, officerSurveysPath } from "@/lib/routes";
import { pageQueryValue, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";
import { officerSurveySchema } from "@/lib/surveys";
import { tw } from "@/lib/tw";
import { DashboardPageHeading } from "../../_components/dashboard-page-heading";
import { DashboardSkeleton, DashboardState } from "../../_components/dashboard-state";
import { DataTable } from "../../_components/data-table";
import { Pagination } from "../../_components/pagination";
import { useOfficerData } from "../use-ppl-dashboard";
import { CloseSurveyDialog } from "./survey-dialogs";

export function SurveyDetail({ id }: { id: string }) {
  const search = useSearchParams();
  const page = parsePageIndex(search.get("page"));
  const { data, loading, issue, retry } = useOfficerData(`ppl/surveys/${id}?page=${page}`, officerSurveySchema);
  const back = (
    <Link href={officerSurveysPath} className={tw("text-link")}>
      Kembali ke survei
    </Link>
  );
  function closeDialog() {
    patchBrowserQuery({ dialog: null }, "replace");
  }

  return (
    <>
      <DashboardPageHeading
        back={back}
        title={data ? findings[data.finding] : "Survei lapangan"}
        description={
          data ? `${cropLabels[data.crop]} · ${data.districtName} · Tenggat ${formatDate(data.dueAt)} WIB` : undefined
        }
        actions={
          data &&
          !data.closedAt && (
            <button type="button" className={tw("secondary")} onClick={() => patchBrowserQuery({ dialog: "close" })}>
              Tutup survei
            </button>
          )
        }
      />
      {issue && (
        <DashboardState
          compact
          kind="error"
          title="Rincian survei belum tersedia"
          description={issue}
          action={
            <button className={tw("secondary")} onClick={retry}>
              Coba lagi
            </button>
          }
        />
      )}
      {data ? (
        <>
          <section className={tw("panel")} aria-label="Kemajuan survei">
            <div className={tw("panel-heading")}>
              <div>
                <h2>{data.closedAt ? "Ringkasan penutupan" : "Kemajuan pemeriksaan"}</h2>
                <p>
                  {data.progress.verified} dari {data.targetPlots} petak dengan hasil terverifikasi
                </p>
              </div>
              <span className={tw("tag")}>{data.closedAt ? "Ditutup" : "Terbuka"}</span>
            </div>
            <p>
              {data.progress.targetFinding} dengan temuan sasaran · {data.progress.healthy} tanpa gejala ·{" "}
              {data.progress.otherFinding} dengan temuan lain
            </p>
            <p>
              {data.progress.pendingReports} laporan menunggu pemeriksaan{data.closedAt ? " saat survei ditutup" : ""}
            </p>
            {data.closeNote && <p>{data.closeNote}</p>}
          </section>
          <section className={tw("panel")} aria-label="Laporan survei">
            {data.observations.length ? (
              <DataTable
                label="Laporan survei"
                columns={["Petak", "Waktu pengamatan", "Temuan", "Status", "Aksi"]}
                busy={loading}
              >
                {data.observations.map((row) => (
                  <tr key={row.reportId}>
                    <td>{row.plotName}</td>
                    <td>{formatDate(row.observedAt)} WIB</td>
                    <td>{row.finding === "healthy" ? "Tidak terlihat gejala" : findings[row.finding]}</td>
                    <td>{statuses[row.status]}</td>
                    <td>
                      <Link href={officerReportPath(row.reportId)} className={tw("text-link")}>
                        {row.status === "pending" ? "Tinjau laporan" : "Lihat laporan"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <DashboardState compact title="Belum ada laporan terkirim untuk survei ini" />
            )}
            {(page > 0 || data.hasMore) && (
              <Pagination
                label="Halaman laporan survei"
                page={page}
                hasNext={data.hasMore}
                busy={loading}
                onPage={(next) => patchBrowserQuery({ page: pageQueryValue(next) })}
              />
            )}
          </section>
          {!data.closedAt && search.get("dialog") === "close" && (
            <CloseSurveyDialog
              id={id}
              pendingReports={data.progress.pendingReports}
              onClose={closeDialog}
              onSaved={() => {
                closeDialog();
                retry();
              }}
            />
          )}
        </>
      ) : (
        loading && <DashboardSkeleton kind="table" columns={5} label="Memuat pemeriksaan petak…" />
      )}
    </>
  );
}
