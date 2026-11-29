import Image from "next/image";
import { type CSSProperties } from "react";
import { LandingHeader } from "./_components/landing-header";
import { LandingHero } from "./_components/landing-hero";
import { LandingBotanical } from "./_components/landing-botanical";
import { LandingMotion } from "./_components/landing-motion";
import { LandingAbout } from "./_components/landing-about";
import { LandingProcess } from "./_components/landing-process";
import { LandingShowcase } from "./_components/landing-showcase";
import { LandingResources, LandingFooter } from "./_components/landing-resources";
import styles from "./landing-motion.module.css";

function NarrativeWords({ text, from, to }: { text: string; from: number; to: number }) {
  const words = text.split(" ");
  const span = Math.min(0.14, (to - from) * 0.43);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span className={styles.words} aria-hidden="true">
        {words.map((word, index) => (
          <span key={index}>
            <span
              className={styles.word}
              style={
                {
                  "--word-start": from + (to - from - span) * (index / Math.max(1, words.length - 1)),
                  "--word-span": span,
                } as CSSProperties
              }
            >
              {word}
            </span>
            {index < words.length - 1 ? " " : ""}
          </span>
        ))}
      </span>
    </>
  );
}

function Narrative() {
  return (
    <section className={styles.narrative} aria-labelledby="narrative-heading" data-scene>
      <div className={styles.narrativeStage} data-stage>
        <div aria-hidden="true" className={styles.narrativeMedia}>
          <Image
            src="/about-sawah-pagi.webp"
            alt=""
            width={1920}
            height={768}
            unoptimized
            className={styles.narrativePhoto}
          />
        </div>
        <div className={`${styles.container} ${styles.narrativeCopy}`}>
          <h2 id="narrative-heading">
            <NarrativeWords text="Satu laporan bisa membantu satu kecamatan." from={0.12} to={0.5} />
          </h2>
          <p className={styles.narrativeDescription}>
            <NarrativeWords
              text="Temuan yang dikonfirmasi penyuluh membantu petani sekitar mengenali gejala serupa di petaknya."
              from={0.5}
              to={0.83}
            />
          </p>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <LandingMotion>
      <LandingHeader />
      <main id="konten" tabIndex={-1}>
        <LandingHero />
        <div className={styles.aboutSurface} id="pengantar" tabIndex={-1}>
          <LandingBotanical />
          <LandingAbout />
        </div>
        <Narrative />
        <LandingProcess />
        <LandingShowcase />
        <LandingResources />
      </main>
      <LandingFooter />
    </LandingMotion>
  );
}
