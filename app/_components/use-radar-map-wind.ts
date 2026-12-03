"use client";

import { useEffect, useState } from "react";
import type { Weather } from "@/lib/domain";
import { radarWind, weatherMaxAge } from "@/lib/radar-wind";

export function useRadarMapWind(weather: Weather | null) {
  const [now, setNow] = useState<number>();
  const observedAt = weather?.observedAt;
  useEffect(() => {
    if (!observedAt) return;
    const sync = () => setNow(Date.now());
    const reference = Date.parse(observedAt);
    const start = window.setTimeout(sync, 0);
    const expiryDelay = reference + weatherMaxAge - Date.now();
    const expiry = expiryDelay > 0 ? window.setTimeout(sync, expiryDelay) : undefined;
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(expiry);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [observedAt]);
  return radarWind(weather, now ?? Number.NaN);
}
