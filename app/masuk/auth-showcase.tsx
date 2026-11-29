import Image from "next/image";
import { BarChart3, MapPin, Sprout } from "lucide-react";
import { Brand } from "../_components/brand";
import styles from "./auth-page.module.css";

const highlights = [
  { icon: Sprout, label: "Laporan Lapangan" },
  { icon: MapPin, label: "Peta Sebaran" },
  { icon: BarChart3, label: "Analisis Kondisi" },
] as const;

export function AuthShowcase() {
  return (
    <aside className={styles.showcase} aria-label="Pengantar platform VECTOR">
      <div className={styles.showcaseMedia} aria-hidden="true">
        <Image
          src="/auth-farmer-field.webp"
          alt=""
          fill
          priority
          unoptimized
          sizes="52vw"
          className={styles.showcaseImage}
        />
      </div>
      <div className={styles.showcaseScrim} aria-hidden="true" />

      <div className={styles.showcaseTop}>
        <Brand onVideo subtitle="Pemantauan Kesehatan Padi" />
      </div>

      <div className={styles.showcaseBody}>
        <h2 className={styles.showcaseHeading}>
          Dari Laporan Petani ke Peta <span>Bersama.</span>
        </h2>
        <p className={styles.showcaseSummary}>
          Catat, verifikasi, dan pantau kondisi padi di Karawang secara terintegrasi melalui satu platform.
        </p>
      </div>

      <ul className={styles.showcasePills} role="list">
        {highlights.map(({ icon: Icon, label }) => (
          <li key={label} className={styles.showcasePill}>
            <span className={styles.showcasePillIcon} aria-hidden="true">
              <Icon size={18} strokeWidth={1.85} />
            </span>
            <span className={styles.showcasePillLabel}>{label}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
