import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import {
  aiPredictionSchema,
  conditionIdsByCrop,
  isFindingForCrop,
  modelConditionSchema,
  type AiPrediction,
  type Crop,
} from "@/lib/domain";
import { RequestError } from "./http";
import { startPlantAiInference } from "./plant-ai-inference";
import { imageSignals, PlantImageRejected, rejectionReasons } from "./plant-ai-guard";

const imageSizeFallback = 256;
const evalResizeScale = 1.14;
const imagenetMean = [0.485, 0.456, 0.406] as const;
const imagenetStd = [0.229, 0.224, 0.225] as const;
const maxQueuedInferences = 4;
const labelMapsSchema = z.object({
  crops: z.tuple([z.literal("chili"), z.literal("corn"), z.literal("rice")]),
  img_size: z.number().int().min(32).max(1024).optional(),
  idx_to_cond: z.record(z.string(), z.array(modelConditionSchema)),
});

type PlantAiRuntime = {
  runInference: Awaited<ReturnType<typeof startPlantAiInference>>;
  crops: Crop[];
  conditions: Record<Crop, string[]>;
  imageSize: number;
  modelVersion: string;
  centroids: Float32Array;
};

type PlantAiState = {
  runtime?: Promise<PlantAiRuntime>;
  running: boolean;
  queue: Array<() => void>;
};
type PlantAiGlobals = typeof globalThis & { __vektorPlantAiWorkerState?: PlantAiState };
const globals = globalThis as PlantAiGlobals;
const inference: PlantAiState = (globals.__vektorPlantAiWorkerState ??= { running: false, queue: [] });

function modelPath() {
  return resolve(
    /*turbopackIgnore: true*/ process.env.PLANT_AI_MODEL_PATH ||
      join(process.cwd(), "models/plant-disease/plant_convnext_multihead.onnx"),
  );
}

function labelMapsPath(path: string) {
  return resolve(
    /*turbopackIgnore: true*/ process.env.PLANT_AI_LABEL_MAPS_PATH || join(dirname(path), "label_maps.json"),
  );
}

async function checksum(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function loadRuntime(invalidate: () => void): Promise<PlantAiRuntime> {
  const onnxPath = modelPath();
  const labelPath = labelMapsPath(onnxPath);
  const [labelsJson, centroidBytes, manifestJson, modelVersion] = await Promise.all([
    readFile(/*turbopackIgnore: true*/ labelPath, "utf8").catch(() => {
      throw new RequestError(503, "Label model AI belum tersedia di server.");
    }),
    readFile(/*turbopackIgnore: true*/ join(dirname(onnxPath), "feature_centroids.f32")).catch(() => {
      throw new RequestError(503, "Centroid model AI belum tersedia di server.");
    }),
    readFile(/*turbopackIgnore: true*/ join(dirname(onnxPath), "manifest.json"), "utf8").catch(() => {
      throw new RequestError(503, "Manifest model AI belum tersedia di server.");
    }),
    checksum(onnxPath).catch(() => {
      throw new RequestError(503, "Model AI belum tersedia di server.");
    }),
  ]);
  let labelsData: unknown;
  try {
    labelsData = JSON.parse(labelsJson) as unknown;
  } catch {
    throw new RequestError(503, "Pemetaan kelas model AI tidak valid.");
  }
  const labels = labelMapsSchema.safeParse(labelsData);
  if (!labels.success) throw new RequestError(503, "Pemetaan kelas model AI tidak valid.");
  const conditions = {} as Record<Crop, string[]>;
  for (const crop of labels.data.crops) {
    const found = labels.data.idx_to_cond[crop];
    const expected = conditionIdsByCrop[crop] as readonly string[];
    if (!found || found.length !== expected.length || found.some((condition, index) => condition !== expected[index])) {
      throw new RequestError(503, "Pemetaan kelas tidak cocok dengan model AI.");
    }
    conditions[crop] = found;
  }
  let centroidHash: string | undefined;
  try {
    const manifest: unknown = JSON.parse(manifestJson);
    centroidHash = z.object({ centroids: z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/) }) }).parse(manifest)
      .centroids.sha256;
  } catch {
    throw new RequestError(503, "Manifest model AI tidak valid.");
  }
  if (createHash("sha256").update(centroidBytes).digest("hex") !== centroidHash)
    throw new RequestError(503, "Centroid model AI tidak valid.");
  if (centroidBytes.length !== 119 * 768 * 4) throw new RequestError(503, "Centroid model AI tidak valid.");
  const centroids = Float32Array.from({ length: 119 * 768 }, (_, i) => centroidBytes.readFloatLE(i * 4));
  if (!centroids.every(Number.isFinite)) throw new RequestError(503, "Centroid model AI tidak valid.");
  return {
    centroids,
    runInference: await startPlantAiInference(onnxPath, invalidate),
    crops: labels.data.crops,
    conditions,
    imageSize: labels.data.img_size ?? imageSizeFallback,
    modelVersion,
  };
}

function runtime() {
  if (inference.runtime) return inference.runtime;
  function invalidate() {
    if (inference.runtime === loading) inference.runtime = undefined;
  }
  const loading = loadRuntime(invalidate).catch((error: unknown) => {
    invalidate();
    throw error;
  });
  inference.runtime = loading;
  return loading;
}

function roundEven(value: number) {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

export async function preprocessPlantImage(image: Buffer, imageSize = imageSizeFallback) {
  const source = sharp(image, { limitInputPixels: 20_000_000 });
  const metadata = await source.metadata().catch(() => null);
  if (!metadata || !metadata.width || !metadata.height || !["jpeg", "png", "webp"].includes(metadata.format ?? "")) {
    throw new RequestError(422, "Gunakan foto JPEG, PNG, atau WebP.");
  }
  const swapsDimensions = [5, 6, 7, 8].includes(metadata.orientation ?? 0);
  const width = swapsDimensions ? metadata.height : metadata.width;
  const height = swapsDimensions ? metadata.width : metadata.height;
  const resize = roundEven(imageSize * evalResizeScale);
  const resizedWidth = width < height ? resize : Math.floor((resize * width) / height);
  const resizedHeight = width < height ? Math.floor((resize * height) / width) : resize;
  const left = roundEven((resizedWidth - imageSize) / 2);
  const top = roundEven((resizedHeight - imageSize) / 2);
  const { data, info } = await sharp(image, { limitInputPixels: 20_000_000 })
    .rotate()
    .toColourspace("srgb")
    .resize(resizedWidth, resizedHeight, { fit: "fill", kernel: "linear" })
    .extract({ left, top, width: imageSize, height: imageSize })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new RequestError(422, "Foto tidak dapat diproses.");
    });
  if (info.channels !== 3 || data.length !== imageSize * imageSize * 3) {
    throw new RequestError(422, "Foto tidak dapat diproses.");
  }
  const plane = imageSize * imageSize;
  const tensor = new Float32Array(3 * plane);
  for (let pixel = 0; pixel < plane; pixel++) {
    for (let channel = 0; channel < 3; channel++) {
      tensor[channel * plane + pixel] =
        (data[pixel * 3 + channel] / 255 - imagenetMean[channel]) / imagenetStd[channel];
    }
  }
  return tensor;
}

function softmax(values: Float32Array) {
  const maximum = Math.max(...values);
  const exponents = Array.from(values, (value) => Math.exp(value - maximum));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  return exponents.map((value) => value / total);
}

function confidence(value: number) {
  return Math.round(value * 10_000) / 10_000;
}

function conditionCategory(label: string): AiPrediction["condition"]["category"] {
  if (label === "healthy") return "healthy";
  if (label.startsWith("pest_")) return "pest";
  if (label.startsWith("disease_")) return "disease";
  if (label.startsWith("deficiency_")) return "deficiency";
  if (label.startsWith("stress_")) return "stress";
  return "other";
}

function cancelledInference() {
  return new RequestError(503, "Analisis AI dibatalkan. Coba lagi.");
}

async function withInferenceSlot<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw cancelledInference();
  if (inference.running && inference.queue.length >= maxQueuedInferences) {
    throw new RequestError(503, "Analisis AI sedang sibuk. Coba lagi sebentar lagi.");
  }
  if (inference.running) {
    await new Promise<void>((resolve, reject) => {
      function resume() {
        signal?.removeEventListener("abort", cancel);
        resolve();
      }
      function cancel() {
        const index = inference.queue.indexOf(resume);
        if (index >= 0) inference.queue.splice(index, 1);
        reject(cancelledInference());
      }
      inference.queue.push(resume);
      signal?.addEventListener("abort", cancel, { once: true });
    });
  }
  inference.running = true;
  try {
    if (signal?.aborted) throw cancelledInference();
    return await run();
  } finally {
    const next = inference.queue.shift();
    if (next) next();
    else inference.running = false;
  }
}

async function inferPlantImageNow(image: Buffer, signal?: AbortSignal): Promise<AiPrediction> {
  const loaded = await runtime();
  if (signal?.aborted) throw cancelledInference();
  const [input, signals] = await Promise.all([
    preprocessPlantImage(image, loaded.imageSize),
    imageSignals(image, loaded.imageSize),
  ]);
  if (signal?.aborted) throw cancelledInference();
  const logits = await loaded.runInference(input, loaded.imageSize);
  if (signal?.aborted) throw cancelledInference();
  if (logits[0].length !== loaded.crops.length) {
    throw new RequestError(503, "Jumlah keluaran tanaman model AI tidak cocok dengan peta label.");
  }
  const cropProbabilities = softmax(logits[0]);
  const cropIndex = cropProbabilities.indexOf(Math.max(...cropProbabilities));
  const crop = loaded.crops[cropIndex];
  const cropIndexByName = { chili: 1, corn: 2, rice: 3 } as const;
  const classProbabilities = softmax(logits[cropIndexByName[crop]]);
  if (logits[4].length !== 768) throw new RequestError(503, "Fitur model AI tidak valid.");
  const conditionLabels = loaded.conditions[crop];
  if (classProbabilities.length !== conditionLabels.length) {
    throw new RequestError(503, "Jumlah keluaran kelas model AI tidak cocok dengan peta label.");
  }
  if (
    rejectionReasons(
      signals,
      cropProbabilities,
      logits[cropIndexByName[crop]],
      classProbabilities,
      logits[4],
      loaded.centroids,
    ).length
  )
    throw new PlantImageRejected();
  const topIndexes = Array.from(classProbabilities.keys())
    .sort((first, second) => classProbabilities[second] - classProbabilities[first])
    .slice(0, 3);
  const topConditions = topIndexes.map((index) => ({
    label: conditionLabels[index],
    category: conditionCategory(conditionLabels[index]),
    confidence: confidence(classProbabilities[index]),
  }));
  const prediction = aiPredictionSchema.parse({
    modelVersion: loaded.modelVersion,
    crop: { label: crop, confidence: confidence(cropProbabilities[cropIndex]) },
    condition: topConditions[0],
    topConditions,
  });
  return prediction;
}

export function inferPlantImage(image: Buffer, signal?: AbortSignal): Promise<AiPrediction> {
  return withInferenceSlot(() => inferPlantImageNow(image, signal), signal);
}

export async function predictPlantImage(
  image: Buffer,
  accountId: string,
  signal?: AbortSignal,
): Promise<{
  prediction: AiPrediction;
  proof: string;
}> {
  predictionSecret();
  const prediction = await inferPlantImage(image, signal);
  const proof = signPrediction(image, prediction, accountId);
  return { prediction, proof };
}

function predictionSecret() {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) throw new RequestError(503, "Kunci verifikasi AI belum dikonfigurasi.");
  return secret;
}

function imageDigest(image: Buffer) {
  return createHash("sha256").update(image).digest("hex");
}

function signPrediction(image: Buffer, prediction: AiPrediction, accountId: string) {
  const payload = Buffer.from(JSON.stringify({ accountId, imageDigest: imageDigest(image), prediction })).toString(
    "base64url",
  );
  const signature = createHmac("sha256", predictionSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

const proofPayloadSchema = z.object({
  accountId: z.string().min(1),
  imageDigest: z.string().regex(/^[a-f0-9]{64}$/),
  prediction: aiPredictionSchema,
});

export function verifyPredictionProof(proof: string, image: Buffer, accountId: string) {
  if (proof.length > 8_192) return null;
  const [payload, signature, extra] = proof.split(".");
  if (!payload || !signature || extra) return null;
  let secret: string;
  try {
    secret = predictionSecret();
  } catch {
    return null;
  }
  const expected = createHmac("sha256", secret).update(payload).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }
  const decoded = proofPayloadSchema.safeParse(parsed);
  if (
    !decoded.success ||
    decoded.data.accountId !== accountId ||
    decoded.data.imageDigest !== imageDigest(image) ||
    !isFindingForCrop(decoded.data.prediction.crop.label, decoded.data.prediction.condition.label)
  ) {
    return null;
  }
  return decoded.data.prediction;
}
