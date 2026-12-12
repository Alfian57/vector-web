export const legacyDatasetId = "vector-web";
export const juryDatasetId = "vector-web-jury-2026";

export function isDatasetId(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value);
}

export function normalizeDatasetId(value: string | null | undefined): string {
  const candidate = value?.trim();
  return candidate && isDatasetId(candidate) ? candidate : legacyDatasetId;
}
