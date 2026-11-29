import { MercatorCoordinate, type LngLat } from "maplibre-gl";

export type RadarTileCoverage = {
  bounds: [number, number, number, number];
  minzoom: number;
  maxzoom: number;
};
export type RadarViewportFootprint = { left: number; right: number; top: number; bottom: number };

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

export function constrainRadarViewport(
  center: LngLat,
  zoom: number,
  coverage: RadarTileCoverage,
  footprint: RadarViewportFootprint,
  minimumZoom: number,
  maximumZoom: number,
) {
  const [west, south, east, north] = coverage.bounds;
  const northWest = MercatorCoordinate.fromLngLat([west, north]);
  const southEast = MercatorCoordinate.fromLngLat([east, south]);
  const point = MercatorCoordinate.fromLngLat(center);
  let nextZoom = clamp(zoom, minimumZoom, maximumZoom);

  // Vector tiles cover whole cells, including the cells crossing the archive's bounds.
  // Recalculate at each canonical zoom so a close-up cannot pan into missing tiles.
  for (let attempt = 0; attempt < 4; attempt++) {
    const tiles = 2 ** clamp(Math.floor(nextZoom), coverage.minzoom, coverage.maxzoom);
    const left = Math.floor(northWest.x * tiles) / tiles;
    const right = Math.ceil(southEast.x * tiles) / tiles;
    const top = Math.floor(northWest.y * tiles) / tiles;
    const bottom = Math.ceil(southEast.y * tiles) / tiles;
    const needed = Math.log2(
      Math.max(
        (footprint.right - footprint.left + 2) / (right - left),
        (footprint.bottom - footprint.top + 2) / (bottom - top),
      ) / 512,
    );
    if (needed > nextZoom + 0.000001 && nextZoom < maximumZoom) {
      nextZoom = Math.min(needed, maximumZoom);
      continue;
    }
    const worldSize = 512 * 2 ** nextZoom;
    return {
      center: new MercatorCoordinate(
        clamp(point.x, left + (1 - footprint.left) / worldSize, right - (footprint.right + 1) / worldSize),
        clamp(point.y, top + (1 - footprint.top) / worldSize, bottom - (footprint.bottom + 1) / worldSize),
      ).toLngLat(),
      zoom: nextZoom,
    };
  }
  return { center, zoom: nextZoom };
}
