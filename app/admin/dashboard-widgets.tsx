import Link from "next/link";
import { ArrowUpRight, Bell, BookOpen, ClipboardList, Users } from "lucide-react";
import { activityActionLabel } from "@/lib/activity-action-label";
import { formatDate, type AdminOverview, type ObservedWeek } from "@/lib/domain";
import { adminAccountsPath, adminEducationPath, adminLogsPath } from "@/lib/routes";
import type { recentAdminActivity } from "@/lib/server/admin-overview";
import { tw } from "@/lib/tw";
import { DashboardState } from "../_components/dashboard-state";
import { WeeklyBarChart } from "../_components/weekly-bar-chart";

const number = new Intl.NumberFormat("id-ID");

export function AdminReportTrend({ weeks }: { weeks?: readonly ObservedWeek[] }) {
  return (
    <section
      className="dashboard-radar-widget dashboard-field-trend dashboard-admin-trend"
      aria-labelledby="admin-trend-title"
    >
      <header className="dashboard-widget-heading">
        <h2 id="admin-trend-title">Tren laporan masuk</h2>
        <p>4 minggu terakhir · WIB</p>
      </header>
      {weeks?.length ? (
        <WeeklyBarChart weeks={weeks} />
      ) : (
        <DashboardState compact kind="error" title="Tren laporan belum dapat dimuat" />
      )}
    </section>
  );
}

export function ReportWorkload({ reports }: { reports: AdminOverview["reports"] }) {
  const outcomes = [
    ["Menunggu verifikasi", reports.pending, "pending"],
    ["Terverifikasi", reports.verified, "verified"],
    ["Ditolak", reports.rejected, "rejected"],
  ] as const;
  const total = reports.pending + reports.verified + reports.rejected;
  const pendingStop = total ? (100 * reports.pending) / total : 0;
  const verifiedStop = total ? (100 * (reports.pending + reports.verified)) / total : 0;

  return (
    <section className="dashboard-radar-widget dashboard-admin-workload" aria-labelledby="admin-workload-title">
      <header className="dashboard-widget-heading">
        <h2 id="admin-workload-title">
          <ClipboardList size={18} aria-hidden="true" /> Beban verifikasi
        </h2>
        <p>Semua laporan</p>
      </header>
      <div className="dashboard-workload-body">
        <div
          className="dashboard-workload-ring"
          aria-hidden="true"
          style={
            total
              ? {
                  backgroundImage: `conic-gradient(var(--dashboard-straw) 0% ${pendingStop}%, #88ab8b ${pendingStop}% ${verifiedStop}%, #bf7c68 ${verifiedStop}% 100%)`,
                }
              : undefined
          }
        />
        <dl className="dashboard-admin-workload-labels">
          {outcomes.map(([label, count, status]) => (
            <div key={label}>
              <dt>
                <span className={`dashboard-admin-workload-${status}`} aria-hidden="true" />
                {label}
              </dt>
              <dd>{number.format(count)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function PushStatus({ push }: { push: AdminOverview["push"] }) {
  return (
    <section className="dashboard-radar-widget dashboard-admin-push" aria-labelledby="admin-push-title">
      <h2 id="admin-push-title">
        <Bell size={18} aria-hidden="true" /> Notifikasi push
      </h2>
      <dl>
        <div>
          <dt>Menunggu</dt>
          <dd>{number.format(push.pending)}</dd>
        </div>
        <div data-failed={push.failed > 0 || undefined}>
          <dt>Gagal</dt>
          <dd>{number.format(push.failed)}</dd>
        </div>
      </dl>
    </section>
  );
}

export function AdminManagement({ accounts, education }: Pick<AdminOverview, "accounts" | "education">) {
  return (
    <section className="dashboard-radar-widget dashboard-admin-management" aria-labelledby="admin-management-title">
      <h2 id="admin-management-title">Pengelolaan</h2>
      <ul role="list">
        <li>
          <Link href={adminAccountsPath}>
            <Users size={18} aria-hidden="true" />
            <span>
              <strong>Akun dan akses</strong>
              <small>
                {number.format(accounts.total)} akun · {number.format(accounts.banned)} nonaktif
                <br />
                {number.format(accounts.farmers)} petani, {number.format(accounts.officers)} PPL, dan{" "}
                {number.format(accounts.admins)} admin
              </small>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </li>
        <li>
          <Link href={adminEducationPath}>
            <BookOpen size={18} aria-hidden="true" />
            <span>
              <strong>Artikel edukasi</strong>
              <small>
                {number.format(education.published)} artikel terbit · {number.format(education.draft)} draf
              </small>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </section>
  );
}

export function AdminRecentActivity({ entries }: { entries?: Awaited<ReturnType<typeof recentAdminActivity>> }) {
  return (
    <section className="dashboard-panel dashboard-staff-detail" aria-labelledby="admin-activity-title">
      <header className="dashboard-staff-panel-heading">
        <h2 id="admin-activity-title">Aktivitas terbaru</h2>
        <Link className={tw("secondary")} href={adminLogsPath}>
          Lihat semua log
        </Link>
      </header>
      {entries?.length ? (
        <ul className="dashboard-worker-jobs" role="list">
          {entries.map((entry) => {
            const failed = entry.outcome === "failure";
            const label = activityActionLabel(entry.action, entry.category);
            const date = entry.createdAt.toISOString();
            return (
              <li key={entry.id}>
                <div>
                  <strong>{label}</strong>
                  <span className={tw(failed ? "tag tag-rejected" : "tag tag-verified")}>
                    {failed ? "Gagal" : "Berhasil"}
                  </span>
                </div>
                {entry.summary && entry.summary !== label && <small>{entry.summary}</small>}
                <small>
                  <time dateTime={date}>{formatDate(date)} WIB</time>
                </small>
              </li>
            );
          })}
        </ul>
      ) : entries ? (
        <DashboardState compact title="Belum ada aktivitas operasional" />
      ) : (
        <DashboardState compact kind="error" title="Aktivitas terbaru belum dapat dimuat" />
      )}
    </section>
  );
}
