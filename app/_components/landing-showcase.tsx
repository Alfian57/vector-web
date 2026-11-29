import Link from "next/link";
import { ArrowRight, ArrowUpRight, CloudSun, MapPin, ShieldCheck } from "lucide-react";
import { officerPath, radarPath, radarReportsPath } from "@/lib/routes";
import { districtPaths, mapLocations } from "./landing-radar-geometry";
import { LandingRadarMotion } from "./landing-radar-motion";
import styles from "./landing-radar.module.css";

const capabilities = [
  { icon: MapPin, label: "Per kecamatan", description: "Pantau area wilayah." },
  { icon: ShieldCheck, label: "Ditinjau PPL", description: "Verifikasi temuan." },
  { icon: CloudSun, label: "Cuaca wilayah", description: "Informasi pendukung." },
];
const districtTones = ["#b5c68d", "#c8d5a8", "#a6bd83", "#d3ddb9", "#bdd09d"];

function RadarMap() {
  return (
    <svg
      className={styles.map}
      viewBox="240 26 430 520"
      role="img"
      aria-label="Ilustrasi batas 30 kecamatan di Kabupaten Karawang"
    >
      <defs>
        <path id="landing-radar-outline" d={districtPaths.join("")} />
        <linearGradient id="landing-radar-wall" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#8a9d62" />
          <stop offset="1" stopColor="#4b6a42" />
        </linearGradient>
      </defs>
      <g data-radar-depth fill="url(#landing-radar-wall)" stroke="#6a8252" strokeWidth="1.5" strokeLinejoin="round">
        <use href="#landing-radar-outline" x="1" y="3" />
        <use href="#landing-radar-outline" x="2" y="6" />
        <use href="#landing-radar-outline" x="3" y="9" />
        <use href="#landing-radar-outline" x="4" y="12" />
      </g>
      <g stroke="#f7fae9" strokeWidth="1.65" strokeLinejoin="round" fillRule="evenodd">
        {districtPaths.map((d, index) => (
          <path key={d} d={d} fill={districtTones[index % districtTones.length]} />
        ))}
      </g>
      {mapLocations.map(({ name, x, y }, index) => (
        <g key={name} transform={`translate(${x} ${y})`}>
          <g data-radar-marker className={styles.marker}>
            <title>{`${name} · penanda lokasi geografis`}</title>
            {[0, 0.72].map((delay) => (
              <circle
                key={delay}
                className={styles.markerRipple}
                data-radar-marker-ripple
                r="9"
                fill="none"
                stroke="#557a47"
                strokeWidth="1.5"
                style={{ animationDelay: `${(delay + index * 0.26).toFixed(2)}s` }}
              />
            ))}
            <circle r="11" fill="#edf4d4" fillOpacity=".85" />
            <circle r="5.2" fill="#325439" stroke="#fcfff2" strokeWidth="2.1" />
          </g>
        </g>
      ))}
    </svg>
  );
}

export function LandingShowcase() {
  return (
    <LandingRadarMotion>
      <div className={styles.stage} data-radar-stage>
        <div className={styles.backdrop} data-radar-backdrop aria-hidden="true" />
        <div className={styles.topography} data-radar-topography aria-hidden="true" />
        <div className={styles.composition}>
          <div className={styles.intro}>
            <p className={styles.kicker} data-radar-intro>
              <MapPin size={14} aria-hidden="true" /> Pemantauan padi · Jawa Barat
            </p>
            <h2 id="showcase-heading" data-radar-intro>
              Radar Karawang
            </h2>
            <p className={styles.description} data-radar-intro>
              Kenali kondisi sawah di sekitar Anda. Baca temuan yang sudah diperiksa penyuluh, dari catatan lahan hingga
              peta bersama.
            </p>
            <div className={styles.actions} data-radar-intro>
              <Link href={radarPath} prefetch={false} className={styles.primary}>
                Buka Radar <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link href={`${radarReportsPath}#buat-laporan`} prefetch={false} className={styles.secondary}>
                Catat temuan <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <p className={styles.sceneLabel} data-radar-label aria-hidden="true">
            Radar Karawang <span>/</span> Pemantauan wilayah
          </p>
          <figure className={styles.figure}>
            <div className={styles.rigAnchor}>
              <div className={styles.rig} data-radar-rig>
                <div className={styles.platform} data-radar-platform aria-hidden="true">
                  <div className={styles.plane}>
                    <div className={styles.rings} />
                    <div className={styles.scan} data-radar-scan />
                    <div className={styles.wave} data-radar-wave />
                    <div className={styles.wave} data-radar-wave />
                  </div>
                </div>
                <div className={styles.mapLift} data-radar-map>
                  <RadarMap />
                </div>
              </div>
            </div>
            <figcaption className={styles.caption} data-radar-caption>
              Ilustrasi wilayah · bukan data temuan terkini
            </figcaption>
          </figure>
          <ul className={styles.cards} aria-label="Kemampuan radar">
            {capabilities.map(({ icon: Icon, label, description }) => (
              <li key={label} data-radar-card>
                <div className={styles.card}>
                  <span className={styles.cardIcon}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <h3>{label}</h3>
                    <p>{description}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link href={officerPath} prefetch={false} className={styles.officer}>
            Petugas penyuluh? Buka dasbor PPL <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
          <div className={styles.scrollProgress} aria-hidden="true">
            <span className={styles.scrollHint}>Progres scroll</span>
            <span className={styles.scrollTrack}>
              <span data-radar-progress />
            </span>
          </div>
        </div>
      </div>
    </LandingRadarMotion>
  );
}
