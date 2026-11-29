"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import motion from "../landing-motion.module.css";

const videoPath = "/hero-vector.mp4";
const posterPath = "/hero-vector.webp";

function playVideo(video: HTMLVideoElement) {
  if (!video.getAttribute("src")) video.src = videoPath;
  void video.play().catch(() => {});
}

export function LandingHeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const intent = useRef<"auto" | "play" | "pause">("auto");
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const stage = video.closest("[data-stage]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 599px)");
    let visible = false;

    const syncPlayback = () => {
      const wantsPlayback = intent.current === "play" || (intent.current === "auto" && !reducedMotion.matches);
      if (
        visible &&
        !stage?.hasAttribute("data-video-covered") &&
        !document.hidden &&
        navigator.onLine &&
        wantsPlayback &&
        !video.error
      )
        playVideo(video);
      else video.pause();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.15;
        syncPlayback();
      },
      { threshold: 0.15 },
    );
    observer.observe(video);
    const coverage = new MutationObserver(syncPlayback);
    if (stage) coverage.observe(stage, { attributes: true, attributeFilter: ["data-video-covered"] });
    reducedMotion.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    window.addEventListener("online", syncPlayback);
    return () => {
      observer.disconnect();
      coverage.disconnect();
      reducedMotion.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
      window.removeEventListener("online", syncPlayback);
      video.pause();
    };
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      intent.current = "play";
      playVideo(video);
    } else {
      intent.current = "pause";
      video.pause();
    }
  }

  const action = playing ? "Jeda video" : "Putar video";

  return (
    <section aria-label="Video petani di sawah" className="absolute inset-0">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#1e3829] bg-cover bg-center max-sm:[background-position:57%_center]"
        style={{ backgroundImage: `url(${posterPath})` }}
      >
        <video
          ref={videoRef}
          poster={posterPath}
          muted
          loop
          playsInline
          preload="none"
          className="absolute inset-0 size-full object-cover object-center data-[failed=true]:opacity-0 max-sm:object-[57%_center]"
          data-failed={failed}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setFailed(true)}
        />
      </div>
      <div aria-hidden="true" className={motion.heroContrast} />
      {!failed && (
        <div className={motion.videoControls}>
          <span className={motion.videoCaption}>Ilustrasi video</span>
          <button type="button" aria-label={action} className={motion.playback} onClick={togglePlayback}>
            {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
          </button>
        </div>
      )}
    </section>
  );
}
