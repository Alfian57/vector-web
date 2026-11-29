"use client";

import type { ReactNode } from "react";
import { DashboardState } from "./dashboard-state";
import { DataTable } from "./data-table";
import { cropLabels, findings, formatDate, statuses, type Report } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { ActionIcon } from "./action-icon";
import { SeverityBadge } from "./severity-badge";
import { ReportDetailDialog } from "./report-detail-dialog";
import { FarmerReportList } from "./farmer-report-list";

export function ReportList({
  reports,
  reviewDialog,
  busy = false,
  showJourney = false,
}: {
  reports: Report[];
  reviewDialog?: (report: Report) => ReactNode;
  busy?: boolean;
  showJourney?: boolean;
}) {
  if (showJourney) return <FarmerReportList reports={reports} busy={busy} />;
  if (!reports.length) return <DashboardState title="Belum ada laporan." />;
  const columns = ["Komoditas", "Temuan", "Kecamatan", "Waktu pengamatan", "Keparahan", "Status"];
  if (reviewDialog) columns.push("Catatan PPL");
  columns.push("Aksi");

  const table = (
    <DataTable label={reviewDialog ? "Antrean laporan" : "Laporan terkirim"} columns={columns} busy={busy}>
      {reports.map((report) => (
        <tr key={report.id}>
          <td data-label="Komoditas">{cropLabels[report.crop]}</td>
          <td data-label="Temuan">
            <strong>{findings[report.finding]}</strong>
          </td>
          <td data-label="Kecamatan">{report.districtName}</td>
          <td data-label="Waktu pengamatan">{formatDate(report.observedAt)} WIB</td>
          <td data-label="Keparahan">
            {report.severity ? <SeverityBadge severity={report.severity} /> : showJourney ? "Belum ditentukan" : "—"}
          </td>
          <td data-label="Status">
            <span className={tw(`tag tag-${report.status}`)}>{statuses[report.status]}</span>
          </td>
          {reviewDialog && <td>{report.reviewNote || "—"}</td>}
          <td data-label="Aksi">
            {reviewDialog ? (
              reviewDialog(report)
            ) : (
              <div className="dashboard-action-group">
                <ReportDetailDialog report={report} />
                <ActionIcon
                  href={`/api/reports/${report.id}/photo`}
                  target="_blank"
                  rel="noreferrer"
                  label="Lihat foto"
                  icon="photo"
                />
              </div>
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  );
  return table;
}
