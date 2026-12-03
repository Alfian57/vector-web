import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { RequestError } from "./http";

type Reply = { type: "ready" | "invalid-model" | "unavailable" } | { type: "output"; logits: unknown[] };

type Pending = {
  resolve: (reply: Reply) => void;
  reject: (error: RequestError) => void;
  timeout: ReturnType<typeof setTimeout>;
};
const outputNames = ["crop_logits", "chili_logits", "corn_logits", "rice_logits", "features"];
const startupTimeoutMs = 20_000;
const inferenceTimeoutMs = 10_000;
let terminating: Promise<unknown> | undefined;

export async function startPlantAiInference(onnxPath: string, invalidate: () => void) {
  const startupIssue = () => new RequestError(503, "Model AI belum dapat dimuat di server.");
  const runtimeIssue = () => new RequestError(503, "Analisis AI belum tersedia. Coba lagi sebentar lagi.");
  if (terminating) throw startupIssue();
  const filename = join(process.cwd(), "lib/server/plant-ai-worker.mjs");
  let worker: Worker;
  try {
    worker = new Worker(/*turbopackIgnore: true*/ filename, {
      name: "plant-ai",
      workerData: { onnxPath, outputNames },
    });
  } catch {
    throw startupIssue();
  }

  let pending: Pending | undefined;
  let ready = false;
  let closed = false;
  function fail() {
    if (closed) return;
    closed = true;
    invalidate();
    if (pending) {
      clearTimeout(pending.timeout);
      pending.reject(ready ? runtimeIssue() : startupIssue());
    }
    pending = undefined;
    terminating = worker
      .terminate()
      .catch(() => {})
      .finally(() => {
        terminating = undefined;
      });
    worker.unref();
  }

  function waitForReply(timeoutMs: number) {
    return new Promise<Reply>((resolve, reject) => {
      pending = { resolve, reject, timeout: setTimeout(fail, timeoutMs) };
    });
  }

  worker.on("error", fail);
  worker.on("messageerror", fail);
  worker.on("exit", fail);
  worker.on("message", (reply: Reply) => {
    const request = pending;
    if (!request) return;
    pending = undefined;
    clearTimeout(request.timeout);
    worker.unref();
    request.resolve(reply);
  });

  const startup = await waitForReply(startupTimeoutMs);
  if (startup.type !== "ready") {
    fail();
    if (startup.type === "invalid-model") throw new RequestError(503, "Bentuk keluaran model AI tidak didukung.");
    throw startupIssue();
  }
  ready = true;

  return async (input: Float32Array<ArrayBuffer>, imageSize: number) => {
    if (closed || pending) throw runtimeIssue();
    const response = waitForReply(inferenceTimeoutMs);
    worker.ref();
    try {
      worker.postMessage({ input, imageSize }, [input.buffer]);
    } catch {
      fail();
    }
    const reply = await response;
    if (reply.type !== "output") throw runtimeIssue();
    const { logits } = reply;
    if (
      logits.length !== outputNames.length ||
      !logits.every((output): output is Float32Array => output instanceof Float32Array && output.every(Number.isFinite))
    ) {
      throw new RequestError(503, "Keluaran model AI tidak dapat dibaca.");
    }
    return logits;
  };
}
