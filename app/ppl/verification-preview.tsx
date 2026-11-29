"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight, ClipboardList } from "lucide-react";
import { reportPageResponseSchema } from "@/lib/api-contracts";
import { cropLabels, findings, formatDate } from "@/lib/domain";
import { officerReportPath, officerReportsPath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import fieldIllustration from "@/public/dashboard-ppl-field.webp";
import { DashboardSkeleton, DashboardState } from "../_components/dashboard-state";
import { useOfficerData } from "./use-ppl-dashboard";

const number = new Intl.NumberFormat("id-ID");

export function OfficerVerificationPanel() {
  const { data, issue, loading, retry } = useOfficerData(
    "reports?scope=ppl&status=pending&page=0",
    reportPageResponseSchema,
  );
  const reports = data?.reports.slice(0, 3);
  const count = data
    ? number.format(data.totalReports ?? data.reports.length) +
      (data.totalReports === undefined && data.hasMore ? "+" : "")
    : undefined;

  return (
    <section className="dashboard-staff-feature dashboard-officer-queue" aria-labelledby="officer-verification-title">
      <header className="dashboard-staff-feature-title">
        <ClipboardList size={21} aria-hidden="true" />
        <h2 id="officer-verification-title">Antrean verifikasi</h2>
      </header>
      <div className="dashboard-staff-hero-main">
        <div className="dashboard-staff-hero-copy">
          {count !== undefined ? (
            <p>
              <strong className="dashboard-staff-metric" data-long={count.length > 4 || undefined}>
                {count}
              </strong>{" "}
              <span>Laporan menunggu verifikasi</span>
            </p>
          ) : loading ? (
            <DashboardSkeleton kind="inline" label="Memuat jumlah laporan…" />
          ) : null}
          <Link className={tw("primary")} href={officerReportsPath}>
            Buka antrean laporan
          </Link>
        </div>
        <Image
          className="dashboard-staff-illustration"
          src={fieldIllustration}
          alt=""
          sizes="(max-width: 767px) 160px, 290px"
          loading="eager"
        />
      </div>
      {issue && (
        <DashboardState
          compact
          kind="error"
          title={data ? "Antrean belum dapat diperbarui" : "Antrean belum dapat dimuat"}
          action={
            <button type="button" className="dashboard-inline-link" onClick={retry}>
              Coba lagi
            </button>
          }
        />
      )}
      {reports?.length ? (
        <ul
          className="dashboard-officer-preview"
          aria-label="Laporan terbaru yang menunggu verifikasi"
          aria-busy={loading || undefined}
          role="list"
        >
          {reports.map((report) => (
            <li key={report.id}>
              <Link href={officerReportPath(report.id)}>
                <span className="dashboard-officer-preview-copy">
                  <strong>{report.districtName}</strong>
                  <span>
                    {cropLabels[report.crop]} · {findings[report.finding]}
                  </span>
                </span>
                <time dateTime={report.observedAt}>{formatDate(report.observedAt)} WIB</time>
                <ChevronRight size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : loading && !data ? (
        <DashboardSkeleton kind="list" rows={3} label="Memuat laporan terbaru…" />
      ) : data && !issue ? (
        <p className="dashboard-officer-empty">Laporan baru akan muncul di sini.</p>
      ) : null}
    </section>
  );
}
