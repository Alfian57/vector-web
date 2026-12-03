import { z } from "zod";
import { districtPath, position, type Position } from "./domain";

const ringSchema = z.array(z.tuple([z.number(), z.number()])).min(4);
const boundariesSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z
    .array(
      z.object({
        geometry: z.object({
          type: z.literal("MultiPolygon"),
          coordinates: z.array(z.tuple([ringSchema], ringSchema)).min(1),
        }),
      }),
    )
    .min(1),
});

async function loadBoundaries() {
  const response = await fetch(districtPath, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error("District boundaries unavailable");
  return boundariesSchema.parse(await response.json());
}

let boundaries: ReturnType<typeof loadBoundaries> | undefined;

function pointInRing({ longitude, latitude }: Position, ring: z.infer<typeof ringSchema>) {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const [ax, ay] = ring[i - 1];
    const [bx, by] = ring[i];
    const dx = bx - ax;
    const dy = by - ay;
    const cross = dx * (latitude - ay) - dy * (longitude - ax);

    // Match the server's ST_Covers rule for points on a district boundary.
    if (
      Math.abs(cross) <= 1e-12 * (Math.abs(dx) + Math.abs(dy)) &&
      longitude >= Math.min(ax, bx) &&
      longitude <= Math.max(ax, bx) &&
      latitude >= Math.min(ay, by) &&
      latitude <= Math.max(ay, by)
    ) {
      return "boundary";
    }
    if ((ay > latitude) !== (by > latitude) && longitude < ax + ((latitude - ay) * dx) / dy) {
      inside = !inside;
    }
  }
  return inside ? "inside" : "outside";
}

export async function isInKarawang(point: Position) {
  if (!position.safeParse(point).success) return false;
  // The service worker already caches the same GeoJSON used to draw the map.
  boundaries ??= loadBoundaries().catch((error) => {
    boundaries = undefined;
    throw error;
  });
  const { features } = await boundaries;
  return features.some(({ geometry }) =>
    geometry.coordinates.some(
      ([outer, ...holes]) =>
        pointInRing(point, outer) !== "outside" && holes.every((hole) => pointInRing(point, hole) !== "inside"),
    ),
  );
}
