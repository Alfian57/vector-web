"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "../landing-motion.module.css";

const recapPath = "/demo-vektor.mp4";

export function LandingRecap() {
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!started || !video) return;
    const stopOffscreen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) video.pause();
    });
    const stopWhenHidden = () => {
      if (document.hidden) video.pause();
    };
    stopOffscreen.observe(video);
    document.addEventListener("visibilitychange", stopWhenHidden);
    video.focus({ preventScroll: true });
    void video.play().catch(() => {
      video.muted = true;
      void video.play().catch(() => {});
    });
    return () => {
      stopOffscreen.disconnect();
      document.removeEventListener("visibilitychange", stopWhenHidden);
    };
  }, [started, failed]);

  return (
    <div>
      <div className={styles.recapFrame}>
        {started && !failed ? (
          <video
            ref={videoRef}
            aria-label="Demo cara kerja VECTOR"
            src={recapPath}
            poster="/about-preview-radar.webp"
            controls
            autoPlay
            playsInline
            className="size-full object-contain"
            onError={() => setFailed(true)}
          />
        ) : (
          <>
            <Image
              src="/about-preview-radar.webp"
              alt=""
              fill
              unoptimized
              sizes="(min-width: 900px) 56vw, 100vw"
              className="object-cover"
            />
            {failed ? (
              <a
                className="absolute inset-0 grid place-items-center bg-forest/75 text-center font-semibold text-white"
                href={recapPath}
              >
                Buka video langsung
              </a>
            ) : (
              <a
                href={recapPath}
                className={styles.recapPlay}
                aria-label="Putar demo VECTOR"
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  setStarted(true);
                }}
              >
                <span>
                  <Play size={24} aria-hidden="true" />
                </span>
              </a>
            )}
          </>
        )}
      </div>
      <p className={styles.recapCaption}>Cuplikan radar, pencatatan temuan, dan dasbor PPL.</p>
    </div>
  );
}
