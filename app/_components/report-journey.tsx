import { Check, ChevronRight, CircleCheck, CloudUpload, Search, Smartphone } from "lucide-react";
import type { Report } from "@/lib/domain";

const steps = ["Tersimpan di perangkat", "Terkirim ke server", "Pemeriksaan PPL", "Hasil pemeriksaan"];
const icons = [Smartphone, CloudUpload, Search, CircleCheck];

export function ReportJourney({ status }: { status?: Report["status"] }) {
  const current = status ? (status === "pending" ? 2 : 3) : -1;
  if (!status)
    return (
      <section className="farmer-report-journey farmer-journey-overview" aria-label="Alur laporan">
        <div className="farmer-journey-intro">
          <h2>Alur laporan</h2>
          <p>Tahapan laporan dari pencatatan hingga hasil pemeriksaan.</p>
        </div>
        <ol aria-label="Tahapan laporan">
          {steps.map((step, index) => {
            const Icon = icons[index];
            return (
              <li key={step}>
                <span className="farmer-journey-step-icon">
                  <Icon size={23} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <span className="farmer-journey-step-number">{index + 1}</span>
                  <p>{step}</p>
                </div>
                {index < steps.length - 1 && (
                  <ChevronRight className="farmer-journey-arrow" size={19} aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ol>
      </section>
    );
  return (
    <div className="farmer-report-journey">
      <ol aria-label="Tahapan laporan">
        {steps.map((step, index) => (
          <li
            key={step}
            data-complete={(current >= 0 && (index < current || current === 3)) || undefined}
            aria-current={index === current ? "step" : undefined}
          >
            <span aria-hidden="true">{index < current || current === 3 ? <Check size={13} /> : index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {status && (
        <p>
          {status === "pending"
            ? "Laporan sudah diterima server dan menunggu pemeriksaan PPL."
            : status === "verified"
              ? "Pemeriksaan selesai. Baca catatan PPL dan saran tindak lanjut di bawah."
              : "Laporan belum dapat diverifikasi. Baca alasan PPL sebelum membuat laporan pengamatan baru."}
        </p>
      )}
    </div>
  );
}
