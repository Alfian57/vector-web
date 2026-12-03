"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ClipboardCheck, NotebookPen, Sprout, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { radarClarificationPath } from "@/lib/routes";
import { DashboardState } from "./dashboard-state";
import { DataTable, DataTableLocation } from "./data-table";
import { cropLabels, findings, formatDate, statuses, type Report } from "@/lib/domain";
import { tw } from "@/lib/tw";
import { ActionIcon } from "./action-icon";
import { SeverityBadge } from "./severity-badge";
import { ClarificationHistory } from "./report-clarification-history";

function followUpAdvice(report: Report) {
  if (report.openClarificationId) return "Buka permintaan PPL dan kirim kelengkapan laporan.";
  if (report.status === "pending") return "Simpan catatan pengamatan terbaru sambil menunggu hasil pemeriksaan PPL.";
  if (report.status === "rejected")
    return "Baca catatan PPL. Jika gejala masih terlihat, kirim laporan baru dengan foto dan lokasi yang lebih jelas.";
  if (report.finding === "healthy") return "Lanjutkan pemeriksaan berkala dan catat jika kondisi tanaman berubah.";
  if (report.severity === "severe")
    return "Hubungi PPL dengan membawa hasil verifikasi ini untuk meminta pemeriksaan lanjutan di petak Anda.";
  return "Periksa kembali petak dan gunakan catatan PPL untuk menentukan tindak lanjut. Catat perubahan gejala bila ada.";
}

function pendingAge(report: Report, now: number) {
  if (report.status !== "pending" || report.openClarificationId || !report.readyForReviewAt) return "—";
  const minutes = Math.max(0, Math.floor((now - Date.parse(report.readyForReviewAt)) / 60_000));
  if (minutes < 1) return "Kurang dari 1 mnt";
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} jam` : `${Math.floor(hours / 24)} hari`;
}

export function ReportList({
  reports,
  reviewDialog,
  busy = false,
  ownerId,
}: {
  reports: Report[];
  reviewDialog?: (report: Report) => ReactNode;
  busy?: boolean;
  ownerId?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  const showAge = Boolean(reviewDialog);
  useEffect(() => {
    if (!showAge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [showAge]);

  if (!reports.length) return <DashboardState title="Belum ada laporan." />;
  const columns = ["Komoditas", "Temuan", "Kecamatan", "Waktu pengamatan", "Keparahan", "Status"];
  if (reviewDialog) columns.push("Lama menunggu", "Catatan PPL");
  columns.push("Aksi");

  return (
    <DataTable label={reviewDialog ? "Antrean laporan" : "Laporan terkirim"} columns={columns} busy={busy}>
      {reports.map((report) => (
        <tr key={report.id}>
          <td>{cropLabels[report.crop]}</td>
          <td>
            <strong>{findings[report.finding]}</strong>
          </td>
          <td>
            <DataTableLocation name={report.districtName} />
          </td>
          <td>{formatDate(report.observedAt)} WIB</td>
          <td>{report.severity ? <SeverityBadge severity={report.severity} /> : "—"}</td>
          <td>
            <span className={tw(`tag tag-${report.status}`)}>{report.openClarificationId ? "Menunggu kelengkapan" : statuses[report.status]}</span>
          </td>
          {reviewDialog && <><td>{pendingAge(report, now)}</td><td>{report.reviewNote || "—"}</td></>}
          <td>
            {reviewDialog ? (
              reviewDialog(report)
            ) : (
              <div className="dashboard-action-group">
                {report.openClarificationId && (
                  <a className={tw("text-link")} href={radarClarificationPath(report.id)}>Lengkapi laporan</a>
                )}
                <Dialog.Root>
                  <ActionIcon label="Lihat detail" icon="file" render={<Dialog.Trigger />} />
                  <Dialog.Portal>
                    <Dialog.Backdrop className="dashboard-backdrop" />
                    <Dialog.Viewport className="dashboard-dialog-viewport">
                      <Dialog.Popup className="dashboard-theme dashboard-dialog dashboard-report-detail">
                        <div className="dialog-scroll">
                          <header className="dashboard-report-detail-heading">
                            <div>
                              <Dialog.Title className="dashboard-report-detail-title">Detail laporan</Dialog.Title>
                              <Dialog.Description className="dashboard-report-detail-description">
                                {cropLabels[report.crop]} · {findings[report.finding]} · {report.districtName} ·{" "}
                                {formatDate(report.observedAt)} WIB
                              </Dialog.Description>
                            </div>
                            <Dialog.Close className="dashboard-icon-control" aria-label="Tutup detail laporan">
                              <X size={18} aria-hidden="true" />
                            </Dialog.Close>
                          </header>
                          <div className="dashboard-report-detail-body">
                            <div className="dashboard-report-detail-meta">
                              <span className={tw(`tag tag-${report.status}`)}>{report.openClarificationId ? "Menunggu kelengkapan" : statuses[report.status]}</span>
                              {report.severity ? (
                                <SeverityBadge severity={report.severity} />
                              ) : (
                                <span>Keparahan belum ditentukan</span>
                              )}
                            </div>
                            <dl className="dashboard-report-detail-list">
                              <div className="dashboard-report-detail-observation">
                                <dt>
                                  <NotebookPen size={15} strokeWidth={1.9} aria-hidden="true" />
                                  Catatan pengamatan
                                </dt>
                                <dd>{report.notes || "Tidak ada catatan dari petani."}</dd>
                              </div>
                              <div className="dashboard-report-detail-officer-note">
                                <dt>
                                  <ClipboardCheck size={15} strokeWidth={1.9} aria-hidden="true" />
                                  Catatan PPL
                                </dt>
                                <dd>{report.reviewNote || "Belum ada catatan dari PPL."}</dd>
                              </div>
                              <div className="dashboard-report-detail-advice">
                                <dt>
                                  <Sprout size={16} strokeWidth={1.9} aria-hidden="true" />
                                  Saran tindak lanjut
                                </dt>
                                <dd>{followUpAdvice(report)}</dd>
                              </div>
                            </dl>
                            {(report.openClarificationId || Boolean(report.evidenceRevision)) &&
                              <ClarificationHistory reportId={report.id} ownerId={ownerId} />}
                          </div>
                        </div>
                      </Dialog.Popup>
                    </Dialog.Viewport>
                  </Dialog.Portal>
                </Dialog.Root>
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
}
