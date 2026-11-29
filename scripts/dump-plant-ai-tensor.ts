import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { preprocessPlantImage } from "../lib/server/plant-ai";

const [imagePath, tensorPath] = process.argv.slice(2);

async function main() {
  if (!imagePath || !tensorPath)
    throw new Error("Usage: bun scripts/dump-plant-ai-tensor.ts IMAGE_PATH OUTPUT_FLOAT32_PATH");
  const modelPath = resolve(
    process.env.PLANT_AI_MODEL_PATH ?? join(process.cwd(), "../vector-ai/checkpoints/plant_convnext_multihead.onnx"),
  );
  const labelMapPath = resolve(process.env.PLANT_AI_LABEL_MAPS_PATH ?? join(dirname(modelPath), "label_maps.json"));
  const labels: unknown = JSON.parse(await readFile(labelMapPath, "utf8"));
  if (!labels || typeof labels !== "object" || !("img_size" in labels)) {
    throw new Error("The model label map must include img_size.");
  }
  const imageSize = labels.img_size;
  if (typeof imageSize !== "number" || !Number.isInteger(imageSize) || imageSize < 32 || imageSize > 1024) {
    throw new Error("The model label map has an invalid img_size.");
  }
  const tensor = await preprocessPlantImage(await readFile(imagePath), imageSize);
  await writeFile(tensorPath, Buffer.from(tensor.buffer, tensor.byteOffset, tensor.byteLength));
}

await main();
