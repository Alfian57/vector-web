import { z } from "zod";
import { plantAnalysisSchema, plantCandidateSchema } from "@/lib/api-contracts";
import { maxPhotoBytes, type Finding } from "@/lib/domain";
import { readBoundedBody, RequestError } from "./http";
import { normalizeReportPhoto } from "./report-photo";

const modelResponse = z.object({
  crop: plantAnalysisSchema.shape.crop,
  top_conditions: z
    .array(plantCandidateSchema.omit({ finding: true }))
    .min(1)
    .max(3),
});
const riceFindings = new Map<string, Exclude<Finding, "unknown">>([
  ["healthy", "healthy"],
  ["disease_leaf_blast", "blast"],
  ["disease_bacterial_leaf_blight", "blight"],
  ["disease_tungro", "tungro"],
  ["pest_brown_planthopper", "planthopper"],
  ["disease_brown_spot", "brown_spot"],
]);

export async function analyzePlantPhoto(request: Request): Promise<z.infer<typeof plantAnalysisSchema>> {
  const service = process.env.PLANT_AI_URL?.trim();
  const url = service ? URL.parse("/predict?top_k=3", service) : null;
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new RequestError(503, "Layanan analisis foto belum dikonfigurasi.");
  }

  const sizeMessage = "Ukuran foto terlalu besar.";
  if (Number(request.headers.get("content-length")) > maxPhotoBytes) throw new RequestError(413, sizeMessage);
  if (!request.body || !["image/jpeg", "image/png", "image/webp"].includes(request.headers.get("content-type") ?? "")) {
    throw new RequestError(422, "Sertakan foto JPEG, PNG, atau WebP.");
  }
  const body = await readBoundedBody(request.body, maxPhotoBytes, sizeMessage);
  if (!body.size) throw new RequestError(422, "Sertakan foto untuk dianalisis.");
  const photo = await normalizeReportPhoto(Buffer.from(await body.arrayBuffer()));
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(photo)], { type: "image/jpeg" }), "daun.jpg");

  const response = await fetch(url, {
    method: "POST",
    body: form,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
  }).catch(() => null);
  if (!response) throw new RequestError(503, "Layanan analisis foto sedang tidak tersedia.");
  if (!response.ok) {
    await response.body?.cancel();
    throw new RequestError(502, "Layanan AI belum dapat menganalisis foto ini.");
  }

  const model = modelResponse.safeParse(await response.json().catch(() => null));
  if (!model.success) throw new RequestError(502, "Hasil analisis foto belum dapat dibaca.");
  const { crop, top_conditions: conditions } = model.data;
  const candidates =
    crop.label === "rice"
      ? conditions.map((entry) => ({ ...entry, finding: riceFindings.get(entry.label) ?? null }))
      : [];
  return { crop, candidates };
}
