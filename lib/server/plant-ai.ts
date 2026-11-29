import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import * as ort from "onnxruntime-node";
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

const imageSizeFallback = 256;
const evalResizeScale = 1.14;
const imagenetMean = [0.485, 0.456, 0.406] as const;
const imagenetStd = [0.229, 0.224, 0.225] as const;
const maxQueuedInferences = 4;
let inferenceRunning = false;
const inferenceQueue: Array<() => void> = [];
const labelMapsSchema = z.object({
  crops: z.tuple([z.literal("chili"), z.literal("corn"), z.literal("rice")]),
  img_size: z.number().int().min(32).max(1024).optional(),
  idx_to_cond: z.record(z.string(), z.array(modelConditionSchema)),
});

type PlantAiRuntime = {
  session: ort.InferenceSession;
  crops: Crop[];
  conditions: Record<Crop, string[]>;
  imageSize: number;
  modelVersion: string;
};

type PlantAiGlobals = typeof globalThis & { __vektorPlantAiRuntime?: Promise<PlantAiRuntime> };
const globals = globalThis as PlantAiGlobals;

function modelPath() {
  return resolve(
    /*turbopackIgnore: true*/ process.env.PLANT_AI_MODEL_PATH ||
      join(process.cwd(), "../vector-ai/checkpoints/plant_convnext_multihead.onnx"),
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

async function loadRuntime(): Promise<PlantAiRuntime> {
  const onnxPath = modelPath();
  const labelPath = labelMapsPath(onnxPath);
  const [labelsJson, modelVersion] = await Promise.all([
    readFile(/*turbopackIgnore: true*/ labelPath, "utf8").catch(() => {
      throw new RequestError(503, "Label model AI belum tersedia di server.");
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
  const session = await ort.InferenceSession.create(onnxPath, { executionProviders: ["cpu"] }).catch(() => {
    throw new RequestError(503, "Model AI belum dapat dimuat di server.");
  });
  const requiredOutputs = ["crop_logits", "chili_logits", "corn_logits", "rice_logits"];
  if (
    session.inputNames.length !== 1 ||
    session.inputNames[0] !== "image" ||
    session.outputNames.length !== requiredOutputs.length ||
    requiredOutputs.some((name) => !session.outputNames.includes(name))
  ) {
    throw new RequestError(503, "Bentuk keluaran model AI tidak didukung.");
  }
  return {
    session,
    crops: labels.data.crops,
    conditions,
    imageSize: labels.data.img_size ?? imageSizeFallback,
    modelVersion,
  };
}

function runtime() {
  globals.__vektorPlantAiRuntime ??= loadRuntime();
  return globals.__vektorPlantAiRuntime;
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

async function withInferenceSlot<T>(run: () => Promise<T>): Promise<T> {
  if (inferenceRunning && inferenceQueue.length >= maxQueuedInferences) {
    throw new RequestError(503, "Analisis AI sedang sibuk. Coba lagi sebentar lagi.");
  }
  if (inferenceRunning) await new Promise<void>((resolve) => inferenceQueue.push(resolve));
  inferenceRunning = true;
  try {
    return await run();
  } finally {
    const next = inferenceQueue.shift();
    if (next) next();
    else inferenceRunning = false;
  }
}

async function inferPlantImageNow(image: Buffer): Promise<AiPrediction> {
  const loaded = await runtime();
  const input = await preprocessPlantImage(image, loaded.imageSize);
  const inputTensor = new ort.Tensor("float32", input, [1, 3, loaded.imageSize, loaded.imageSize]);
  const result = await loaded.session.run({ [loaded.session.inputNames[0]]: inputTensor });
  const outputNames = ["crop_logits", "chili_logits", "corn_logits", "rice_logits"] as const;
  const outputs = outputNames.map((name) => result[name]);
  if (outputs.some((output) => !output || !(output.data instanceof Float32Array))) {
    throw new RequestError(503, "Keluaran model AI tidak dapat dibaca.");
  }
  const logits = outputs.map((output) => output.data as Float32Array);
  if (logits[0].length !== loaded.crops.length) {
    throw new RequestError(503, "Jumlah keluaran tanaman model AI tidak cocok dengan peta label.");
  }
  const cropProbabilities = softmax(logits[0]);
  const cropIndex = cropProbabilities.indexOf(Math.max(...cropProbabilities));
  const crop = loaded.crops[cropIndex];
  const cropIndexByName = { chili: 1, corn: 2, rice: 3 } as const;
  const classProbabilities = softmax(logits[cropIndexByName[crop]]);
  const conditionLabels = loaded.conditions[crop];
  if (classProbabilities.length !== conditionLabels.length) {
    throw new RequestError(503, "Jumlah keluaran kelas model AI tidak cocok dengan peta label.");
  }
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

export function inferPlantImage(image: Buffer): Promise<AiPrediction> {
  return withInferenceSlot(() => inferPlantImageNow(image));
}

export async function predictPlantImage(
  image: Buffer,
  accountId: string,
): Promise<{
  prediction: AiPrediction;
  proof: string;
}> {
  predictionSecret();
  const prediction = await inferPlantImage(image);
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
