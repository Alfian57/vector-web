import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import sharp from "sharp";
import { aiPredictionResponseSchema, maxPhotoBytes } from "../../lib/domain";
import { db } from "../../lib/server/db";
import { createWhatsAppAccount, districtOffsetPoint, TestSession } from "./helpers/test-kit";

type TestAccount = { id: string };

async function encodedImage(format: "jpeg" | "png" | "webp", background = { r: 54, g: 120, b: 50 }) {
  return sharp("public/education/thumbnails/chili-observation.webp")
    .modulate({ brightness: 0.95 + background.r / 1000 })
    [format]()
    .toBuffer();
}

function predict(session: TestSession, image?: Buffer, name = "daun.jpg", mimeType = "image/jpeg") {
  const form = new FormData();
  if (image) form.set("file", new Blob([new Uint8Array(image)], { type: mimeType }), name);
  return session.request("/api/ai/predict", { method: "POST", body: form });
}

async function submitReportWithProof(
  session: TestSession,
  ownerId: string,
  photo: Buffer,
  proof: string,
  finding = "unknown",
) {
  const point = await districtOffsetPoint("32-15-13");
  const form = new FormData();
  form.set(
    "report",
    JSON.stringify({
      id: randomUUID(),
      observedAt: new Date(Date.now() - 5_000).toISOString(),
      longitude: point.longitude,
      latitude: point.latitude,
      crop: "rice",
      finding,
      notes: "Uji prediksi AI",
    }),
  );
  form.set("photo", new Blob([new Uint8Array(photo)], { type: "image/jpeg" }), "daun.jpg");
  form.set("aiProof", proof);
  const response = await session.request("/api/reports", {
    method: "POST",
    headers: { "x-vektor-account": ownerId },
    body: form,
  });
  return { response, point };
}

describe("plant AI API and report proof", () => {
  let farmer: TestSession;
  let otherFarmer: TestSession;
  let officer: TestSession;
  let farmerAccount: TestAccount;
  let otherFarmerAccount: TestAccount;

  beforeAll(async () => {
    farmer = new TestSession();
    otherFarmer = new TestSession();
    officer = new TestSession();
    farmerAccount = await createWhatsAppAccount(farmer, { name: "Petani AI" });
    otherFarmerAccount = await createWhatsAppAccount(otherFarmer, { name: "Petani AI lain" });
    await createWhatsAppAccount(officer, { name: "PPL AI", role: "officer" });
  });

  afterAll(async () => {
    await db().$disconnect();
  });

  test("protects the endpoint and validates file presence, format, and upload limits", async () => {
    const visitor = new TestSession();
    expect((await predict(visitor, await encodedImage("jpeg"))).status).toBe(401);
    expect((await predict(officer, await encodedImage("jpeg"))).status).toBe(403);
    expect((await predict(farmer)).status).toBe(422);
    expect((await predict(farmer, Buffer.from("not-an-image"))).status).toBe(422);
    expect((await predict(farmer, Buffer.alloc(maxPhotoBytes + 1))).status).toBe(422);
    expect((await predict(farmer, Buffer.alloc(maxPhotoBytes + 25_000))).status).toBe(413);

    const duplicateFiles = new FormData();
    const validImage = await encodedImage("jpeg");
    duplicateFiles.set("file", new Blob([new Uint8Array(validImage)], { type: "image/jpeg" }), "first.jpg");
    duplicateFiles.append("file", new Blob([new Uint8Array(validImage)], { type: "image/jpeg" }), "second.jpg");
    expect((await farmer.request("/api/ai/predict", { method: "POST", body: duplicateFiles })).status).toBe(422);

    const json = await farmer.postJson("/api/ai/predict", { file: "not multipart" });
    expect(json.status).toBe(422);
  });

  test("rejects a flat image without a prediction or proof", async () => {
    const flat = await sharp({ create: { width: 384, height: 320, channels: 3, background: "#328030" } })
      .jpeg()
      .toBuffer();
    const response = await predict(farmer, flat);
    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.message).toContain("tidak terdeteksi");
    expect(body.proof).toBeUndefined();
  }, 60_000);

  test("runs JPEG, PNG, and WebP through ONNX and returns an ordered, versioned prediction with proof", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const image = await encodedImage(format);
      const response = await predict(farmer, image, `daun.${format}`, `image/${format}`);
      expect(response.status, await response.clone().text()).toBe(200);
      const prediction = aiPredictionResponseSchema.parse(await response.json());
      expect(prediction.modelVersion).toMatch(/^[a-f0-9]{64}$/);
      expect(prediction.proof.length).toBeGreaterThan(0);
      expect(prediction.topConditions).toHaveLength(3);
      expect(prediction.topConditions[0].label).toBe(prediction.condition.label);
      expect(prediction.topConditions.map(({ confidence }) => confidence)).toEqual(
        [...prediction.topConditions.map(({ confidence }) => confidence)].sort((a, b) => b - a),
      );
    }
  }, 60_000);

  test("handles parallel inferences without mixing model versions or response payloads", async () => {
    const photo = await encodedImage("jpeg", { r: 35, g: 107, b: 71 });
    const responses = await Promise.all(Array.from({ length: 4 }, () => predict(farmer, photo)));
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    const results = await Promise.all(responses.map((response) => response.json()));
    const parsed = results.map((result) => aiPredictionResponseSchema.parse(result));
    expect(new Set(parsed.map(({ modelVersion }) => modelVersion)).size).toBe(1);
    expect(parsed.every(({ proof, topConditions }) => proof.length > 0 && topConditions.length === 3)).toBe(true);
  }, 60_000);

  test("stores only a valid owner-photo proof and keeps the PPL decision separate", async () => {
    const photo = await encodedImage("jpeg", { r: 66, g: 135, b: 43 });
    const predictedResponse = await predict(farmer, photo);
    expect(predictedResponse.status).toBe(200);
    const { proof, ...prediction } = aiPredictionResponseSchema.parse(await predictedResponse.json());

    const { response: savedResponse } = await submitReportWithProof(farmer, farmerAccount.id, photo, proof);
    expect(savedResponse.status, await savedResponse.clone().text()).toBe(201);
    const { id: reportId } = (await savedResponse.json()) as { id: string };
    const saved = await db().report.findUniqueOrThrow({
      where: { id: reportId },
      select: { crop: true, finding: true, aiPrediction: true, status: true },
    });
    expect(saved).toEqual({ crop: "rice", finding: "unknown", aiPrediction: prediction, status: "pending" });

    const otherOwner = await submitReportWithProof(otherFarmer, otherFarmerAccount.id, photo, proof);
    expect(otherOwner.response.status).toBe(201);
    const otherReport = await db().report.findUniqueOrThrow({
      where: { id: ((await otherOwner.response.json()) as { id: string }).id },
    });
    expect(otherReport.aiPrediction).toBeNull();

    const changedPhoto = await encodedImage("jpeg", { r: 202, g: 42, b: 77 });
    const photoReplay = await submitReportWithProof(farmer, farmerAccount.id, changedPhoto, proof);
    expect(photoReplay.response.status).toBe(201);
    const replayedReport = await db().report.findUniqueOrThrow({
      where: { id: ((await photoReplay.response.json()) as { id: string }).id },
    });
    expect(replayedReport.aiPrediction).toBeNull();

    const signatureOffset = proof.indexOf(".") + 1;
    const proofSignature = proof.slice(signatureOffset);
    const tamperedProof = `${proof.slice(0, signatureOffset)}${
      proofSignature.startsWith("A") ? "B" : "A"
    }${proofSignature.slice(1)}`;
    const tampered = await submitReportWithProof(farmer, farmerAccount.id, photo, tamperedProof);
    expect(tampered.response.status).toBe(201);
    const tamperedReport = await db().report.findUniqueOrThrow({
      where: { id: ((await tampered.response.json()) as { id: string }).id },
    });
    expect(tamperedReport.aiPrediction).toBeNull();

    const finalCrop = "corn";
    const finalFinding = "disease_common_rust";
    const review = await officer.patchJson(`/api/reports/${reportId}/review`, {
      status: "verified",
      crop: finalCrop,
      finding: finalFinding,
      severity: "moderate",
      note: "Diperiksa PPL",
    });
    expect(review.status, await review.clone().text()).toBe(200);
    const reviewed = await db().report.findUniqueOrThrow({ where: { id: reportId } });
    expect(reviewed.crop).toBe(finalCrop);
    expect(reviewed.finding).toBe(finalFinding);
    expect(reviewed.status).toBe("verified");
    expect(reviewed.aiPrediction).toEqual(prediction);

    const reports = (await (await farmer.get("/api/reports")).json()) as {
      reports: Array<{ id: string; aiPrediction: unknown }>;
    };
    expect(reports.reports.find(({ id }) => id === reportId)?.aiPrediction).toEqual(prediction);
    const otherReports = (await (await otherFarmer.get("/api/reports")).json()) as { reports: unknown[] };
    expect(otherReports.reports).toHaveLength(1);
    expect(otherReports.reports.some((entry) => JSON.stringify(entry).includes(proof))).toBe(false);
  }, 90_000);
});
