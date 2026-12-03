import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { aiPredictionSchema } from "../../lib/domain";
import { imageSignals, rejectionReasons } from "../../lib/server/plant-ai-guard";
import { inferPlantImage, predictPlantImage, verifyPredictionProof } from "../../lib/server/plant-ai";

const ownerId = "plant-ai-test-owner";
const secret = "plant-ai-test-secret-that-is-at-least-32-characters";
let previousSecret: string | undefined;

async function image(format: "jpeg" | "png" | "webp", background: { r: number; g: number; b: number }) {
  void background;
  return sharp(join(process.cwd(), "public/education/thumbnails/chili-observation.webp"))[format]().toBuffer();
}

beforeAll(() => {
  previousSecret = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = secret;
});

afterAll(() => {
  if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
  else process.env.BETTER_AUTH_SECRET = previousSecret;
});

describe("ONNX plant AI runtime", () => {
  test("uses the repository model and label map matching their pinned manifest digests", async () => {
    const directory = join(process.cwd(), "models/plant-disease");
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8")) as {
      model: { file: string; sha256: string };
      centroids: { file: string; sha256: string };
      labels: { file: string; sha256: string };
    };
    for (const entry of [manifest.model, manifest.labels, manifest.centroids]) {
      const digest = createHash("sha256")
        .update(await readFile(join(directory, entry.file)))
        .digest("hex");
      expect(digest).toBe(entry.sha256);
    }
  }, 60_000);

  test("loads the model, returns finite crop and top-three condition scores for supported formats", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const photo = await image(format, { r: 41, g: 112, b: 57 });
      const prediction = await inferPlantImage(photo);
      expect(aiPredictionSchema.safeParse(prediction).success).toBe(true);
      expect(prediction.modelVersion).toMatch(/^[a-f0-9]{64}$/);
      expect(prediction.topConditions).toHaveLength(3);
      expect(prediction.topConditions[0]).toEqual(prediction.condition);
      expect(prediction.topConditions.map(({ confidence }) => confidence)).toEqual(
        [...prediction.topConditions.map(({ confidence }) => confidence)].sort((a, b) => b - a),
      );
      expect(prediction.crop.confidence).toBeGreaterThanOrEqual(0);
      expect(prediction.crop.confidence).toBeLessThanOrEqual(1);
      for (const condition of prediction.topConditions) {
        expect(Number.isFinite(condition.confidence)).toBe(true);
        expect(condition.confidence).toBeGreaterThanOrEqual(0);
        expect(condition.confidence).toBeLessThanOrEqual(1);
      }
    }
  }, 60_000);

  test("signs proof for the exact owner and image, and rejects tampering or oversized proof", async () => {
    const photo = await image("jpeg", { r: 80, g: 145, b: 46 });
    const { prediction, proof } = await predictPlantImage(photo, ownerId);

    expect(verifyPredictionProof(proof, photo, ownerId)).toEqual(prediction);
    expect(verifyPredictionProof(proof, photo, "another-owner")).toBeNull();
    expect(verifyPredictionProof(proof, Buffer.concat([photo, Buffer.from("changed")]), ownerId)).toBeNull();
    const [payload, signature] = proof.split(".");
    const replacement = signature.startsWith("A") ? "B" : "A";
    expect(verifyPredictionProof(`${payload}.${replacement}${signature.slice(1)}`, photo, ownerId)).toBeNull();
    expect(verifyPredictionProof("x".repeat(8_193), photo, ownerId)).toBeNull();
  }, 60_000);

  test("rejects flat and transparent images without issuing a proof", async () => {
    const flat = await sharp({ create: { width: 384, height: 320, channels: 3, background: "#328030" } })
      .jpeg()
      .toBuffer();
    const transparent = await sharp({
      create: { width: 384, height: 320, channels: 4, background: { r: 30, g: 100, b: 30, alpha: 0 } },
    })
      .png()
      .toBuffer();
    for (const photo of [flat, transparent]) {
      await expect(predictPlantImage(photo, ownerId)).rejects.toMatchObject({
        status: 422,
        message: expect.stringContaining("tidak terdeteksi"),
      });
    }
  }, 60_000);

  test("detects transparency in grayscale PNG images", async () => {
    const gray = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 80, g: 80, b: 80, alpha: 0 } },
    })
      .greyscale()
      .png()
      .toBuffer();
    expect((await imageSignals(gray, 32)).transparent).toBe(true);
  });

  test("checks confidence, visual detail, and feature similarity thresholds", () => {
    const centroids = new Float32Array(768).fill(0);
    centroids[0] = 1;
    const features = new Float32Array(768).fill(0);
    features[0] = 1;
    const logits = new Float32Array([4, 1]);
    const base = { transparent: false, spatialStd: 8, edgeDetail: 1.2 };
    expect(rejectionReasons(base, [0.9, 0.1], logits, [0.9, 0.1], features, centroids)).toEqual([]);
    expect(
      rejectionReasons(
        { ...base, spatialStd: 7.99, transparent: true },
        [0.9, 0.1],
        logits,
        [0.9, 0.1],
        features,
        centroids,
      ),
    ).toEqual(expect.arrayContaining(["low_visual_detail", "transparent_graphic"]));
    expect(
      rejectionReasons({ ...base, edgeDetail: 12.1 }, [0.9, 0.1], logits, [0.9, 0.1], features, centroids),
    ).toContain("excessive_noise_texture");
    expect(rejectionReasons(base, [0.5, 0.5], new Float32Array([1, 0]), [0.5, 0.5], features, centroids)).toEqual(
      expect.arrayContaining(["high_condition_uncertainty", "low_condition_signal"]),
    );
    expect(rejectionReasons(base, [0.1, 0.1], logits, [0.9, 0.1], features, centroids)).toContain(
      "low_joint_confidence",
    );
    features[0] = 0;
    features[1] = 1;
    expect(rejectionReasons(base, [0.9, 0.1], logits, [0.9, 0.1], features, centroids)).toContain(
      "low_feature_similarity",
    );
  });

  test("rejects corrupt and unsupported image bytes", async () => {
    for (const photo of [Buffer.from("not-an-image"), Buffer.from("<svg></svg>")]) {
      await expect(inferPlantImage(photo)).rejects.toMatchObject({ status: 422 });
    }
  }, 60_000);
});
