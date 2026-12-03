import sharp from "sharp";
import { maxPhotoBytes } from "@/lib/domain";
import { RequestError } from "./http";

export async function normalizeReportPhoto(image: Buffer) {
  const processor = sharp(image, { limitInputPixels: 20_000_000 });
  const metadata = await processor.metadata().catch(() => null);
  if (!metadata || !["jpeg", "png", "webp"].includes(metadata.format ?? "")) {
    throw new RequestError(422, "Gunakan foto JPEG, PNG, atau WebP.");
  }
  const jpeg = await processor
    .rotate()
    .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 77 })
    .toBuffer()
    .catch(() => null);
  if (!jpeg || jpeg.byteLength > maxPhotoBytes) throw new RequestError(422, "Foto tidak dapat diproses.");
  return jpeg;
}

export function privateReportPhoto(bytes: Uint8Array) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
