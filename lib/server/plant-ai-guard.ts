import sharp from "sharp";
import { RequestError } from "./http";

export const plantRejectionMessage =
  "Gambar tidak terdeteksi sebagai tanaman cabai, jagung, atau padi yang jelas. Pastikan foto fokus dan close-up ke bagian daun, buah, atau hama tanaman.";

export class PlantImageRejected extends RequestError {
  constructor() {
    super(422, plantRejectionMessage);
  }
}

export async function imageSignals(image: Buffer, size: number) {
  const source = sharp(image, { limitInputPixels: 20_000_000 }).rotate();
  const { data, info } = await source
    .clone()
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new RequestError(422, "Foto tidak dapat diproses.");
    });
  let transparent = 0;
  for (let i = 3; i < data.length; i += info.channels) if (data[i] < 250) transparent++;
  const small = await source
    .removeAlpha()
    .toColourspace("srgb")
    .resize(size, size, { fit: "fill", kernel: "linear" })
    .raw()
    .toBuffer();
  const count = size * size;
  const sums = [0, 0, 0],
    squares = [0, 0, 0];
  const gray = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) {
      const v = small[i * 3 + c];
      sums[c] += v;
      squares[c] += v * v;
      gray[i] += v / 3;
    }
  }
  const spatialStd =
    sums.reduce((sum, value, c) => sum + Math.sqrt(Math.max(0, squares[c] / count - (value / count) ** 2)), 0) / 3;
  let horizontal = 0,
    vertical = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (x) horizontal += Math.abs(gray[i] - gray[i - 1]);
      if (y) vertical += Math.abs(gray[i] - gray[i - size]);
    }
  return {
    transparent: transparent / (info.width * info.height) > 0.005,
    spatialStd,
    edgeDetail: (horizontal + vertical) / (size * (size - 1)),
  };
}

export function rejectionReasons(
  signals: Awaited<ReturnType<typeof imageSignals>>,
  cropProbs: number[],
  logits: Float32Array,
  probs: number[],
  features: Float32Array,
  centroids: Float32Array,
) {
  const reasons: string[] = [];
  const { spatialStd, edgeDetail } = signals;
  const entropy =
    -probs.reduce((sum, p) => sum + p * Math.log(Math.max(1e-12, p)), 0) / Math.log(Math.max(2, probs.length));
  const maxLogit = Math.max(...logits);
  const joint = Math.max(...cropProbs) * Math.max(...probs);
  if (signals.transparent) reasons.push("transparent_graphic");
  if (spatialStd < 8 || edgeDetail < 1.2) reasons.push("low_visual_detail");
  if (edgeDetail / Math.max(1e-6, spatialStd) > 1.5) reasons.push("excessive_noise_texture");
  if (entropy > 0.89) reasons.push("high_condition_uncertainty");
  if (maxLogit < 1.75) reasons.push("low_condition_signal");
  if (joint < 0.15) reasons.push("low_joint_confidence");
  const norm = Math.max(1e-8, Math.hypot(...features));
  let maxCos = -Infinity;
  for (let offset = 0; offset < centroids.length; offset += features.length) {
    let dot = 0;
    for (let i = 0; i < features.length; i++) dot += (centroids[offset + i] * features[i]) / norm;
    maxCos = Math.max(maxCos, dot);
  }
  if ((maxCos < 0.22 && entropy > 0.65) || maxCos < 0.12) reasons.push("low_feature_similarity");
  return reasons;
}
