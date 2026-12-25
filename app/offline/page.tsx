import Image from "next/image";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowLeft, BookOpen } from "lucide-react";
import { educationPath, homePath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import { OfflineAccountLink } from "./offline-account-link";
import { OfflineLibrary } from "./offline-library";
import styles from "./offline.module.css";

export const metadata: Metadata = { title: "Tersimpan offline · VECTOR" };

function OfflineBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg viewBox="0 0 1440 340" preserveAspectRatio="none">
        <defs>
          <linearGradient id="offline-hills" x1="760" y1="35" x2="760" y2="340" gradientUnits="userSpaceOnUse">
            <stop stopColor="#acbf82" stopOpacity=".46" />
            <stop offset="1" stopColor="#dce5c7" stopOpacity=".1" />
          </linearGradient>
        </defs>
        <path
          d="M0 282C170 202 293 332 484 285S811 82 962 114s241 61 478-75v301H0Z"
          fill="#d4dfbc"
          opacity=".32"
        />
        <path
          d="M0 305c179-71 254 70 428 18s297-139 443-79S1177 82 1332 75c49-3 77 8 108 24v241H0Z"
          fill="url(#offline-hills)"
        />
      </svg>
    </div>
  );
}

function OfflineLoadingFallback() {
  return (
    <>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.badge}>
            <BookOpen size={18} aria-hidden="true" /> Pustaka Perangkat
          </span>
          <h1>
            Tersimpan <span>offline</span>
          </h1>
          <p className={styles.introduction}>
            Akses panduan edukasi dan survei lapangan yang sudah disimpan di perangkat ini tanpa memerlukan koneksi internet.
          </p>
        </div>
      </header>
      <div className={styles.statusCard}>
        <p role="status">Memuat salinan perangkat…</p>
      </div>
    </>
  );
}

export default function OfflinePage() {
  return (
    <div className={styles.page}>
      <OfflineBackdrop />
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <a href={homePath} className={`${tw("brand")} ${styles.brandLink}`} aria-label="VECTOR, beranda">
            <span className={`${tw("brand-mark")} ${styles.brandMark}`} aria-hidden="true">
              <Image src="/logo-vector-tunas.webp" alt="" width={31} height={31} unoptimized />
            </span>
            <span className={styles.brandText}>
              <strong>VECTOR</strong>
              <small>Radar hama tanaman</small>
            </span>
          </a>
          <nav aria-label="Navigasi pustaka offline">
            <a href={educationPath}>Pusat Edukasi</a>
            <OfflineAccountLink />
          </nav>
        </header>

        <main id="offline-content">
          <Suspense fallback={<OfflineLoadingFallback />}>
            <OfflineLibrary />
          </Suspense>
        </main>

        <footer className={styles.footer}>
          <a href={educationPath}>
            <ArrowLeft size={15} aria-hidden="true" /> Kembali ke Pusat Edukasi
          </a>
          <span>VECTOR · Pemantauan hama tanaman Karawang</span>
        </footer>
      </div>
    </div>
  );
}
