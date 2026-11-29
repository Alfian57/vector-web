import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { aiPredictionResponseSchema, maxPhotoBytes } from "../lib/domain";

const baseUrl = process.env.PLANT_AI_BENCH_URL?.trim();
let cookie = process.env.PLANT_AI_BENCH_COOKIE?.trim();
const email = process.env.PLANT_AI_BENCH_EMAIL?.trim();
const password = process.env.PLANT_AI_BENCH_PASSWORD;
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

async function signIn(url: URL) {
  if (cookie) return;
  if (!email || !password) {
    throw new Error(
      "Set PLANT_AI_BENCH_COOKIE, or PLANT_AI_BENCH_EMAIL and PLANT_AI_BENCH_PASSWORD for a short-lived test account.",
    );
  }
  const response = await fetch(new URL("/api/auth/sign-in/email", url), {
    method: "POST",
    headers: { origin: url.origin, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(`AI benchmark sign-in failed (${response.status}).`);
  cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
  if (!cookie) throw new Error("AI benchmark sign-in did not issue a session cookie.");
}

async function main() {
  if (!baseUrl) {
    throw new Error(
      "Set PLANT_AI_BENCH_URL and provide a short-lived session cookie or test account credentials.",
    );
  }
  positiveInteger("PLANT_AI_BENCH_ROUNDS", rounds, 10_000);
  positiveInteger("PLANT_AI_BENCH_CONCURRENCY", concurrency, 64);
  if (!Number.isInteger(warmupRounds) || warmupRounds < 0 || warmupRounds > 100) {
    throw new Error("PLANT_AI_BENCH_WARMUPS must be an integer between 0 and 100.");
  }
  const url = new URL("/api/ai/predict", baseUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Benchmark URL must use HTTP or HTTPS.");
  await signIn(url);
  const photo = imagePath
    ? await readFile(imagePath)
    : await sharp({
        create: { width: 512, height: 384, channels: 3, background: { r: 49, g: 118, b: 55 } },
      })
        .jpeg({ quality: 85 })
        .toBuffer();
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
  const output = {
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
      };
  const json = `${JSON.stringify(output, null, 2)}\n`;
  if (process.env.PLANT_AI_BENCH_OUT) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(process.env.PLANT_AI_BENCH_OUT), { recursive: true });
    await writeFile(process.env.PLANT_AI_BENCH_OUT, json);
  }
  process.stdout.write(json);
}

await main();
