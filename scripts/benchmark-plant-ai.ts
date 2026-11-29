import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { maxPhotoBytes } from "../lib/domain";
import { inferPlantImage } from "../lib/server/plant-ai";

const imagePath = process.argv[2];
const rounds = Number(process.env.PLANT_AI_BENCH_ROUNDS ?? "30");
const concurrency = Number(process.env.PLANT_AI_BENCH_CONCURRENCY ?? "1");
const warmupRounds = Number(process.env.PLANT_AI_BENCH_WARMUPS ?? "2");

function requirePositiveInteger(name: string, value: number, max: number) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}.`);
  }
}

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)] ?? 0;
}

async function fixtureImage() {
  return sharp({
    create: { width: 512, height: 384, channels: 3, background: { r: 49, g: 118, b: 55 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function main() {
  requirePositiveInteger("PLANT_AI_BENCH_ROUNDS", rounds, 10_000);
  requirePositiveInteger("PLANT_AI_BENCH_CONCURRENCY", concurrency, 64);
  if (!Number.isInteger(warmupRounds) || warmupRounds < 0 || warmupRounds > 100) {
    throw new Error("PLANT_AI_BENCH_WARMUPS must be an integer between 0 and 100.");
  }
  const image = imagePath ? await readFile(imagePath) : await fixtureImage();
  if (image.byteLength > maxPhotoBytes) throw new Error("Input benchmark melebihi batas produksi 1,5 MB.");
  const coldStart = performance.now();
  const coldPrediction = await inferPlantImage(image);
  const coldStartMs = performance.now() - coldStart;
  for (let round = 0; round < warmupRounds; round++) await inferPlantImage(image);

  const before = process.memoryUsage();
  const durations: number[] = [];
  for (let completed = 0; completed < rounds; completed += concurrency) {
    const batchSize = Math.min(concurrency, rounds - completed);
    const results = await Promise.all(
      Array.from({ length: batchSize }, async () => {
        const startedAt = performance.now();
        const prediction = await inferPlantImage(image);
        return { prediction, elapsedMs: performance.now() - startedAt };
      }),
    );
    for (const { prediction, elapsedMs } of results) {
      if (prediction.modelVersion !== coldPrediction.modelVersion)
        throw new Error("Model hash changed during benchmark.");
      durations.push(elapsedMs);
    }
  }
  const after = process.memoryUsage();
  const result = {
    mode: "in-process-onnx",
    note: "Measures model preprocessing and inference, excluding Next.js HTTP, authentication, network, and multipart overhead.",
    modelVersion: coldPrediction.modelVersion,
    rounds,
    concurrency,
    warmups: warmupRounds,
    input: imagePath ? "provided-image" : "synthetic-512x384-jpeg",
    coldStartMs,
    meanMs: durations.reduce((sum, value) => sum + value, 0) / durations.length,
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    p99Ms: percentile(durations, 0.99),
    memoryBytes: {
      rssBefore: before.rss,
      rssAfter: after.rss,
      rssDelta: after.rss - before.rss,
      heapUsedBefore: before.heapUsed,
      heapUsedAfter: after.heapUsed,
      externalBefore: before.external,
      externalAfter: after.external,
    },
  };
  const json = `${JSON.stringify(result, null, 2)}\n`;
  if (process.env.PLANT_AI_BENCH_OUT) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(process.env.PLANT_AI_BENCH_OUT), { recursive: true });
    await writeFile(process.env.PLANT_AI_BENCH_OUT, json);
  }
  process.stdout.write(json);
}

await main();
