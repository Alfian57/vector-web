import type { z } from "zod";
import { sessionSchema } from "./api-contracts";
import { legacyDatasetId, normalizeDatasetId } from "./data-identity";
import type { Account } from "./domain";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api(path: string, options?: RequestInit): Promise<unknown> {
  const response = await fetch(`/api/${path}`, { cache: "no-store", ...options });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "Terjadi gangguan. Coba lagi.",
    );
  }
  const payload: unknown = await response.json();
  return payload;
}

export async function apiData<T>(path: string, schema: z.ZodType<T>, options?: RequestInit): Promise<T> {
  const payload = await api(path, options);
  const result = schema.safeParse(payload);
  if (!result.success) throw new ApiError(502, "Respons layanan belum dapat dibaca. Coba lagi nanti.");
  return result.data;
}

export async function apiSession(options?: RequestInit): Promise<{ account: Account | null; datasetId: string }> {
  const response = await fetch("/api/session", { cache: "no-store", ...options });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "Terjadi gangguan. Coba lagi.",
    );
  }
  const payload: unknown = await response.json();
  const parsed = sessionSchema.safeParse(payload);
  if (!parsed.success) throw new ApiError(502, "Respons layanan belum dapat dibaca. Coba lagi nanti.");
  const header = response.headers.get("x-vektor-dataset");
  const datasetId = header ? normalizeDatasetId(header) : legacyDatasetId;
  if (header && datasetId !== header.trim()) throw new ApiError(502, "Identitas database belum dapat dibaca.");
  return { account: parsed.data, datasetId };
}

export function jsonRequest(method: string, value?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: value === undefined ? undefined : JSON.stringify(value),
  };
}

export function accountRequest(ownerId: string, request?: RequestInit): RequestInit {
  const headers = new Headers(request?.headers);
  headers.set("x-vektor-account", ownerId);
  return { ...request, headers };
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : "Koneksi atau penyimpanan tidak tersedia. Coba lagi.";
}
