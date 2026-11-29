import Image from "next/image";
import { ArrowRight, ArrowUpRight, Layers, Weight } from "lucide-react";
import { LandingRecap } from "./landing-recap";
import { LandingHarvestNumber } from "./landing-harvest-number";
import styles from "../landing-motion.module.css";

const harvestSource =
  "https://jabar.bps.go.id/id/statistics-table/3/WmpaNk1YbGFjR0pOUjBKYWFIQlBSU3MwVHpOVWR6MDkjMw%3D%3D/harvested-area--yield--and-production-of-paddy-by-regency-municipality-in-jawa-barat-province--2024.html?year=2025";

export function LandingAbout() {
  return (
    <section
      className={`${styles.container} ${styles.aboutChapter}`}
      id="tentang"
      tabIndex={-1}
      aria-labelledby="about-heading"
    >
      <div className={styles.aboutLayout}>
        <div className={styles.aboutCopy}>
          <p className={styles.aboutKicker} data-reveal>
            Pemantauan kesehatan padi
          </p>
          <h2 className={styles.heading} id="about-heading" data-reveal>
            Dari laporan petani ke peta bersama.
          </h2>
          <p className={styles.aboutDescription} data-reveal>
            VECTOR mengumpulkan foto, gejala, dan lokasi dari sawah. Setelah penyuluh memeriksanya, temuan dapat dibaca
            per kecamatan di radar Karawang.
          </p>
          <a className={`${styles.action} ${styles.aboutAction}`} href="#cara-kerja" data-reveal data-delay>
            Lihat cara kerja <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
        <figure className={styles.aboutImage} data-reveal data-delay>
          <div className={styles.aboutPhoto}>
            <Image
              src="/padi-pengamatan.webp"
              alt="Ilustrasi tangan petani memeriksa daun padi"
              fill
              unoptimized
              sizes="(min-width: 880px) 50vw, 92vw"
              className="object-cover"
            />
          </div>
        </figure>
      </div>

      <div className={styles.aboutStats} data-reveal>
        <div className={styles.statsSource}>
          <span className={styles.statsRice} aria-hidden="true" />
          <div>
            <h3>Panen Karawang · 2025</h3>
            <a href={harvestSource} target="_blank" rel="noreferrer">
              Data BPS Jawa Barat <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
        <dl className={styles.statsFigures}>
          <div>
            <dt>
              <Layers size={18} aria-hidden="true" /> Hektare dipanen
            </dt>
            <dd className={styles.statNumber}>
              <LandingHarvestNumber value={202293} />
            </dd>
          </div>
          <div>
            <dt>
              <Weight size={18} aria-hidden="true" /> Ton gabah kering giling
            </dt>
            <dd className={styles.statNumber}>
              <LandingHarvestNumber value={1194712} />
            </dd>
          </div>
        </dl>
      </div>

      <div className={styles.recapLayout}>
        <div className={styles.recapCopy} data-reveal>
          <h3>Lihat VECTOR bekerja.</h3>
          <p>Putar demo untuk melihat cara membaca radar, membuat laporan, dan memeriksa temuan.</p>
          <div className={styles.gallery} aria-hidden="true">
            <Image src="/about-preview-laporan.webp" alt="" width={1280} height={760} unoptimized />
            <Image src="/about-preview-ppl.webp" alt="" width={1280} height={760} unoptimized />
          </div>
        </div>
        <div data-reveal data-delay>
          <LandingRecap />
        </div>
      </div>
    </section>
  );
}
