import { expect, test } from "bun:test";
import { radarMonitoringRing, radarPointFeatures } from "../../app/_components/radar-points";
import type { RadarPoint, Weather } from "../../lib/domain";
import { radarWind, weatherMaxAge, windCardinal } from "../../lib/radar-wind";

const weather: Weather = {
  observedAt: "2026-12-02T12:00:00.000Z",
  fetchedAt: "2026-12-02T12:03:00.000Z",
  windSpeed: 10,
  windDirection: 90,
  humidity: 80,
};
const observedAt = Date.parse(weather.observedAt);
const point: RadarPoint = {
  id: "f2dd2def-2336-4c5c-ae1e-0000000001f9",
  longitude: 107.4,
  latitude: -6.3,
  districtId: "32-15-20",
  districtName: "Tempuran",
  crop: "corn",
  finding: "disease_common_rust",
  severity: "moderate",
  radiusMeters: 300,
  windObservations: { nearbyCount: 0, farthestMeters: null },
};

test("uses the destination bearing of fresh regional wind", () => {
  const eastWind = radarWind(weather, observedAt + 1);
  const westWind = radarWind({ ...weather, windDirection: 270 }, observedAt + 1);
  expect(eastWind).toMatchObject({ kind: "directional", towardDegrees: 270 });
  expect(westWind).toMatchObject({ kind: "directional", towardDegrees: 90 });
  expect(radarWind({ ...weather, windDirection: 180 }, observedAt)).toMatchObject({ towardDegrees: 0 });
  expect(windCardinal(270)).toBe("barat");
});

test("withholds direction when weather is unavailable, future dated, stale, or calm", () => {
  expect(radarWind(null, observedAt)).toEqual({ kind: "unavailable" });
  expect(radarWind(weather, observedAt - 1)).toEqual({ kind: "unavailable" });
  expect(radarWind(weather, observedAt + weatherMaxAge - 1).kind).toBe("directional");
  expect(radarWind(weather, observedAt + weatherMaxAge).kind).toBe("stale");
  expect(radarWind({ ...weather, windSpeed: 0 }, observedAt).kind).toBe("calm");
});

test("rotates an asymmetric zone and keeps the fallback circle centered", () => {
  const west = radarMonitoringRing(point, 270);
  const east = radarMonitoringRing(point, 90);
  const offsets = (ring: [number, number][]) => ring.map(([lng]) => lng - point.longitude);
  const westLongitudes = offsets(west);
  const eastLongitudes = offsets(east);
  expect(west.at(0)).toEqual(west.at(-1));
  expect(Math.max(...westLongitudes)).toBeGreaterThan(0);
  expect(-Math.min(...westLongitudes) / Math.max(...westLongitudes)).toBeCloseTo(3);
  expect(Math.max(...eastLongitudes) / -Math.min(...eastLongitudes)).toBeCloseTo(3);

  const circle = radarMonitoringRing(point);
  const centered = offsets(circle);
  expect(circle.at(0)).toEqual(circle.at(-1));
  expect(Math.max(...centered) / -Math.min(...centered)).toBeCloseTo(1);
  expect(Math.max(...eastLongitudes) / Math.max(...centered)).toBeCloseTo(1);
  expect(radarPointFeatures([{ ...point, windObservations: undefined }], 270)).toMatchObject({
    type: "FeatureCollection",
    features: [{ geometry: { type: "Point" } }],
  });
});
