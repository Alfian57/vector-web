import { maxPhotoBytes } from "@/lib/domain";

export async function compressReportPhoto(file: File) {
  if (file.size > 20_000_000) throw new Error("Pilih foto dengan ukuran maksimal 20 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Foto tidak terbaca. Gunakan foto JPEG, PNG, atau WebP.");
  }
  try {
    const ratio = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const signature = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    const checkTransparency = !(signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff);
    const context = canvas.getContext("2d", { willReadFrequently: checkTransparency });
    if (!context) throw new Error("Perangkat tidak dapat memproses foto ini.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let hasTransparency = false;
    if (checkTransparency) {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparent = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) transparent++;
      hasTransparency = transparent / (canvas.width * canvas.height) > 0.005;
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
    if (!blob || blob.size > maxPhotoBytes) throw new Error("Foto terlalu besar setelah dikompresi.");
    return { blob, hasTransparency };
  } finally {
    bitmap.close();
  }
}
