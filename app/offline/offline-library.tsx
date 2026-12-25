"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen, ClipboardList, WifiOff } from "lucide-react";
import { offlineEducationPath, offlineSurveysPath } from "@/lib/routes";
import { OfflineEducation } from "./offline-education";
import { OfflineOfficerSurveys } from "./offline-officer-surveys";
import styles from "./offline.module.css";

export function OfflineLibrary() {
  const parameters = useSearchParams();
  const view = parameters.get("view");
  const article = parameters.get("article");
  const survey = parameters.get("survey");
  const isDetail = (view === "education" && Boolean(article)) || (view === "ppl" && Boolean(survey));

  const tabs = (
    <nav className={styles.tabs} aria-label="Tersimpan offline">
      <a href={offlineEducationPath()} aria-current={view === "education" ? "page" : undefined}>
        <BookOpen size={16} aria-hidden="true" /> Panduan Edukasi
      </a>
      <a href={offlineSurveysPath()} aria-current={view === "ppl" ? "page" : undefined}>
        <ClipboardList size={16} aria-hidden="true" /> Survei PPL
      </a>
    </nav>
  );

  return (
    <>
      {isDetail ? (
        <header className={styles.heroCompact}>
          <div className={styles.heroCompactTitle}>
            <span className={styles.badge}>
              <WifiOff size={15} aria-hidden="true" /> Pustaka Perangkat
            </span>
            <h1>
              Tersimpan <span>offline</span>
            </h1>
          </div>
          {tabs}
        </header>
      ) : (
        <header className={styles.hero}>
          <div className={styles.heroCopy}>
            <span className={styles.badge}>
              <WifiOff size={17} aria-hidden="true" /> Pustaka Perangkat
            </span>
            <h1>
              Tersimpan <span>offline</span>
            </h1>
            <p className={styles.introduction}>
              Panduan edukasi dan salinan survei lapangan yang sudah Anda simpan di perangkat ini tetap dapat dibuka
              kapan saja, termasuk saat berada di lahan tanpa sinyal.
            </p>
            {tabs}
          </div>
          <div className={styles.heroArt} aria-hidden="true">
            <Image
              src="/landing-features/offline.webp"
              alt=""
              width={640}
              height={420}
              unoptimized
              sizes="(min-width: 1100px) 350px, 34vw"
            />
          </div>
        </header>
      )}

      {view === "education" && <OfflineEducation slug={article} />}
      {view === "ppl" && <OfflineOfficerSurveys id={survey} />}
      {view !== "education" && view !== "ppl" && (
        <section className={styles.overviewGrid} aria-label="Pilih kategori salinan perangkat">
          <a className={styles.overviewCard} href={offlineEducationPath()}>
            <span className={styles.overviewIcon} aria-hidden="true">
              <BookOpen size={22} />
            </span>
            <h2>Panduan edukasi tersimpan</h2>
            <p>
              Baca kembali artikel pengamatan hama, penyakit tanaman, dan langkah lapangan beserta gambarnya tanpa
              koneksi internet.
            </p>
            <span className={styles.overviewAction}>
              Buka panduan tersimpan <ArrowRight size={16} aria-hidden="true" />
            </span>
          </a>
          <a className={styles.overviewCard} href={offlineSurveysPath()}>
            <span className={styles.overviewIcon} aria-hidden="true">
              <ClipboardList size={22} />
            </span>
            <h2>Survei PPL tersimpan</h2>
            <p>
              Lihat daftar survei lapangan aktif, peta wilayah, dan koordinat petak peserta yang telah disiapkan oleh
              penyuluh.
            </p>
            <span className={styles.overviewAction}>
              Buka survei tersimpan <ArrowRight size={16} aria-hidden="true" />
            </span>
          </a>
        </section>
      )}
    </>
  );
}
