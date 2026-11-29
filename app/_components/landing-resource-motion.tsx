"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function LandingResourceMotion({ children, className }: { children: ReactNode; className: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        target.toggleAttribute("data-art-visible", isIntersecting);
      }
    });
    const scenes = container.querySelectorAll("[data-art-scene]");
    scenes.forEach((scene) => observer.observe(scene));

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      for (const section of container.querySelectorAll<HTMLElement>("[data-resource-reveal]")) {
        if (section.getBoundingClientRect().top < window.innerHeight * 0.92) continue;
        const heading = section.querySelectorAll("[data-resource-heading] > *");
        const items = section.querySelectorAll("[data-resource-item]");
        const timeline = gsap.timeline({
          defaults: { duration: 0.68, ease: "power3.out" },
          scrollTrigger: { trigger: section, start: "top 91%", once: true },
        });
        timeline.from(heading, { y: 22, opacity: 0, stagger: 0.12 });
        if (items.length) timeline.from(items, { y: 23, opacity: 0, stagger: 0.14 }, 0.18);
      }
    });
    media.add("(min-width: 700px) and (prefers-reduced-motion: no-preference)", () => {
      const showcase = container.querySelector("[data-feature-depth]");
      const cta = container.querySelector("[data-cta-depth]");
      if (showcase) {
        gsap.fromTo(showcase, { "--depth": 1 }, {
          "--depth": -1,
          ease: "none",
          scrollTrigger: { trigger: showcase, start: "top bottom", end: "bottom top", scrub: true },
        });
      }
      if (cta) {
        gsap.fromTo(cta, { "--contour-offset": "14px" }, {
          "--contour-offset": "-8px",
          ease: "none",
          scrollTrigger: { trigger: cta, start: "top bottom", end: "bottom bottom", scrub: true },
        });
      }
    });

    return () => {
      observer.disconnect();
      scenes.forEach((scene) => scene.removeAttribute("data-art-visible"));
      media.revert();
    };
  }, []);

  return <div ref={root} className={className}>{children}</div>;
}
