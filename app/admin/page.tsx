import { DashboardPageHeading } from "@/app/_components/dashboard-page-heading";
import { adminOverview, adminReportTrend, recentAdminActivity } from "@/lib/server/admin-overview";
import { adminPath } from "@/lib/routes";
import {
  AdminManagement,
  AdminRecentActivity,
  AdminReportTrend,
  PushStatus,
  ReportWorkload,
} from "./dashboard-widgets";
import { recordAdminPage } from "./protected-page";
import { AdminPageBoundary } from "./page-boundary";
import { describeWorkerJobs, SystemHealthSummary, WorkerHealth } from "./worker-health";

export default function AdminHome() {
  return (
    <AdminPageBoundary label="Memuat ringkasan operasional…" kind="overview">
      <AdminHomeContent />
    </AdminPageBoundary>
  );
}

async function AdminHomeContent() {
  await recordAdminPage(adminPath);
  const [data, [trend, activity]] = await Promise.all([
    adminOverview(),
    Promise.allSettled([adminReportTrend(), recentAdminActivity()]),
  ]);
  const jobs = describeWorkerJobs(data);

  return (
    <>
      <DashboardPageHeading title="Ringkasan operasional" />
      <div className="dashboard-staff-grid dashboard-staff-grid--admin">
        <SystemHealthSummary jobs={jobs} asOf={data.asOf} />
        <AdminReportTrend weeks={trend.status === "fulfilled" ? trend.value : undefined} />
      </div>
      <div className="dashboard-staff-widgets">
        <ReportWorkload reports={data.reports} />
        <PushStatus push={data.push} />
        <AdminManagement accounts={data.accounts} education={data.education} />
      </div>
      <div className="dashboard-staff-grid dashboard-staff-grid--details">
        <WorkerHealth jobs={jobs} weatherFetchedAt={data.weatherFetchedAt} />
        <AdminRecentActivity entries={activity.status === "fulfilled" ? activity.value : undefined} />
      </div>
    </>
  );
}
