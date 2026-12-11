import { isDatasetId, juryDatasetId, legacyDatasetId } from "../data-identity";
import { RequestError } from "./http";

export function configuredDatasetId() {
  const value = process.env.VEKTOR_DATASET_ID?.trim();
  if (!value) return legacyDatasetId;
  if (!isDatasetId(value)) throw new Error("VEKTOR_DATASET_ID must be a lowercase stable dataset identifier.");
  return value;
}

export function assertReportDataset(request: Request) {
  const datasetId = configuredDatasetId();
  if (datasetId !== juryDatasetId && process.env.VEKTOR_EXPECTED_DATABASE !== "vector_web_jury") return;
  if (request.headers.get("x-vektor-dataset") !== datasetId) {
    throw new RequestError(409, "Database aktif sudah berubah. Draf tetap tersimpan di perangkat.", "DATASET_CHANGED");
  }
}
