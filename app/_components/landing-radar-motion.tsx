"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./landing-radar.module.css";

const markerRevealStart = 0.225;
const markerRevealDuration = 0.085;
const markerRevealStagger = 0.035;

export function LandingRadarMotion({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const stage = section?.querySelector<HTMLElement>("[data-radar-stage]");
    if (!section || !stage) return;

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    const observer = new IntersectionObserver(
      ([entry]) => stage.toggleAttribute("data-radar-in-view", entry.intersectionRatio >= 0.15),
      { threshold: 0.15 },
    );
    observer.observe(stage);

    media.add(
      {
        wide: "(min-width: 1100px)",
        tablet: "(min-width: 760px) and (max-width: 1099px)",
        mobile: "(max-width: 759px)",
        animate: "(min-height: 620px) and (prefers-reduced-motion: no-preference)",
      },
      ({ conditions }) => {
        if (!conditions?.animate) return;
        const { wide, mobile } = conditions;
        section.setAttribute("data-radar-motion", "");

        const select = gsap.utils.selector(stage);
        const intro = select("[data-radar-intro]");
        const rig = select("[data-radar-rig]");
        const platform = select("[data-radar-platform]");
        const scan = select("[data-radar-scan]");
        const map = select("[data-radar-map]");
        const depth = select("[data-radar-depth]");
        const markers = select("[data-radar-marker]");
        const cards = select("[data-radar-card]");
        const label = select("[data-radar-label]");
        const signalsStart = markerRevealStart + markerRevealDuration + (markers.length - 1) * markerRevealStagger;
        const syncSignals = (trigger: ScrollTrigger) =>
          stage.toggleAttribute("data-radar-signals", trigger.progress >= signalsStart);

        const timeline = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: section,
            start: () => "top " + getComputedStyle(stage).top,
            end: () => "+=" + (section.offsetHeight - stage.offsetHeight),
            scrub: true,
            invalidateOnRefresh: true,
            onUpdate: syncSignals,
            onRefresh: syncSignals,
          },
        });

        timeline
          .fromTo(select("[data-radar-progress]"), { scaleX: 0.02 }, { scaleX: 1, duration: 1 }, 0)
          .fromTo(select("[data-radar-backdrop]"), { y: 0 }, { y: -11, duration: 1 }, 0)
          .fromTo(select("[data-radar-topography]"), { y: 0 }, { y: mobile ? -13 : -26, duration: 1 }, 0)
          .fromTo(
            rig,
            {
              x: () => (mobile ? 0 : stage.clientWidth * (wide ? 0.18 : 0.2)),
              y: mobile ? 48 : 4,
              scale: mobile ? 0.76 : 0.72,
            },
            {
              x: 0,
              y: mobile ? -39 : -20,
              scale: 1,
              duration: 0.43,
              ease: "sine.inOut",
            },
            0.17,
          )
          .fromTo(
            platform,
            { y: mobile ? 0 : -24, scale: mobile ? 1.02 : 0.99 },
            { y: -5, scale: 1, duration: 0.43, ease: "sine.inOut" },
            0.17,
          )
          .fromTo(
            map,
            {
              y: 0,
              rotateX: 8,
              rotateZ: 0,
              transformPerspective: 1100,
            },
            {
              y: mobile ? -8 : -18,
              rotateX: 13,
              rotateZ: -2,
              duration: 0.43,
              ease: "sine.inOut",
            },
            0.17,
          )
          .fromTo(depth, { y: -4 }, { y: 0, duration: 0.26 }, 0.23)
          .fromTo(
            intro,
            { opacity: 1, y: 0 },
            {
              opacity: 0,
              y: mobile ? -12 : -23,
              duration: 0.222,
              stagger: 0.009,
            },
            0.2,
          )
          .set(intro, { pointerEvents: "none" }, 0.45)
          .fromTo(label, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.17 }, 0.31)
          .fromTo(scan, { opacity: 0.55 }, { opacity: 0.84, duration: 1 }, 0)
          .fromTo(
            markers,
            {
              autoAlpha: 0,
              scale: 0.62,
              transformOrigin: "50% 50%",
            },
            {
              autoAlpha: 1,
              scale: 1,
              duration: markerRevealDuration,
              stagger: markerRevealStagger,
            },
            markerRevealStart,
          );

        const cardOffsets = [
          { x: -33, y: 18, duration: 0.14, drift: -6 },
          { x: 32, y: -15, duration: 0.14, drift: -10 },
          { x: 37, y: 21, duration: 0.15, drift: -14 },
        ];
        if (mobile) {
          timeline.fromTo(
            select("[data-radar-caption]"),
            { y: 0 },
            { y: () => (stage.clientWidth < 360 ? -94 : -73), duration: 0.22 },
            0.37,
          );
        }

        cards.forEach((card, index) => {
          const { x, y, duration, drift } = cardOffsets[index];
          timeline.fromTo(
            card,
            {
              autoAlpha: 0,
              x: mobile ? 0 : x,
              y: mobile ? 12 + index * 6 : y,
              scale: 0.92,
            },
            {
              autoAlpha: 1,
              x: 0,
              y: 0,
              scale: 1,
              duration,
            },
            0.36 + index * 0.021,
          );
          if (!mobile) timeline.to(card, { y: drift, duration: 0.38, ease: "sine.inOut" }, 0.62);
        });
        timeline.to(
          rig,
          { y: mobile ? -49 : -36, scale: mobile ? 1.005 : 1.025, duration: 0.34, ease: "sine.inOut" },
          0.66,
        );

        let frame = 0;
        const resize = new ResizeObserver(() => {
          if (frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            timeline.scrollTrigger?.refresh();
          });
        });
        resize.observe(document.body);
        resize.observe(stage);

        return () => {
          resize.disconnect();
          cancelAnimationFrame(frame);
          stage.removeAttribute("data-radar-signals");
          section.removeAttribute("data-radar-motion");
        };
      },
      section,
    );

    return () => {
      observer.disconnect();
      stage.removeAttribute("data-radar-in-view");
      media.revert();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="radar-karawang"
      tabIndex={-1}
      className={styles.section}
      aria-labelledby="showcase-heading"
    >
      {children}
    </section>
  );
}
