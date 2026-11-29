"use client";

import { useEffect } from "react";
import type { LngLatBounds, Map } from "maplibre-gl";
import { districtsSource } from "./radar-style";
import { whenStyleReady } from "./radar-map-style-sync";

export function useRadarMapZoomLimit({
  map,
  enabled,
  ready,
}: {
  map: { current: Map | null };
  enabled: boolean | undefined;
  ready: boolean;
}) {
  useEffect(() => {
    if (!enabled || !map.current) return;
    const instance = map.current;
    const originalMinZoom = instance.getMinZoom();
    let current = true;
    let removed = false;
    let overviewBounds: LngLatBounds | undefined;
    const onRemove = () => {
      removed = true;
    };

    const updateLimit = () => {
      if (!overviewBounds) return;
      const zoom = instance.cameraForBounds(overviewBounds, { padding: 18 })?.zoom;
      if (zoom === undefined || !Number.isFinite(zoom)) return;
      const minimum = Math.max(originalMinZoom, zoom);
      if (Math.abs(instance.getMinZoom() - minimum) < 0.000001) return;
      instance.setMinZoom(minimum);
      if (Math.abs(instance.getZoom() - minimum) < 0.000001) instance.setZoom(minimum);
      // Refresh the native zoom buttons even when the camera did not move.
      instance.fire("move");
    };

    const stop = whenStyleReady(instance, districtsSource, (source) => {
      void source
        .getBounds()
        .then((bounds) => {
          if (!current || bounds.isEmpty()) return;
          overviewBounds = bounds;
          updateLimit();
        })
        .catch(() => {
          // Keep the existing map controls when the boundaries are unavailable.
        });
    });
    instance.on("resize", updateLimit);
    instance.on("remove", onRemove);
    return () => {
      current = false;
      stop();
      instance.off("resize", updateLimit);
      instance.off("remove", onRemove);
      if (!removed) {
        instance.setMinZoom(originalMinZoom);
        instance.fire("move");
      }
    };
  }, [map, enabled, ready]);
}
