import { ArrowDown } from "lucide-react";
import { LandingHeroVideo } from "./landing-hero-video";
import styles from "../landing-motion.module.css";

export function LandingHero() {
  return (
    <section className={styles.hero} data-hero data-scene aria-label="Video pembuka VECTOR">
      <div className={styles.heroStage} data-stage>
        <div className={styles.heroFilm}>
          <div className={`${styles.container} ${styles.heroOpening}`}>
            <h1 className={styles.heroOpeningTitle}>
              Pantau sawah. <span>Jaga panen.</span>
            </h1>
            <p className={styles.heroOpeningDescription}>
              Catat gejala padi, tandai lokasi, dan ikuti temuan yang telah diperiksa penyuluh di Karawang.
            </p>
          </div>
          <a className={styles.scrollHint} href="#pengantar" aria-label="Gulir ke pengantar VECTOR">
            <span>Jelajahi VECTOR</span>
            <ArrowDown size={19} aria-hidden="true" />
          </a>
          <LandingHeroVideo />
        </div>
      </div>
    </section>
  );
}
