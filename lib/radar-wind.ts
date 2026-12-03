import type { Crop, Finding, Weather } from "./domain";

export const windMonitoringFindings = [
  { crop: "corn", finding: "disease_common_rust" },
  { crop: "chili", finding: "disease_powdery_mildew" },
] as const satisfies readonly { crop: Crop; finding: Finding }[];

export const weatherMaxAge = 45 * 60_000;
export const nearbySearchMeters = 1_000;

const windPoints = ["utara", "timur laut", "timur", "tenggara", "selatan", "barat daya", "barat", "barat laut"];

export function normalizeBearing(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

export function windCardinal(degrees: number) {
  return windPoints[Math.round(normalizeBearing(degrees) / 45) % windPoints.length];
}

export type RadarWind =
  | { kind: "directional"; towardDegrees: number; observedAt: string }
  | { kind: "calm" | "stale"; observedAt: string }
  | { kind: "unavailable" };

export function radarWind(weather: Weather | null, now: number): RadarWind {
  if (!weather) return { kind: "unavailable" };
  const { observedAt, windSpeed, windDirection } = weather;
  const age = now - Date.parse(observedAt);
  if (!Number.isFinite(age) || age < 0 || !Number.isFinite(windSpeed) || windSpeed < 0) return { kind: "unavailable" };
  if (age >= weatherMaxAge) return { kind: "stale", observedAt };
  if (windSpeed === 0) return { kind: "calm", observedAt };
  if (!Number.isFinite(windDirection) || windDirection < 0 || windDirection > 360) return { kind: "unavailable" };
  return { kind: "directional", towardDegrees: normalizeBearing(windDirection + 180), observedAt };
}
