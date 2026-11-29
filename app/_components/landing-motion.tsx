"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { animateLandingHero } from "./landing-hero-parallax";
import styles from "../landing-motion.module.css";

type Scene = { section: HTMLElement; stage: HTMLElement; top: number; distance: number; progress: number };

export function LandingMotion({ children }: { children: ReactNode }) {
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const navbar = page.querySelector<HTMLElement>("[data-landing-navbar]");
    const hero = page.querySelector<HTMLElement>("[data-hero]");
    const heroStage = hero?.querySelector<HTMLElement>("[data-stage]");
    const divider = page.querySelector<HTMLElement>("[data-organic-divider]");
    const about = page.querySelector<HTMLElement>("#tentang");
    if (!navbar || !hero || !heroStage) return;

    const preference = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 600px)");
    const scenes: Scene[] = [];
    for (const section of page.querySelectorAll<HTMLElement>("[data-scene]:not([data-hero])")) {
      const stage = section.querySelector<HTMLElement>("[data-stage]");
      if (stage) scenes.push({ section, stage, top: 0, distance: 0, progress: -1 });
    }
    const links = Array.from(page.querySelectorAll<HTMLAnchorElement>("[data-landing-link]")).flatMap((link) => {
      const target = document.getElementById(link.hash.slice(1));
      return target ? [{ link, target, top: 0 }] : [];
    });
    const seen = new WeakSet<Element>();
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio < 0.15) continue;
          entry.target.setAttribute("data-visible", "");
          reveal.unobserve(entry.target);
        }
      },
      { threshold: 0.15 },
    );

    function observeReveals() {
      if (!page) return;
      for (const element of page.querySelectorAll("[data-reveal], [data-reveal-group]")) {
        if (seen.has(element)) continue;
        seen.add(element);
        reveal.observe(element);
      }
    }

    let frame = 0;
    let geometryDirty = true;
    let headerHeight = 0;
    let navWhiteAt = Infinity;
    let navDarkInkAt = Infinity;
    let viewportHeight = 0;
    let activeLink: HTMLAnchorElement | undefined;
    let pendingScroll: number | undefined;
    let restorationReady = false;

    function draw() {
      frame = 0;
      if (!page || !navbar || !hero || !heroStage) return;
      if (restorationReady && pendingScroll !== undefined) {
        const maximum = document.documentElement.scrollHeight - window.innerHeight;
        if (maximum >= pendingScroll) {
          const position = pendingScroll;
          pendingScroll = undefined;
          window.scrollTo({ top: position, left: 0, behavior: "instant" });
          geometryDirty = true;
        }
      }
      const scroll = window.scrollY;
      if (geometryDirty) {
        geometryDirty = false;
        headerHeight = navbar.offsetHeight;
        if (about) {
          const anchorGap = Number.parseFloat(getComputedStyle(page).getPropertyValue("--landing-anchor-gap"));
          navWhiteAt = about.getBoundingClientRect().top + scroll - headerHeight - anchorGap;
        }
        const dividerBounds = preference.matches ? divider?.getBoundingClientRect() : undefined;
        const lightBackdrop = dividerBounds
          ? dividerBounds.top + dividerBounds.height * 0.78
          : hero.getBoundingClientRect().bottom;
        navDarkInkAt = lightBackdrop + scroll - headerHeight / 2;
        navWhiteAt = Math.min(navWhiteAt, lightBackdrop + scroll - headerHeight);
        viewportHeight = window.innerHeight;
        for (const scene of scenes) {
          const bounds = scene.section.getBoundingClientRect();
          scene.top = bounds.top + scroll;
          scene.distance = Math.max(0, bounds.height - scene.stage.offsetHeight);
        }
        for (const item of links) item.top = item.target.getBoundingClientRect().top + scroll;
        links.sort((first, second) => first.top - second.top);
        page.style.setProperty("--landing-nav-height", `${headerHeight}px`);
      }

      const whiteNavbar = scroll >= navWhiteAt - 1;
      page.toggleAttribute("data-nav-light", whiteNavbar);
      page.toggleAttribute("data-nav-dark", whiteNavbar || scroll >= navDarkInkAt);
      const current = links.findLast((item) => item.top <= scroll + Math.max(headerHeight + 32, viewportHeight * 0.32));
      if (current?.link !== activeLink) {
        activeLink?.removeAttribute("aria-current");
        activeLink = current?.link;
        activeLink?.setAttribute("aria-current", "location");
      }

      if (preference.matches) {
        for (const scene of scenes) {
          const progress = scene.distance > 0 ? Math.min(1, Math.max(0, (scroll - scene.top) / scene.distance)) : 1;
          if (progress === scene.progress) continue;
          scene.progress = progress;
          scene.stage.style.setProperty("--scene", progress.toFixed(4));
        }
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const remeasure = () => {
      geometryDirty = true;
      schedule();
    };
    let stopHeroAnimation: (() => void) | undefined;
    const syncPreference = () => {
      if (!preference.matches) {
        stopHeroAnimation?.();
        stopHeroAnimation = undefined;
      }
      page.toggleAttribute("data-motion-ready", preference.matches);
      if (preference.matches) {
        stopHeroAnimation ??= animateLandingHero(hero, heroStage, divider);
      } else {
        for (const scene of scenes) {
          scene.progress = -1;
          scene.stage.style.removeProperty("--scene");
        }
      }
      remeasure();
    };
    const resize = new ResizeObserver(remeasure);
    const addedContent = new MutationObserver(observeReveals);
    observeReveals();
    addedContent.observe(page, { childList: true, subtree: true });
    resize.observe(page);
    resize.observe(navbar);
    syncPreference();

    let hashFrame = 0;
    let mounted = true;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const scrollKey = () => `vector:landing-scroll:${location.pathname}${location.search}${location.hash}`;
    const saveScroll = () => {
      try {
        sessionStorage.setItem(scrollKey(), String(window.scrollY));
      } catch {
        // Native restoration remains available when browser storage is disabled.
      }
    };
    if (navigation?.type === "reload") {
      try {
        const saved = sessionStorage.getItem(scrollKey());
        const position = saved === null ? NaN : Number(saved);
        if (Number.isFinite(position) && position >= 0) pendingScroll = position;
      } catch {
        // Keep the browser's position if storage cannot be read.
      }
    }
    if (pendingScroll !== undefined) {
      // ResizeObserver retries when streamed content makes the saved position reachable.
      void document.fonts.ready.then(() => {
        if (!mounted) return;
        restorationReady = true;
        remeasure();
      });
    } else if (location.hash && navigation?.type !== "back_forward") {
      hashFrame = requestAnimationFrame(() => {
        document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
        schedule();
      });
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
    window.addEventListener("pagehide", saveScroll);
    const cancelRestoration = () => { pendingScroll = undefined; };
    const restoreCancelEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const event of restoreCancelEvents) window.addEventListener(event, cancelRestoration, { passive: true });
    preference.addEventListener("change", syncPreference);
    return () => {
      mounted = false;
      stopHeroAnimation?.();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      window.removeEventListener("pagehide", saveScroll);
      for (const event of restoreCancelEvents) window.removeEventListener(event, cancelRestoration);
      preference.removeEventListener("change", syncPreference);
      resize.disconnect();
      addedContent.disconnect();
      reveal.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(hashFrame);
    };
  }, []);

  return (
    <div ref={pageRef} className={styles.page}>
      {children}
    </div>
  );
}
