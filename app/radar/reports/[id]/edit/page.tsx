import { Suspense } from "react";
import { DashboardWorkspaceLoading } from "../../../../_components/dashboard-workspace-loading";
import { RadarContent } from "../../../radar-content";

async function EditReportRoute({ params }: PageProps<"/radar/reports/[id]/edit">) {
  const { id } = await params;
  return <RadarContent screen={{ section: "edit", id }} />;
}

export default function RadarReportEditPage(props: PageProps<"/radar/reports/[id]/edit">) {
  return (
    <Suspense
      fallback={
        <DashboardWorkspaceLoading label="Memuat laporan lokal…" workspace="radar" kind="report-form" />
      }
    >
      <EditReportRoute {...props} />
    </Suspense>
  );
}
