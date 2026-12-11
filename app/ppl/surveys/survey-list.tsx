"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cropLabels, findings, formatDate } from "@/lib/domain";
import { officerPath, officerSurveyPath } from "@/lib/routes";
import { pageQueryValue, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";
import { surveyCluster, surveyPageSchema } from "@/lib/surveys";
import { tw } from "@/lib/tw";
import { DashboardPageHeading } from "../../_components/dashboard-page-heading";
import { DashboardSkeleton, DashboardState } from "../../_components/dashboard-state";
import { DataTable, DataTableLocation } from "../../_components/data-table";
import { Pagination } from "../../_components/pagination";
import { useOfficerData } from "../use-ppl-dashboard";
import { CreateSurveyDialog } from "./survey-dialogs";
import { PrepareOfficerSurveys } from "./prepare-offline";

export function SurveyList({ ownerId }: { ownerId: string }) {
  const search = useSearchParams();
  const page = parsePageIndex(search.get("page"));
  const { data, loading, issue, retry } = useOfficerData(`ppl/surveys?page=${page}`, surveyPageSchema);
  const cluster = surveyCluster.safeParse({
    districtId: search.get("districtId"),
    crop: search.get("crop"),
    finding: search.get("finding"),
  });
  function closeDialog() {
    patchBrowserQuery({ dialog: null, districtId: null, crop: null, finding: null }, "replace");
  }

  return (
    <>
      <DashboardPageHeading
        title="Survei lapangan"
        actions={
          <Link href={officerPath} className={tw("secondary")}>
            Lihat klaster aktif
          </Link>
        }
      />
      <PrepareOfficerSurveys ownerId={ownerId} />
      {search.get("dialog") === "create" && cluster.success && (
        <CreateSurveyDialog cluster={cluster.data} onClose={closeDialog} />
      )}
      <section className={tw("panel")} aria-label="Daftar survei">
        {issue && (
          <DashboardState
            compact
            kind="error"
            title="Daftar survei belum tersedia"
            description={issue}
            action={
              <button className={tw("secondary")} onClick={retry}>
                Coba lagi
              </button>
            }
          />
        )}
        {data?.entries.length ? (
          <DataTable
            label="Survei lapangan"
            columns={["Kecamatan", "Komoditas dan temuan", "Tenggat", "Status", "Aksi"]}
            busy={loading}
          >
            {data.entries.map((survey) => (
              <tr key={survey.id}>
                <td>
                  <DataTableLocation name={survey.districtName} />
                </td>
                <td>
                  {cropLabels[survey.crop]} · {findings[survey.finding]}
                </td>
                <td>{formatDate(survey.dueAt)} WIB</td>
                <td>{survey.closedAt ? "Ditutup" : "Terbuka"}</td>
                <td>
                  <Link
                    href={officerSurveyPath(survey.id)}
                    className={tw("text-link")}
                    aria-label={`Buka survei ${findings[survey.finding]} di ${survey.districtName}`}
                  >
                    Buka survei
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : loading ? (
          <DashboardSkeleton kind="table" columns={5} label="Memuat survei…" />
        ) : (
          !issue && <DashboardState title="Belum ada survei" description="Buka klaster aktif untuk membuat survei." />
        )}
        {(page > 0 || data?.hasMore) && (
          <Pagination
            label="Halaman survei"
            page={page}
            hasNext={data?.hasMore ?? false}
            busy={loading}
            onPage={(next) => patchBrowserQuery({ page: pageQueryValue(next) })}
          />
        )}
      </section>
    </>
  );
}
