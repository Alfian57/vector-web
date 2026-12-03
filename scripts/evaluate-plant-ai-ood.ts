import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, relative, resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { cropIds, maxPhotoBytes, type Crop } from "../lib/domain";
import { inferPlantImage } from "../lib/server/plant-ai";
import { PlantImageRejected } from "../lib/server/plant-ai-guard";

const inputRoot = process.env.PLANT_AI_OOD_DATA_DIR?.trim();
const highConfidence = Number(process.env.PLANT_AI_OOD_HIGH_CONFIDENCE ?? "0.75");
const outputPath = process.env.PLANT_AI_OOD_OUT?.trim();
const supportedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);

async function collectImages(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.filter((entry) => entry.isDirectory()).map((entry) => collectImages(resolve(directory, entry.name))),
  );
  const files = entries
    .filter((entry) => entry.isFile() && supportedExtensions.has(extname(entry.name).toLowerCase()))
    .map((entry) => resolve(directory, entry.name));
  return [...files, ...nested.flat()].sort((first, second) => first.localeCompare(second));
}

function quantiles(values: number[]) {
  const sorted = [...values].sort((first, second) => first - second);
  const at = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)] ?? 0;
  return { p50: at(0.5), p90: at(0.9), p95: at(0.95), p99: at(0.99) };
}

async function main() {
  if (!inputRoot) throw new Error("Set PLANT_AI_OOD_DATA_DIR to a directory of out-of-domain photos.");
  if (!Number.isFinite(highConfidence) || highConfidence < 0 || highConfidence > 1) {
    throw new Error("PLANT_AI_OOD_HIGH_CONFIDENCE must be between 0 and 1.");
  }
  const root = resolve(inputRoot);
  const images = await collectImages(root);
  if (!images.length) throw new Error("No JPEG, PNG, or WebP images found in the OOD directory.");
  const rows: Array<{ crop: Crop; cropConfidence: number; conditionConfidence: number; elapsedMs: number }> = [];
  const modelPath = resolve(process.env.PLANT_AI_MODEL_PATH ?? "models/plant-disease/plant_convnext_multihead.onnx");
  const modelVersion = createHash("sha256")
    .update(await readFile(modelPath))
    .digest("hex");
  let rejected = 0;
  for (const [index, path] of images.entries()) {
    const image = await readFile(path);
    if (image.byteLength > maxPhotoBytes)
      throw new Error(`Photo exceeds the 1.5 MB production limit: ${relative(root, path)}`);
    const startedAt = performance.now();
    const prediction = await inferPlantImage(image).catch((error: unknown) => {
      if (error instanceof PlantImageRejected) {
        rejected++;
        return null;
      }
      throw error;
    });
    if (!prediction) continue;
    const elapsedMs = performance.now() - startedAt;
    if (modelVersion && modelVersion !== prediction.modelVersion)
      throw new Error("Model hash changed during OOD evaluation.");
    rows.push({
      crop: prediction.crop.label,
      cropConfidence: prediction.crop.confidence,
      conditionConfidence: prediction.condition.confidence,
      elapsedMs,
    });
    if ((index + 1) % 100 === 0 || index + 1 === images.length)
      console.error(`Evaluated ${index + 1}/${images.length}`);
  }
  const countAtOrAbove = (values: number[]) => values.filter((value) => value >= highConfidence).length;
  const cropCounts = Object.fromEntries(cropIds.map((crop) => [crop, rows.filter((row) => row.crop === crop).length]));
  const result = {
    modelVersion,
    inputRoot: relative(process.cwd(), root) || ".",
    samples: images.length,
    rejected,
    accepted: rows.length,
    confidenceThresholdForReview: highConfidence,
    note: "Scores describe accepted images only; rejections are counted separately. This is not an accuracy measurement.",
    predictedCropCounts: cropCounts,
    cropConfidence: {
      mean: rows.reduce((sum, row) => sum + row.cropConfidence, 0) / (rows.length || 1),
      quantiles: quantiles(rows.map((row) => row.cropConfidence)),
      atOrAboveThreshold: countAtOrAbove(rows.map((row) => row.cropConfidence)),
    },
    conditionConfidence: {
      mean: rows.reduce((sum, row) => sum + row.conditionConfidence, 0) / (rows.length || 1),
      quantiles: quantiles(rows.map((row) => row.conditionConfidence)),
      atOrAboveThreshold: countAtOrAbove(rows.map((row) => row.conditionConfidence)),
    },
    latencyMs: quantiles(rows.map((row) => row.elapsedMs)),
  };
  const serialized = `${JSON.stringify(result, null, 2)}\n`;
  if (outputPath) {
    const target = resolve(outputPath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, serialized, "utf8");
    console.error(`Wrote OOD score report to ${relative(process.cwd(), target) || target}`);
  } else {
    process.stdout.write(serialized);
  }
}

await main();
