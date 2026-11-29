"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./page-loading-screen.module.css";

type LoadingPhase = "loading" | "exiting" | "finished";

// Navigation timing stays fixed for this document; a full navigation creates a new one.
const subscribeToNavigation = () => () => {};
const serverNavigationSnapshot = () => false;

function isRefreshNavigation() {
  const navigation = performance.getEntriesByType("navigation")[0];
  return navigation !== undefined && "type" in navigation && navigation.type === "reload";
}

export function PageLoadingScreen() {
  const refreshed = useSyncExternalStore(subscribeToNavigation, isRefreshNavigation, serverNavigationSnapshot);
  return refreshed ? <RefreshLoadingScreen /> : null;
}

function RefreshLoadingScreen() {
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<LoadingPhase>("loading");

  useEffect(() => {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const startedAt = performance.now();
    let documentReady = document.readyState === "complete";
    let fontsReady = false;
    let disposed = false;
    let frame = 0;
    let completionStartedAt: number | undefined;
    let completionFrom = 0;
    let lastProgress = 0;
    let finishTimer: ReturnType<typeof setTimeout> | undefined;

    const onLoad = () => { documentReady = true; };
    window.addEventListener("load", onLoad, { once: true });
    void document.fonts.ready.then(() => {
      if (!disposed) fontsReady = true;
    });

    function tick(now: number) {
      const elapsed = Math.max(0, now - startedAt);
      const reduce = reducedMotion.matches;
      const minimumDuration = reduce ? 0 : 1250;
      const ready = documentReady && fontsReady;

      if (completionStartedAt === undefined && elapsed >= minimumDuration && (ready || elapsed >= 4500)) {
        completionStartedAt = now;
        completionFrom = lastProgress;
      }

      let nextProgress: number;
      if (completionStartedAt !== undefined) {
        const completion = reduce ? 1 : Math.min(1, (now - completionStartedAt) / 180);
        nextProgress = Math.round(completionFrom + (100 - completionFrom) * completion);
      } else {
        nextProgress = reduce ? 0 : Math.min(92, Math.floor(elapsed * 0.072));
      }

      if (nextProgress !== lastProgress) {
        lastProgress = nextProgress;
        setProgress(nextProgress);
      }
      if (nextProgress === 100) {
        finishTimer = setTimeout(() => {
          if (disposed) return;
          setPhase("exiting");
          finishTimer = setTimeout(() => {
            if (!disposed) setPhase("finished");
          }, reduce ? 0 : 260);
        }, reduce ? 0 : 100);
        return;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(finishTimer);
      window.removeEventListener("load", onLoad);
    };
  }, []);

  if (phase === "finished") return null;

  return (
    <>
      <noscript><style>{`.${styles.overlay} { display: none !important; }`}</style></noscript>
      <div className={styles.overlay} data-page-loader data-phase={phase}>
        <div className={styles.radar} aria-hidden="true">
          <div className={styles.radarRings} />
          <div className={styles.radarSweep} data-loader-radar-sweep />
          <span className={styles.radarWave} />
          <span className={styles.radarWave} />
          <i className={styles.radarDot} />
          <i className={styles.radarDot} />
          <i className={styles.radarDot} />
        </div>
        <div className={styles.content}>
          <div className={styles.brand}>
            <Image src="/logo-vector-tunas.webp" alt="" width={30} height={30} unoptimized />
            <span>VECTOR</span>
          </div>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Memuat halaman VECTOR"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div className={styles.counter} data-loader-counter aria-hidden="true">
              <span>{progress}</span><small>%</small>
            </div>
            <div className={styles.track} aria-hidden="true">
              <span style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          </div>
          <p className={styles.label}>Memuat halaman</p>
        </div>
      </div>
    </>
  );
}
