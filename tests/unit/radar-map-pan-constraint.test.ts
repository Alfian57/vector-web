import { describe, expect, test } from "bun:test";
import { LngLat, MercatorCoordinate } from "maplibre-gl";
import { constrainRadarViewport, type RadarTileCoverage } from "../../app/_components/radar-map-pan-constraint";

const coverage: RadarTileCoverage = { bounds: [106.9599999, -6.64, 107.76, -5.85], minzoom: 0, maxzoom: 13 };
const desktop = { left: -208, right: 380, top: -159, bottom: 159 };
const mobile = { left: -183, right: 183, top: -170, bottom: 170 };
const initial = new LngLat(107.363706, -6.26557987);
const minimum = 8.243041409219325;

describe("radar viewport pan constraints", () => {
  test("keeps the filled overview in place when part of its canvas is hidden", () => {
    const result = constrainRadarViewport(initial, minimum, coverage, desktop, minimum, 22);
    expect(result.center.lng).toBeCloseTo(initial.lng, 8);
    expect(result.center.lat).toBeCloseTo(initial.lat, 8);
    expect(result.zoom).toBe(minimum);
  });

  for (const [name, footprint] of Object.entries({ desktop, mobile })) {
    for (const zoom of [minimum, 10, 16]) {
      test(`${name} stays within available tiles when panned past each edge at zoom ${zoom}`, () => {
        for (const [longitude, latitude] of [
          [105, -6.3],
          [109, -6.3],
          [107.4, -4],
          [107.4, -9],
        ]) {
          const result = constrainRadarViewport(
            new LngLat(longitude, latitude),
            zoom,
            coverage,
            footprint,
            minimum,
            22,
          );
          const center = MercatorCoordinate.fromLngLat(result.center);
          const scale = 512 * 2 ** result.zoom;
          const tiles = 2 ** Math.min(13, Math.floor(result.zoom));
          const west = (coverage.bounds[0] + 180) / 360;
          const east = (coverage.bounds[2] + 180) / 360;
          const north = MercatorCoordinate.fromLngLat([0, coverage.bounds[3]]).y;
          const south = MercatorCoordinate.fromLngLat([0, coverage.bounds[1]]).y;
          expect(center.x + footprint.left / scale).toBeGreaterThanOrEqual(Math.floor(west * tiles) / tiles);
          expect(center.x + footprint.right / scale).toBeLessThanOrEqual(Math.ceil(east * tiles) / tiles);
          expect(center.y + footprint.top / scale).toBeGreaterThanOrEqual(Math.floor(north * tiles) / tiles);
          expect(center.y + footprint.bottom / scale).toBeLessThanOrEqual(Math.ceil(south * tiles) / tiles);
        }
      });
    }
  }

  test("allows movement within coverage after zooming in and retains the zoom-out limit", () => {
    const moved = new LngLat(107.5, -6.3);
    const result = constrainRadarViewport(moved, 12, coverage, desktop, minimum, 22);
    expect(result.center.lng).toBeCloseTo(moved.lng, 8);
    expect(result.center.lat).toBeCloseTo(moved.lat, 8);
    expect(result.zoom).toBe(12);
    expect(constrainRadarViewport(initial, 2, coverage, desktop, minimum, 22).zoom).toBe(minimum);
  });
});
