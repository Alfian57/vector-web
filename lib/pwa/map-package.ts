import { districtPath, type MapPackage } from "../domain";
import type { OfflineMap } from "./storage";

export async function downloadOfflineMap(tiles: MapPackage): Promise<OfflineMap> {
  const [response, boundaries] = await Promise.all([fetch(tiles.url), fetch(districtPath)]);
  if (response.status !== 200 || !boundaries.ok) throw new Error("Map unavailable");
  const file = await response.blob();
  if (file.size !== tiles.bytes || (await file.slice(0, 7).text()) !== "PMTiles") throw new Error("Incomplete map");
  return { key: "karawang", url: tiles.url, version: tiles.version, bytes: tiles.bytes, file };
}
