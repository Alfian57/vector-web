import type { GeoJSON } from "geojson";
import type { RadarPoint } from "@/lib/domain";

export const radarPointsSource = "vektor-radar-points";
export const radarPointLayer = "vektor-radar-point";
export const radarPointColor = "#742b24";
export const noRadarPoints: readonly RadarPoint[] = [];

export function radarMonitoringRing(point: RadarPoint, towardDegrees?: number): [number, number][] {
  if (!point.windObservations) return [];
  const { longitude, latitude, radiusMeters, demoZone } = point;
  const toRadians = Math.PI / 180;
  const lat = latitude * toRadians;
  const lng = longitude * toRadians;
  const heading = demoZone ? (demoZone.shape === "circle" ? undefined : demoZone.towardDegrees) : towardDegrees;
  const axis = (heading ?? 0) * toRadians;
  function coordinate(along: number, across: number): [number, number] {
    const distance = Math.hypot(along, across) / 6_371_008.8;
    const bearing = axis + Math.atan2(across, along);
    const nextLat = Math.asin(
      Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(bearing),
    );
    const nextLng =
      lng +
      Math.atan2(
        Math.sin(bearing) * Math.sin(distance) * Math.cos(lat),
        Math.cos(distance) - Math.sin(lat) * Math.sin(nextLat),
      );
    return [nextLng / toRadians, nextLat / toRadians];
  }

  if (demoZone?.shape === "fan") {
    const center: [number, number] = [longitude, latitude];
    const arc = Array.from({ length: 19 }, (_, index) => {
      const angle = (index * 5 - 45) * toRadians;
      return coordinate(radiusMeters * Math.cos(angle), radiusMeters * Math.sin(angle));
    });
    return [center, ...arc, center];
  }

  const directional = heading !== undefined;
  // The live oval reaches R downwind and R/3 in the opposite direction.
  const alongRadius = directional ? (2 * radiusMeters) / 3 : radiusMeters;
  const width = demoZone?.shape === "wide" ? 0.76 : demoZone?.shape === "narrow" ? 0.25 : 0.5;
  const acrossRadius = directional ? radiusMeters * width : radiusMeters;
  const offset = directional ? radiusMeters / 3 : 0;
  const segments = 48;
  const ring = Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * 2 * Math.PI;
    return coordinate(offset + alongRadius * Math.cos(angle), acrossRadius * Math.sin(angle));
  });
  ring.push(ring[0]);
  return ring;
}

export function radarPointExtent(point: RadarPoint): [number, number][] {
  const ring = radarMonitoringRing(point);
  return ring.length ? ring : [[point.longitude, point.latitude]];
}

export function radarPointFeatures(points: readonly RadarPoint[], towardDegrees?: number): GeoJSON {
  return {
    type: "FeatureCollection",
    features: points.flatMap((point): GeoJSON.Feature[] => {
      const ring = radarMonitoringRing(point, towardDegrees);
      const marker: GeoJSON.Feature = {
        type: "Feature",
        properties: { id: point.id },
        geometry: { type: "Point", coordinates: [point.longitude, point.latitude] },
      };
      if (!ring.length) return [marker];
      return [
        {
          type: "Feature",
          properties: {},
          geometry: { type: "Polygon", coordinates: [ring] },
        },
        marker,
      ];
    }),
  };
}
