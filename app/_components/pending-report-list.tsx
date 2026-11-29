import { CalendarDays, CloudUpload, MapPin, Pencil, TriangleAlert } from "lucide-react";
import { cropLabels, findings, formatDate, type Report } from "@/lib/domain";
import { radarReportEditPath } from "@/lib/routes";
import type { QueuedReport } from "@/lib/pwa/storage";
import { tw } from "@/lib/tw";
import { ReportThumbnail } from "./report-thumbnail";

export function PendingReportList({
  queue,
  reports,
  online,
  syncing,
  onSync,
}: {
  queue: QueuedReport[];
  reports?: Report[];
  online: boolean;
  syncing: boolean;
  onSync: () => void;
}) {
  const received = new Set(reports?.map((report) => report.id));
  const visible = queue.filter((item) => !received.has(item.id));
  if (!visible.length) return null;
  return (
    <section className="farmer-pending-reports" aria-labelledby="local-reports-heading">
      <header>
        <span className="farmer-reports-warning-icon">
          <TriangleAlert size={23} aria-hidden="true" />
        </span>
        <div>
          <h2 id="local-reports-heading">Belum terkirim · {visible.length} laporan</h2>
          <p>Laporan ini tersimpan di perangkat ini, tetapi belum diterima server untuk diperiksa PPL.</p>
        </div>
        <button type="button" className={tw("primary")} disabled={!online || syncing} onClick={onSync}>
          <CloudUpload size={16} aria-hidden="true" /> {syncing ? "Mengirim…" : "Kirim sekarang"}
        </button>
      </header>
      <ul>
        {visible.map((item) => (
          <li key={item.id}>
            <ReportThumbnail
              photo={item.photo}
              alt={`Foto laporan ${cropLabels[item.report.crop]} · ${findings[item.report.finding]}`}
            />
            <div className="farmer-report-card-copy">
              <h3>
                {cropLabels[item.report.crop]} · {findings[item.report.finding]}
              </h3>
              <p className="farmer-report-date">
                <CalendarDays size={14} aria-hidden="true" />
                {formatDate(item.report.observedAt)} WIB
              </p>
              <strong className={item.error ? "farmer-local-error" : "farmer-local-saved"}>
                {item.error ? "Perlu diperbaiki" : "Tersimpan di perangkat"}
              </strong>
              <p className="farmer-report-location">
                <MapPin size={14} aria-hidden="true" />
                {item.error ?? `${item.report.latitude.toFixed(5)}, ${item.report.longitude.toFixed(5)}`}
              </p>
            </div>
            {item.error && (
              <a className={tw("secondary")} href={radarReportEditPath(item.id)}>
                <Pencil size={14} aria-hidden="true" /> Perbaiki
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className={online && !syncing ? "sr-only" : "farmer-pending-note"} role="status">
        {!online
          ? "Laporan akan dicoba kirim ketika perangkat kembali terhubung."
          : syncing
            ? "Pengiriman sedang berlangsung. Status akan diperbarui setelah server menerima laporan."
            : "Laporan yang berhasil dikirim akan berpindah ke daftar laporan diterima server."}
      </p>
    </section>
  );
}
