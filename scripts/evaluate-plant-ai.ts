import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { conditionIdsByCrop, cropIds, maxPhotoBytes, type Crop } from "../lib/domain";
import { inferPlantImage } from "../lib/server/plant-ai";
import { PlantImageRejected } from "../lib/server/plant-ai-guard";

type Sample = { crop: Crop; condition: string; path: string };
type PredictionRow = {
  crop: Crop;
  condition: string;
  predictedCrop: Crop;
  predictedCondition: string;
  topConditions: string[];
  cropConfidence: number;
  conditionConfidence: number;
  elapsedMs: number;
};

const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const datasetRoot = resolve(process.env.PLANT_AI_TEST_DATA_DIR ?? join(process.cwd(), "../vector-ai/dataset_split"));
const perClassLimit = Number(process.env.PLANT_AI_TEST_LIMIT_PER_CLASS ?? "0");
const outputPath = process.env.PLANT_AI_EVALUATION_OUT?.trim();

function assertConfiguration() {
  if (!Number.isInteger(perClassLimit) || perClassLimit < 0) {
    throw new Error("PLANT_AI_TEST_LIMIT_PER_CLASS harus bilangan bulat >= 0.");
  }
}

async function collectSamples(): Promise<Sample[]> {
  const samples: Sample[] = [];
  for (const crop of cropIds) {
    for (const condition of conditionIdsByCrop[crop]) {
      const directory = join(datasetRoot, crop, "test", condition);
      const entries = await readdir(directory, { withFileTypes: true }).catch(() => {
        throw new Error(`Folder kelas tidak ditemukan: ${relative(process.cwd(), directory)}`);
      });
      const files = entries
        .filter((entry) => entry.isFile() && imageExtensions.has(extname(entry.name).toLowerCase()))
        .map((entry) => join(directory, entry.name))
        .sort((first, second) => basename(first).localeCompare(basename(second)));
      if (!files.length) throw new Error(`Tidak ada foto test di kelas ${crop}/${condition}.`);
      const selected = perClassLimit > 0 ? files.slice(0, perClassLimit) : files;
      samples.push(...selected.map((path) => ({ crop, condition, path })));
    }
  }
  return samples;
}

function labelKey(crop: string, condition: string) {
  return `${crop}/${condition}`;
}

function f1ForLabel(label: string, rows: PredictionRow[]) {
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  for (const row of rows) {
    const actual = labelKey(row.crop, row.condition);
    const predicted = labelKey(row.predictedCrop, row.predictedCondition);
    if (actual === label && predicted === label) truePositive++;
    else {
      if (predicted === label) falsePositive++;
      if (actual === label) falseNegative++;
    }
  }
  const denominator = 2 * truePositive + falsePositive + falseNegative;
  return denominator === 0 ? 0 : (2 * truePositive) / denominator;
}

function wilsonInterval(correct: number, total: number, z = 1.96) {
  if (!total) return [0, 0];
  const proportion = correct / total;
  const zSquared = z * z;
  const denominator = 1 + zSquared / total;
  const center = (proportion + zSquared / (2 * total)) / denominator;
  const margin =
    (z * Math.sqrt((proportion * (1 - proportion)) / total + zSquared / (4 * total * total))) / denominator;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

function classScores(rows: PredictionRow[], labels: string[]) {
  const actualCounts = new Map(labels.map((label) => [label, 0]));
  const predictedCounts = new Map(labels.map((label) => [label, 0]));
  const truePositives = new Map(labels.map((label) => [label, 0]));
  for (const row of rows) {
    const actual = labelKey(row.crop, row.condition);
    const predicted = labelKey(row.predictedCrop, row.predictedCondition);
    actualCounts.set(actual, (actualCounts.get(actual) ?? 0) + 1);
    predictedCounts.set(predicted, (predictedCounts.get(predicted) ?? 0) + 1);
    if (actual === predicted) truePositives.set(actual, (truePositives.get(actual) ?? 0) + 1);
  }
  return labels.map((label) => {
    const truePositive = truePositives.get(label) ?? 0;
    const actual = actualCounts.get(label) ?? 0;
    const predicted = predictedCounts.get(label) ?? 0;
    const precision = predicted ? truePositive / predicted : 0;
    const recall = actual ? truePositive / actual : 0;
    return {
      label,
      support: actual,
      precision,
      recall,
      f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    };
  });
}

function bootstrapIntervals(rows: PredictionRow[], labels: string[], replicates = 1_000) {
  const strata = new Map(labels.map((label) => [label, [] as PredictionRow[]]));
  for (const row of rows) strata.get(labelKey(row.crop, row.condition))?.push(row);
  let state = 0x56454b54;
  const random = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
  const jointAccuracies: number[] = [];
  const top3Recalls: number[] = [];
  const macroF1s: number[] = [];
  for (let replicate = 0; replicate < replicates; replicate++) {
    const sampled: PredictionRow[] = [];
    for (const group of strata.values()) {
      for (let index = 0; index < group.length; index++) sampled.push(group[Math.floor(random() * group.length)]);
    }
    const jointCorrect = sampled.filter(
      (row) => row.crop === row.predictedCrop && row.condition === row.predictedCondition,
    ).length;
    const top3Correct = sampled.filter(
      (row) => row.crop === row.predictedCrop && row.topConditions.includes(row.condition),
    ).length;
    const scores = classScores(sampled, labels);
    jointAccuracies.push(jointCorrect / sampled.length);
    top3Recalls.push(top3Correct / sampled.length);
    macroF1s.push(scores.reduce((sum, score) => sum + score.f1, 0) / labels.length);
  }
  const interval = (values: number[]) => [percentile(values, 0.025), percentile(values, 0.975)];
  return {
    method: `stratified bootstrap by true crop-condition class (${replicates} replicates, fixed seed)`,
    jointAccuracy95CI: interval(jointAccuracies),
    top3JointRecall95CI: interval(top3Recalls),
    meanMacroF1EndToEnd95CI: interval(macroF1s),
  };
}

function calibration(rows: Array<{ confidence: number; correct: boolean }>, binCount = 10) {
  const bins = Array.from({ length: binCount }, (_, index) => ({
    lower: index / binCount,
    upper: (index + 1) / binCount,
    count: 0,
    confidenceTotal: 0,
    correctTotal: 0,
  }));
  for (const row of rows) {
    const index = Math.min(binCount - 1, Math.floor(row.confidence * binCount));
    const bin = bins[index];
    bin.count++;
    bin.confidenceTotal += row.confidence;
    bin.correctTotal += Number(row.correct);
  }
  const nonEmpty = bins
    .filter(({ count }) => count > 0)
    .map(({ lower, upper, count, confidenceTotal, correctTotal }) => ({
      lower,
      upper,
      count,
      meanConfidence: confidenceTotal / count,
      accuracy: correctTotal / count,
    }));
  const ece = rows.length
    ? nonEmpty.reduce(
        (total, bin) => total + (bin.count / rows.length) * Math.abs(bin.meanConfidence - bin.accuracy),
        0,
      )
    : 0;
  return { expectedCalibrationError: ece, bins: nonEmpty };
}

function percentile(values: number[], fraction: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)];
}

function metrics(rows: PredictionRow[]) {
  const jointCorrect = rows.filter(
    ({ crop, condition, predictedCrop, predictedCondition }) =>
      crop === predictedCrop && condition === predictedCondition,
  );
  const cropCorrect = rows.filter(({ crop, predictedCrop }) => crop === predictedCrop);
  const perCrop = Object.fromEntries(
    cropIds.map((crop) => {
      const cropRows = rows.filter((row) => row.crop === crop);
      const correctlyRouted = cropRows.filter((row) => row.predictedCrop === crop);
      const classF1 = conditionIdsByCrop[crop].map((condition) => f1ForLabel(labelKey(crop, condition), rows));
      return [
        crop,
        {
          samples: cropRows.length,
          cropAccuracy: cropRows.length
            ? cropRows.filter((row) => row.predictedCrop === crop).length / cropRows.length
            : 0,
          jointAccuracy: cropRows.length
            ? cropRows.filter((row) => row.predictedCrop === crop && row.predictedCondition === row.condition).length /
              cropRows.length
            : 0,
          conditionAccuracyWhenCropIsCorrect: correctlyRouted.length
            ? correctlyRouted.filter((row) => row.predictedCondition === row.condition).length / correctlyRouted.length
            : null,
          top3JointRecall: cropRows.length
            ? cropRows.filter((row) => row.predictedCrop === crop && row.topConditions.includes(row.condition)).length /
              cropRows.length
            : 0,
          macroF1EndToEnd: classF1.reduce((sum, value) => sum + value, 0) / classF1.length,
        },
      ];
    }),
  );
  const classLabels = cropIds.flatMap((crop) => conditionIdsByCrop[crop].map((condition) => labelKey(crop, condition)));
  const scores = classScores(rows, classLabels);
  const perClass = Object.fromEntries(scores.map(({ label, ...score }) => [label, score]));
  const cropConfusion = Object.fromEntries(
    cropIds.map((actualCrop) => [
      actualCrop,
      Object.fromEntries(
        cropIds.map((predictedCrop) => [
          predictedCrop,
          rows.filter((row) => row.crop === actualCrop && row.predictedCrop === predictedCrop).length,
        ]),
      ),
    ]),
  );
  const jointConfusion = Object.fromEntries(
    classLabels.map((actual) => [actual, Object.fromEntries(classLabels.map((predicted) => [predicted, 0]))]),
  );
  for (const row of rows) {
    const actual = labelKey(row.crop, row.condition);
    const predicted = labelKey(row.predictedCrop, row.predictedCondition);
    const actualRow = jointConfusion[actual] as Record<string, number>;
    actualRow[predicted]++;
  }
  const correctCropRows = rows.filter((row) => row.crop === row.predictedCrop);
  const correctCropCount = cropCorrect.length;
  const jointCount = jointCorrect.length;
  const top3Count = rows.filter(
    (row) => row.crop === row.predictedCrop && row.topConditions.includes(row.condition),
  ).length;
  return {
    samples: rows.length,
    cropAccuracy: correctCropCount / rows.length,
    cropAccuracy95CI: wilsonInterval(correctCropCount, rows.length),
    jointAccuracy: jointCount / rows.length,
    jointAccuracy95CI: wilsonInterval(jointCount, rows.length),
    top3JointRecall: top3Count / rows.length,
    top3JointRecall95CI: wilsonInterval(top3Count, rows.length),
    meanMacroF1EndToEnd: scores.reduce((sum, score) => sum + score.f1, 0) / scores.length,
    bootstrap95CI: bootstrapIntervals(rows, classLabels),
    perCrop,
    perClass,
    cropConfusion,
    jointConfusion,
    calibration: {
      cropTop1: calibration(
        rows.map((row) => ({ confidence: row.cropConfidence, correct: row.crop === row.predictedCrop })),
      ),
      conditionGivenCorrectCrop: calibration(
        correctCropRows.map((row) => ({
          confidence: row.conditionConfidence,
          correct: row.condition === row.predictedCondition,
        })),
      ),
      jointScore: calibration(
        rows.map((row) => ({
          confidence: row.cropConfidence * row.conditionConfidence,
          correct: row.crop === row.predictedCrop && row.condition === row.predictedCondition,
        })),
      ),
    },
    latencyMs: {
      coldFirstInference: rows[0]?.elapsedMs ?? 0,
      warmMean: rows.length > 1 ? rows.slice(1).reduce((sum, row) => sum + row.elapsedMs, 0) / (rows.length - 1) : 0,
      warmP50: percentile(
        rows.slice(1).map((row) => row.elapsedMs),
        0.5,
      ),
      warmP95: percentile(
        rows.slice(1).map((row) => row.elapsedMs),
        0.95,
      ),
      warmP99: percentile(
        rows.slice(1).map((row) => row.elapsedMs),
        0.99,
      ),
    },
    memory: process.memoryUsage(),
  };
}

async function main() {
  assertConfiguration();
  const samples = await collectSamples();
  console.error(
    `Evaluating ${samples.length} images (${perClassLimit ? `limit ${perClassLimit} per class` : "full test split"}) with the server ONNX preprocessing and crop-routing path.`,
  );
  const rows: PredictionRow[] = [];
  const modelPath = resolve(process.env.PLANT_AI_MODEL_PATH ?? "models/plant-disease/plant_convnext_multihead.onnx");
  const modelVersion = createHash("sha256")
    .update(await readFile(modelPath))
    .digest("hex");
  let rejected = 0;
  for (const [index, sample] of samples.entries()) {
    const image = await readFile(sample.path);
    if (image.byteLength > maxPhotoBytes) {
      throw new Error(`Foto melebihi batas produksi 1,5 MB: ${relative(datasetRoot, sample.path)}`);
    }
    const startedAt = performance.now();
    const prediction = await inferPlantImage(image).catch((error: unknown) => {
      if (error instanceof PlantImageRejected) {
        rejected++;
        return null;
      }
      throw error;
    });
    if (!prediction) continue;
    const elapsedMs = performance.now() - startedAt;
    if (modelVersion && prediction.modelVersion !== modelVersion)
      throw new Error("Hash model berubah selama evaluasi.");
    rows.push({
      crop: sample.crop,
      condition: sample.condition,
      predictedCrop: prediction.crop.label,
      predictedCondition: prediction.condition.label,
      topConditions: prediction.topConditions.map(({ label }) => label),
      cropConfidence: prediction.crop.confidence,
      conditionConfidence: prediction.condition.confidence,
      elapsedMs,
    });
    if ((index + 1) % 100 === 0 || index + 1 === samples.length) {
      console.error(`Evaluated ${index + 1}/${samples.length}`);
    }
  }

  const result = {
    modelVersion,
    datasetRoot: relative(process.cwd(), datasetRoot) || ".",
    mode: perClassLimit ? "smoke-limited" : "full-test-split",
    perClassLimit: perClassLimit || null,
    generatedAt: new Date().toISOString(),
    rejected,
    accepted: rows.length,
    note: "Metrics cover accepted images only; rejected images are reported separately.",
    metrics: rows.length ? metrics(rows) : null,
  };
  const output = `${JSON.stringify(result, null, 2)}\n`;
  if (outputPath) {
    const target = resolve(outputPath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, output, "utf8");
    console.error(`Wrote evaluation report to ${relative(process.cwd(), target) || target}`);
  } else {
    process.stdout.write(output);
  }
}

await main();
