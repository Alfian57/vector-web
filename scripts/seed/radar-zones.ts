import type { Crop, Finding, RadarDemoZone, severities } from "../../lib/domain";

type Fixture = {
  offsetMeters: readonly [east: number, north: number];
  previousOffsetMeters: readonly [east: number, north: number];
  severity: keyof typeof severities;
  zone: RadarDemoZone;
};

type Group = { firstKey: number; crop: Crop; finding: Finding; district: string; points: readonly Fixture[] };

// Illustrative map scenarios. Their direction and shape are independent of live weather.
export const demoRadarZoneGroups = [
  {
    firstKey: 505,
    crop: "corn",
    finding: "disease_common_rust",
    district: "32-15-20",
    points: [
      { offsetMeters: [-345, -170], previousOffsetMeters: [-400, 0], severity: "mild", zone: { shape: "circle" } },
      {
        offsetMeters: [-210, 145],
        previousOffsetMeters: [-200, 70],
        severity: "moderate",
        zone: { shape: "wide", towardDegrees: 300 },
      },
      {
        offsetMeters: [20, -25],
        previousOffsetMeters: [0, 0],
        severity: "severe",
        zone: { shape: "fan", towardDegrees: 165 },
      },
      {
        offsetMeters: [225, 190],
        previousOffsetMeters: [200, 80],
        severity: "moderate",
        zone: { shape: "narrow", towardDegrees: 65 },
      },
      {
        offsetMeters: [370, -110],
        previousOffsetMeters: [400, 0],
        severity: "mild",
        zone: { shape: "oval", towardDegrees: 130 },
      },
    ],
  },
  {
    firstKey: 529,
    crop: "chili",
    finding: "disease_powdery_mildew",
    district: "32-15-06",
    points: [
      {
        offsetMeters: [-260, 140],
        previousOffsetMeters: [-300, -120],
        severity: "mild",
        zone: { shape: "wide", towardDegrees: 310 },
      },
      {
        offsetMeters: [-80, -155],
        previousOffsetMeters: [-110, -50],
        severity: "moderate",
        zone: { shape: "fan", towardDegrees: 220 },
      },
      {
        offsetMeters: [85, 65],
        previousOffsetMeters: [80, 50],
        severity: "severe",
        zone: { shape: "narrow", towardDegrees: 25 },
      },
      { offsetMeters: [295, -75], previousOffsetMeters: [270, 160], severity: "moderate", zone: { shape: "circle" } },
    ],
  },
] as const satisfies readonly Group[];
