"use client";

import { Bell, BookOpen, Camera, ChevronRight, Download, MapPin } from "lucide-react";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { LandingFeatureArt } from "./landing-feature-art";
import styles from "./landing-resources.module.css";

const activities = [
  {
    id: "watch", icon: MapPin, title: "Pantau kecamatan",
    detail: "Lihat sebaran temuan yang sudah diperiksa penyuluh. Pilih kecamatan untuk mengikuti perkembangan di sekitar petak Anda.",
  },
  {
    id: "scan", icon: Camera, title: "Periksa foto daun",
    detail: "Unggah foto daun untuk mendapat saran gejala awal saat mengisi laporan. Penyuluh memeriksa dan menetapkan hasil verifikasi.",
  },
  {
    id: "offline", icon: Download, title: "Simpan peta offline",
    detail: "Siapkan peta saat masih terhubung. Buka kembali peta yang sudah disimpan ketika jaringan di sawah terputus.",
  },
  {
    id: "notice", icon: Bell, title: "Ikuti peringatan",
    detail: "Daftarkan petak dan ikuti kabar ketika ada kelompok temuan terverifikasi di kecamatan yang Anda pantau.",
  },
  {
    id: "guide", icon: BookOpen, title: "Baca panduan padi",
    detail: "Kenali tanda awal gangguan pada daun dan pelajari cara mencatat temuan yang bisa ditindaklanjuti.",
  },
] as const;

export function LandingActivities() {
  const [selection, setSelection] = useState({ active: 0, previous: -1 });
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const select = (index: number) => setSelection((current) =>
    current.active === index ? current : { active: index, previous: current.active },
  );

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = activities.length - 1;
    const destinations: Record<string, number> = {
      ArrowDown: index === last ? 0 : index + 1,
      ArrowUp: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    const next = destinations[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus();
  }

  return (
    <section className={`${styles.chapter} ${styles.featureChapter}`} aria-labelledby="activities-heading" data-resource-reveal>
      <header className={styles.sectionHeading} data-resource-heading>
        <h2 id="activities-heading">Yang bisa Anda lakukan.</h2>
        <p>Pilih fitur untuk melihat cara kerja dan manfaatnya.</p>
      </header>
      <div className={styles.showcase} data-resource-item>
        <div
          className={styles.tabs}
          aria-labelledby="activities-heading"
          role="tablist"
          aria-orientation="vertical"
          style={{ "--active-index": selection.active } as CSSProperties}
        >
          {activities.map(({ id, icon: Icon, title }, index) => (
            <button
              key={id}
              ref={(element) => { tabs.current[index] = element; }}
              type="button"
              id={`feature-tab-${id}`}
              role="tab"
              aria-selected={selection.active === index}
              aria-controls={`feature-panel-${id}`}
              tabIndex={selection.active === index ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              <Icon size={22} aria-hidden="true" />
              {title}
              <ChevronRight size={17} className={styles.tabArrow} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className={styles.showcaseStage} data-feature-depth data-art-scene>
          <div className={styles.showcaseShape} aria-hidden="true" />
          {activities.map(({ id, title, detail }, index) => {
            const isActive = selection.active === index;
            const isPrevious = selection.previous === index;
            return (
              <div
                key={id}
                id={`feature-panel-${id}`}
                className={styles.showcasePanel}
                role="tabpanel"
                aria-labelledby={`feature-tab-${id}`}
                aria-hidden={!isActive}
                tabIndex={isActive ? 0 : -1}
                hidden={!isActive && !isPrevious}
                inert={!isActive}
                data-panel-state={isActive ? "active" : "previous"}
                data-panel-switched={selection.previous !== -1 || undefined}
              >
                <div className={styles.showcaseCopy}>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </div>
                <LandingFeatureArt name={id} showcase />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
