"use client";

import { useEffect, useRef } from "react";

const formatNumber = new Intl.NumberFormat("id-ID");

export function LandingHarvestNumber({ value }: { value: number }) {
  const numberRef = useRef<HTMLSpanElement>(null);
  const formatted = formatNumber.format(value);

  useEffect(() => {
    const number = numberRef.current;
    if (!number?.firstChild) return;
    const text = number.firstChild;

    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;

    let frame = 0;
    let startedAt: number | undefined;
    text.nodeValue = "0";

    function count(now: number) {
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / 1800);
      // Update the existing text node without triggering landing reveal observers.
      text.nodeValue = formatNumber.format(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(count);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
        observer.disconnect();
        frame = requestAnimationFrame(count);
      },
      { threshold: 0.5 },
    );
    observer.observe(number);

    const finish = () => {
      if (!preference.matches) return;
      observer.disconnect();
      cancelAnimationFrame(frame);
      text.nodeValue = formatted;
    };
    preference.addEventListener("change", finish);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      preference.removeEventListener("change", finish);
    };
  }, [formatted, value]);

  return (
    <span ref={numberRef} aria-live="off">
      {formatted}
    </span>
  );
}
