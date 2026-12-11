import { afterEach, expect, test } from "bun:test";
import { assertReportDataset, configuredDatasetId } from "../../lib/server/dataset";

const previousDataset = process.env.VEKTOR_DATASET_ID;
const previousDatabase = process.env.VEKTOR_EXPECTED_DATABASE;

afterEach(() => {
  if (previousDataset === undefined) delete process.env.VEKTOR_DATASET_ID;
  else process.env.VEKTOR_DATASET_ID = previousDataset;
  if (previousDatabase === undefined) delete process.env.VEKTOR_EXPECTED_DATABASE;
  else process.env.VEKTOR_EXPECTED_DATABASE = previousDatabase;
});

test("uses the legacy dataset identifier when the deployment does not configure one", () => {
  delete process.env.VEKTOR_DATASET_ID;
  delete process.env.VEKTOR_EXPECTED_DATABASE;
  expect(configuredDatasetId()).toBe("vector-web");
  expect(() => assertReportDataset(new Request("https://vector.invalid/api/reports", { method: "POST" }))).not.toThrow();
});

test("requires the dataset header for jury report uploads and identifies a database change", () => {
  process.env.VEKTOR_DATASET_ID = "vector-web-jury-2026";
  process.env.VEKTOR_EXPECTED_DATABASE = "vector_web_jury";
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
