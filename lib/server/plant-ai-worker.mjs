import { parentPort, workerData } from "node:worker_threads";
import ort from "onnxruntime-node";

if (!parentPort) throw new Error("Plant AI requires a worker thread.");

const { onnxPath, outputNames } = workerData;
const session = await ort.InferenceSession.create(onnxPath, { executionProviders: ["cpu"] });
const validShape =
  session.inputNames.length === 1 &&
  session.inputNames[0] === "image" &&
  session.outputNames.length === outputNames.length &&
  outputNames.every((name) => session.outputNames.includes(name));

if (validShape) {
  parentPort.on("message", async ({ input, imageSize }) => {
    try {
      const tensor = new ort.Tensor("float32", input, [1, 3, imageSize, imageSize]);
      const result = await session.run({ image: tensor });
      parentPort.postMessage({ type: "output", logits: outputNames.map((name) => result[name]?.data) });
    } catch {
      parentPort.postMessage({ type: "unavailable" });
    }
  });
  parentPort.postMessage({ type: "ready" });
} else {
  parentPort.postMessage({ type: "invalid-model" });
  parentPort.close();
}
