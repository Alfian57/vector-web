import { readFile } from "node:fs/promises";
import { aiPredictionResponseSchema, maxPhotoBytes } from "../lib/domain";

const baseUrl = process.env.PLANT_AI_BENCH_URL?.trim();
const cookie = process.env.PLANT_AI_BENCH_COOKIE?.trim();
const imagePath = process.env.PLANT_AI_BENCH_IMAGE?.trim();
const rounds = Number(process.env.PLANT_AI_BENCH_ROUNDS ?? "30");
const concurrency = Number(process.env.PLANT_AI_BENCH_CONCURRENCY ?? "1");
const warmupRounds = Number(process.env.PLANT_AI_BENCH_WARMUPS ?? "2");

function positiveInteger(name: string, value: number, max: number) {
  if (!Number.isInteger(value) || value < 1 || value > max)
    throw new Error(`${name} must be an integer between 1 and ${max}.`);
}

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)] ?? 0;
}

async function sendImage(url: URL, photo: Buffer) {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(photo)], { type: "image/jpeg" }), "benchmark.jpg");
  const startedAt = performance.now();
  const response = await fetch(url, {
    method: "POST",
    headers: { cookie: cookie!, origin: url.origin },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const elapsedMs = performance.now() - startedAt;
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      value && typeof value === "object" && "message" in value && typeof value.message === "string"
        ? value.message
        : "Request failed";
    throw new Error(`AI benchmark request failed (${response.status}): ${message}`);
  }
  const parsed = aiPredictionResponseSchema.safeParse(value);
  if (!parsed.success) throw new Error("AI benchmark received an invalid prediction response.");
  return { elapsedMs, modelVersion: parsed.data.modelVersion };
}

async function main() {
  if (!baseUrl || !cookie || !imagePath) {
    throw new Error(
      "Set PLANT_AI_BENCH_URL, PLANT_AI_BENCH_COOKIE (short-lived test account), and PLANT_AI_BENCH_IMAGE.",
    );
  }
  positiveInteger("PLANT_AI_BENCH_ROUNDS", rounds, 10_000);
  positiveInteger("PLANT_AI_BENCH_CONCURRENCY", concurrency, 64);
  if (!Number.isInteger(warmupRounds) || warmupRounds < 0 || warmupRounds > 100) {
    throw new Error("PLANT_AI_BENCH_WARMUPS must be an integer between 0 and 100.");
  }
  const url = new URL("/api/ai/predict", baseUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Benchmark URL must use HTTP or HTTPS.");
  const photo = await readFile(imagePath);
  if (photo.byteLength > maxPhotoBytes) throw new Error("Input benchmark melebihi batas produksi 1,5 MB.");

  const first = await sendImage(url, photo);
  for (let index = 0; index < warmupRounds; index++) await sendImage(url, photo);
  const before = process.memoryUsage();
  const durations = [first.elapsedMs];
  for (let completed = 1; completed < rounds; completed += concurrency) {
    const batchSize = Math.min(concurrency, rounds - completed);
    const results = await Promise.all(Array.from({ length: batchSize }, () => sendImage(url, photo)));
    for (const result of results) {
      if (result.modelVersion !== first.modelVersion) throw new Error("Model hash changed during benchmark.");
      durations.push(result.elapsedMs);
    }
  }
  const after = process.memoryUsage();
  process.stdout.write(
    `${JSON.stringify(
      {
        mode: "http-api",
        endpoint: url.origin + url.pathname,
        note: "Includes HTTP, multipart, authentication, preprocessing, and inference; excludes network distance outside this client.",
        modelVersion: first.modelVersion,
        rounds,
        concurrency,
        warmups: warmupRounds,
        firstRequestMs: first.elapsedMs,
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
        },
      },
      null,
      2,
    )}\n`,
  );
}

await main();
