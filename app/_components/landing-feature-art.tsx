import Image from "next/image";
import { AlertTriangle, Bell, Bookmark, Check, CloudOff, ScanLine } from "lucide-react";
import styles from "./landing-feature-art.module.css";

export type FeatureArtName = "map" | "report" | "alert" | "watch" | "scan" | "offline" | "notice" | "guide";

export function LandingFeatureArt({
  name,
  showcase = false,
}: {
  name: FeatureArtName;
  showcase?: boolean;
}) {
  return (
    <div className={styles.art} data-resource-art={name} data-showcase-art={showcase || undefined} aria-hidden="true">
      <div className={styles.artDepth}>
        <div className={styles.artFloat}>
          <Image
            src={`/landing-features/${name}.webp`}
            alt=""
            fill
            unoptimized
            loading={showcase ? "eager" : "lazy"}
            sizes="(min-width: 900px) 480px, 88vw"
          />
        </div>
        {(name === "map" || name === "watch" || name === "alert" || name === "notice") && (
          <span className={styles.pulse}><i /><i /></span>
        )}
        {name === "map" && (
          <div className={styles.mapMarker}>
            <span className={styles.signal}><i /><i /></span>
            <svg viewBox="0 0 70 94" fill="none">
              <defs>
                <linearGradient id="feature-pin-shade" x1="13" y1="3" x2="61" y2="83" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#ffc967" /><stop offset="1" stopColor="#ce7515" />
                </linearGradient>
              </defs>
              <path d="M35 1C16 1 2 16 2 34c0 21 17 38 28 55 3 5 7 5 10 0 11-17 28-34 28-55C68 16 54 1 35 1Z" fill="url(#feature-pin-shade)" stroke="#eca23d" strokeWidth="2" />
              <circle cx="35" cy="33" r="15" fill="#fff1ce" stroke="#cb771a" strokeWidth="2" />
            </svg>
          </div>
        )}
        {name === "watch" && <span className={styles.districtSignals}><i /><i /><i /></span>}
        {name === "alert" && (
          <span className={styles.alertSignal}>
            <AlertTriangle size={27} fill="#f8c674" strokeWidth={2.2} />
            <span><i /><i /></span>
          </span>
        )}
        {name === "report" && <span className={styles.noSignal}><CloudOff size={19} /></span>}
        {name === "scan" && <span className={styles.scanArea}><i /><b /><b /></span>}
        {name === "guide" && <span className={styles.guidePage} />}
      </div>
      <div className={styles.overlayDepth}>
        {name === "report" && (
          <div className={`${styles.note} ${styles.savedNote}`}>
            <span className={styles.check}><Check size={15} strokeWidth={3} /></span>
            <strong>Laporan tersimpan offline</strong>
          </div>
        )}
        {name === "watch" && (
          <div className={`${styles.note} ${styles.watchNote}`}>
            <strong>Peta kecamatan</strong>
            <span className={styles.legend}><i /> Batas wilayah</span>
            <span className={styles.legend}><i /> Penanda peta</span>
          </div>
        )}
        {name === "scan" && (
          <div className={styles.note}>
            <strong><ScanLine size={17} /> Analisis foto</strong>
            <span>Saran gejala awal</span>
          </div>
        )}
        {name === "offline" && (
          <div className={styles.note}>
            <strong><CloudOff size={17} /> Peta offline</strong>
            <span className={styles.downloadProgress}><i /></span>
            <span className={styles.downloadReady}><Check size={15} /> Siap dibuka</span>
          </div>
        )}
        {name === "notice" && (
          <div className={`${styles.note} ${styles.noticeNote}`}>
            <strong><Bell size={17} /> Peringatan petak</strong>
            <span>Ikuti wilayah pantauan</span>
          </div>
        )}
        {name === "guide" && (
          <div className={`${styles.note} ${styles.guideNote}`}>
            <strong><Bookmark size={17} /> Panduan padi</strong>
            <span>Kenali tanda pada daun</span>
          </div>
        )}
      </div>
    </div>
  );
}
