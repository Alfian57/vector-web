"use client";

import { useEffect } from "react";
import { MercatorCoordinate, type Map, type VectorTileSource } from "maplibre-gl";
import { localSource } from "./radar-style";
import {
  constrainRadarViewport,
  type RadarTileCoverage,
  type RadarViewportFootprint,
} from "./radar-map-pan-constraint";

export function useRadarMapPanLimit({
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
    let coverage: RadarTileCoverage | undefined;
    let footprint: RadarViewportFootprint | undefined;
    let source: VectorTileSource | undefined;
    let removed = false;
    const onRemove = () => {
      removed = true;
    };

    const updateViewport = () => {
      const element = instance.getContainer();
      const frame = element.parentElement;
      if (!frame || !coverage) return;
      const canvasRect = element.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      if (!canvasRect.width || !canvasRect.height) return;
      const center = MercatorCoordinate.fromLngLat(instance.getCenter());
      const worldSize = 512 * 2 ** instance.getZoom();
      const left = Math.max(0, frameRect.left - canvasRect.left);
      const right = Math.min(canvasRect.width, frameRect.right - canvasRect.left);
      const top = Math.max(0, frameRect.top - canvasRect.top);
      const bottom = Math.min(canvasRect.height, frameRect.bottom - canvasRect.top);
      const corners = [
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
      ].map(([x, y]) => MercatorCoordinate.fromLngLat(instance.unproject([x, y])));
      footprint = {
        left: Math.min(...corners.map((point) => (point.x - center.x) * worldSize)),
        right: Math.max(...corners.map((point) => (point.x - center.x) * worldSize)),
        top: Math.min(...corners.map((point) => (point.y - center.y) * worldSize)),
        bottom: Math.max(...corners.map((point) => (point.y - center.y) * worldSize)),
      };
      const activeCoverage = coverage;
      const activeFootprint = footprint;
      // Constrain before rendering each camera update, without snapping back after a drag.
      instance.setTransformConstrain((center, zoom) =>
        constrainRadarViewport(
          center,
          zoom,
          activeCoverage,
          activeFootprint,
          instance.getMinZoom(),
          instance.getMaxZoom(),
        ),
      );
      instance.fire("move");
    };

    const readCoverage = () => {
      const next = instance.getSource<VectorTileSource>(localSource);
      if (
        !next ||
        next.type !== "vector" ||
        next === source ||
        next.bounds?.length !== 4 ||
        !next.bounds.every(Number.isFinite) ||
        next.bounds[0] >= next.bounds[2] ||
        next.bounds[1] >= next.bounds[3] ||
        !Number.isFinite(next.minzoom) ||
        !Number.isFinite(next.maxzoom)
      )
        return;
      source = next;
      coverage = { bounds: [...next.bounds], minzoom: next.minzoom, maxzoom: next.maxzoom };
      updateViewport();
    };
    instance.on("sourcedata", readCoverage);
    instance.on("styledata", readCoverage);
    instance.on("resize", updateViewport);
    instance.on("rotate", updateViewport);
    instance.on("pitch", updateViewport);
    instance.on("remove", onRemove);
    readCoverage();
    return () => {
      instance.off("sourcedata", readCoverage);
      instance.off("styledata", readCoverage);
      instance.off("resize", updateViewport);
      instance.off("rotate", updateViewport);
      instance.off("pitch", updateViewport);
      instance.off("remove", onRemove);
      if (!removed) instance.setTransformConstrain(null);
    };
  }, [map, enabled, ready]);
}
