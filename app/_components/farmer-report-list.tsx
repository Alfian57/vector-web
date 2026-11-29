"use client";

import { CalendarDays, FileText, Image as ImageIcon, MapPin } from "lucide-react";
import { cropLabels, findings, formatDate, statuses, type Report } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { ReportDetailDialog } from "./report-detail-dialog";
import { ReportThumbnail } from "./report-thumbnail";
import { ReportEmptyState } from "./report-empty-state";
import { SeverityBadge } from "./severity-badge";

export function FarmerReportList({ reports, busy = false }: { reports: Report[]; busy?: boolean }) {
  if (!reports.length) return <ReportEmptyState />;
  return (
    <ul className="farmer-received-list" aria-label="Laporan terkirim" aria-busy={busy}>
      {reports.map((report) => (
        <li key={report.id}>
          <ReportThumbnail
            reportId={report.id}
            alt={`Foto laporan ${cropLabels[report.crop]} · ${findings[report.finding]}`}
          />
          <div className="farmer-report-card-copy">
            <h3>
              {cropLabels[report.crop]} · {findings[report.finding]}
            </h3>
            <p className="farmer-report-date">
              <CalendarDays size={14} aria-hidden="true" />
              {formatDate(report.observedAt)} WIB
            </p>
            <div className="farmer-report-badges">
              <span className={tw(`tag tag-${report.status}`)}>{statuses[report.status]}</span>
              {report.severity && <SeverityBadge severity={report.severity} />}
            </div>
            <p className="farmer-report-location">
              <MapPin size={14} aria-hidden="true" />
              {report.districtName}
            </p>
          </div>
          <div className="farmer-report-card-actions">
            <ReportDetailDialog
              report={report}
              showJourney
              trigger={
                <button type="button" className={tw("secondary")}>
                  <FileText size={15} aria-hidden="true" />
                  Lihat detail
                </button>
              }
            />
            <a
              className="farmer-report-photo-link"
              href={`/api/reports/${report.id}/photo`}
              target="_blank"
              rel="noreferrer"
            >
              <ImageIcon size={14} aria-hidden="true" />
              Lihat foto
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}
