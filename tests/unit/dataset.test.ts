import { afterEach, expect, test } from "bun:test";
import { assertReportDataset, configuredDatasetId } from "../../lib/server/dataset";

const previousDataset = process.env.VEKTOR_DATASET_ID;

afterEach(() => {
  if (previousDataset === undefined) delete process.env.VEKTOR_DATASET_ID;
  else process.env.VEKTOR_DATASET_ID = previousDataset;
});

test("uses the legacy dataset identifier when the deployment does not configure one", () => {
  delete process.env.VEKTOR_DATASET_ID;
  expect(configuredDatasetId()).toBe("vector-web");
  expect(() => assertReportDataset(new Request("https://vector.invalid/api/reports", { method: "POST" }))).not.toThrow();
});

test("requires the dataset header for jury report uploads and identifies a database change", () => {
  process.env.VEKTOR_DATASET_ID = "vector-web-jury-2026";
  const request = new Request("https://vector.invalid/api/reports", { method: "POST" });
  try {
    assertReportDataset(request);
    throw new Error("Expected dataset mismatch to be rejected.");
  } catch (error) {
    expect(error).toMatchObject({ status: 409, code: "DATASET_CHANGED" });
  }
  expect(() => assertReportDataset(new Request("https://vector.invalid/api/reports", {
    method: "POST",
    headers: { "x-vektor-dataset": "vector-web-jury-2026" },
  }))).not.toThrow();
});
