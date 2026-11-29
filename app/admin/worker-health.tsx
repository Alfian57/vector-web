import Image from "next/image";
import Link from "next/link";
import { Activity, ScrollText } from "lucide-react";
import { formatDate, type AdminOverview } from "@/lib/domain";
import { adminLogsPath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import operationsIllustration from "@/public/dashboard-admin-ops.webp";

const workerJobs = [
  ["weather", "Pembaruan cuaca", 90_000],
  ["radar", "Agregasi radar", 90_000],
  ["push", "Notifikasi push", 90_000],
  ["log-prune", "Retensi log", 26 * 60 * 60 * 1000],
] as const;

function workerStatus(status: AdminOverview["worker"][number] | undefined, asOf: number, staleAfter: number) {
  if (!status) return { label: "Belum ada sinyal", tone: "tag-pending", rank: 2 };
  if (status.lastErrorCode) return { label: "Gagal", tone: "tag-rejected", rank: 0, code: status.lastErrorCode };
  if (asOf - Date.parse(status.lastAttemptAt) > staleAfter) {
    return { label: "Sinyal kedaluwarsa", tone: "tag-pending", rank: 1 };
  }
  if (!status.lastSuccessAt) return { label: "Belum berhasil", tone: "tag-pending", rank: 2 };
  return { label: "Berjalan", tone: "tag-verified", rank: 3 };
}

export function describeWorkerJobs({ worker, asOf }: AdminOverview) {
  return workerJobs
    .map(([job, name, staleAfter]) => {
      const status = worker.find((item) => item.job === job);
      return { job, name, lastSuccessAt: status?.lastSuccessAt, ...workerStatus(status, Date.parse(asOf), staleAfter) };
    })
    .sort((first, second) => first.rank - second.rank);
}

export function SystemHealthSummary({ jobs, asOf }: { jobs: ReturnType<typeof describeWorkerJobs>; asOf: string }) {
  const healthy = jobs.filter((job) => job.tone === "tag-verified").length;
  const needsAttention = jobs.length - healthy;

  return (
    <section className="dashboard-staff-feature dashboard-admin-hero" aria-labelledby="admin-health-title">
      <header className="dashboard-staff-feature-title">
        <Activity size={21} aria-hidden="true" />
        <h2 id="admin-health-title">Kesehatan sistem</h2>
      </header>
      <div className="dashboard-staff-hero-main">
        <div className="dashboard-staff-hero-copy">
          <p>
            <strong className="dashboard-staff-metric">
              {healthy}
              <small> dari {jobs.length}</small>
            </strong>
            <span>Proses berjalan</span>
          </p>
          {needsAttention > 0 && <p className="dashboard-admin-attention">{needsAttention} proses perlu diperiksa</p>}
        </div>
        <Image
          src={operationsIllustration}
          alt=""
          className="dashboard-staff-illustration"
          sizes="(max-width: 767px) 160px, 290px"
          loading="eager"
        />
      </div>
      <p className="dashboard-admin-checked">
        Diperiksa <time dateTime={asOf}>{formatDate(asOf)} WIB</time>
      </p>
    </section>
  );
}

export function WorkerHealth({
  jobs,
  weatherFetchedAt,
}: {
  jobs: ReturnType<typeof describeWorkerJobs>;
  weatherFetchedAt: string | null;
}) {
  return (
    <section className="dashboard-panel dashboard-staff-detail dashboard-worker-health" aria-labelledby="worker-title">
      <header className="dashboard-staff-panel-heading">
        <h2 id="worker-title">Kondisi proses sistem</h2>
        <Link className={tw("secondary")} href={`${adminLogsPath}?kind=system&category=worker`}>
          <ScrollText size={16} aria-hidden="true" /> Lihat log worker
        </Link>
      </header>
      <ul className="dashboard-worker-jobs" role="list">
        {jobs.map(({ job, name, lastSuccessAt, label, tone, code }) => (
          <li key={job}>
            <div>
              <strong>{name}</strong>
              <span className={tw(`tag ${tone}`)}>{label}</span>
            </div>
            {lastSuccessAt && (
              <small>
                Terakhir berhasil <time dateTime={lastSuccessAt}>{formatDate(lastSuccessAt)} WIB</time>
              </small>
            )}
            {code && (
              <small>
                <code>{code}</code>
              </small>
            )}
          </li>
        ))}
      </ul>
      <p className="dashboard-worker-weather">
        {weatherFetchedAt ? (
          <>
            Cuaca diperbarui <time dateTime={weatherFetchedAt}>{formatDate(weatherFetchedAt)} WIB</time>
          </>
        ) : (
          "Data cuaca belum tersedia"
        )}
      </p>
    </section>
  );
}
