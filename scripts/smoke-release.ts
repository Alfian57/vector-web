import { writeFile } from "node:fs/promises";
import {
  adminOverviewSchema,
  alertSchema,
  educationArticleSummarySchema,
  radarSnapshotSchema,
  reportPageResponseSchema,
  sessionSchema,
} from "../lib/api-contracts";
import { surveyPageSchema } from "../lib/surveys";

type SmokeRole = "farmer" | "officer" | "admin";
type SmokeConfig = {
  baseUrl: string;
  expectedSha: string;
  expectedDataset: string;
  accounts: Record<SmokeRole, { email: string; password: string }>;
};

export class ReleaseSmokeFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReleaseSmokeFailure";
  }
}

function configFromEnvironment(env = process.env): SmokeConfig {
  const required = (key: string) => {
    const value = env[key]?.trim();
    if (!value) throw new ReleaseSmokeFailure(`Missing required setting ${key}.`);
    return value;
  };
  return {
    baseUrl: required("SMOKE_BASE_URL"),
    expectedSha: required("SMOKE_EXPECTED_SHA"),
    expectedDataset: required("SMOKE_EXPECTED_DATASET"),
    accounts: {
      farmer: { email: required("SMOKE_FARMER_EMAIL"), password: required("SMOKE_FARMER_PASSWORD") },
      officer: { email: required("SMOKE_OFFICER_EMAIL"), password: required("SMOKE_OFFICER_PASSWORD") },
      admin: { email: required("SMOKE_ADMIN_EMAIL"), password: required("SMOKE_ADMIN_PASSWORD") },
    },
  };
}

function validateBaseUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ReleaseSmokeFailure("SMOKE_BASE_URL must be a valid origin.");
  }
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (!(url.protocol === "https:" || (url.protocol === "http:" && loopback)) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new ReleaseSmokeFailure("SMOKE_BASE_URL must be an HTTPS origin or an HTTP loopback origin.");
  }
  return url.origin;
}

function cookieHeader(response: Response) {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  const fallback = response.headers.get("set-cookie");
  const cookies = setCookies.length ? setCookies : fallback ? [fallback] : [];
  return cookies.map((cookie) => cookie.split(";", 1)[0]).filter(Boolean).join("; ");
}

function isTransientStatus(status: number) {
  return status === 502 || status === 503 || status === 504;
}

async function getWithRetry(url: URL, headers: Headers, stage: string, fetcher: typeof fetch) {
  let lastStatus: number | undefined;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetcher(url, {
        method: "GET",
        headers,
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
      lastStatus = response.status;
      if (!isTransientStatus(response.status) || attempt === 3) return response;
    } catch {
      if (attempt === 3) throw new ReleaseSmokeFailure(`${stage} failed after 3 attempts (network or timeout).`);
    }
    await Bun.sleep(2_000);
  }
  throw new ReleaseSmokeFailure(`${stage} failed with HTTP ${lastStatus ?? "unknown"}.`);
}

async function requireJson<T>(response: Response, path: string, role: string, schema: { safeParse(value: unknown): { success: boolean } }) {
  if (!response.ok) throw new ReleaseSmokeFailure(`${role} GET ${path} returned HTTP ${response.status}.`);
  if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    throw new ReleaseSmokeFailure(`${role} GET ${path} returned a non-JSON response (HTTP ${response.status}).`);
  }
  const value: unknown = await response.json().catch(() => undefined);
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ReleaseSmokeFailure(`${role} GET ${path} returned an invalid response (HTTP ${response.status}).`);
  return value as T;
}

function educationPageSchema() {
  return {
    safeParse(value: unknown) {
      if (!value || typeof value !== "object" || !("entries" in value) || !Array.isArray(value.entries) ||
        !("hasMore" in value) || typeof value.hasMore !== "boolean" ||
        ("totalPages" in value && value.totalPages !== undefined &&
          (typeof value.totalPages !== "number" || !Number.isInteger(value.totalPages) || value.totalPages < 0))) {
        return { success: false as const };
      }
      return value.entries.every((entry) => educationArticleSummarySchema.safeParse(entry).success)
        ? { success: true as const }
        : { success: false as const };
    },
  };
}

export async function runReleaseSmoke(config: SmokeConfig, fetcher: typeof fetch = fetch) {
  const origin = validateBaseUrl(config.baseUrl);
  const base = new URL(origin);
  const home = await getWithRetry(new URL("/", base), new Headers(), "visitor GET /", fetcher);
  if (home.status !== 200) throw new ReleaseSmokeFailure(`visitor GET / returned HTTP ${home.status}.`);

  const releaseResponse = await getWithRetry(new URL("/release.json", base), new Headers({ "Cache-Control": "no-cache" }), "visitor GET /release.json", fetcher);
  if (!releaseResponse.ok || !releaseResponse.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    throw new ReleaseSmokeFailure(`visitor GET /release.json returned HTTP ${releaseResponse.status}.`);
  }
  const release: unknown = await releaseResponse.json().catch(() => undefined);
  if (!release || typeof release !== "object" || !("commit" in release) || release.commit !== config.expectedSha) {
    throw new ReleaseSmokeFailure("The public release SHA does not match SMOKE_EXPECTED_SHA.");
  }

  const checks: Record<SmokeRole, Array<[string, { safeParse(value: unknown): { success: boolean } }]>> = {
    farmer: [
      ["/api/radar", radarSnapshotSchema],
      ["/api/alerts", { safeParse: (value) => Array.isArray(value) && value.every((row) => alertSchema.safeParse(row).success) ? { success: true } : { success: false } }],
      ["/api/reports?page=0", reportPageResponseSchema],
    ],
    officer: [
      ["/api/ppl/surveys", surveyPageSchema],
      ["/api/reports?scope=ppl&page=0", reportPageResponseSchema],
    ],
    admin: [
      ["/api/admin/overview", adminOverviewSchema],
      ["/api/admin/education?status=draft", educationPageSchema()],
    ],
  };

  for (const role of ["farmer", "officer", "admin"] as const) {
    const credentials = config.accounts[role];
    let signIn: Response;
    try {
      signIn = await fetcher(new URL("/api/auth/sign-in/email", base), {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: credentials.email, password: credentials.password }),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new ReleaseSmokeFailure(`${role} POST /api/auth/sign-in/email failed (network or timeout).`);
    }
    if (!signIn.ok || signIn.status >= 300) {
      throw new ReleaseSmokeFailure(`${role} POST /api/auth/sign-in/email returned HTTP ${signIn.status}.`);
    }
    const cookie = cookieHeader(signIn);
    if (!cookie) throw new ReleaseSmokeFailure(`${role} sign-in did not issue a session cookie.`);
    const cookieFile = role === "farmer"
      ? process.env.SMOKE_FARMER_COOKIE_FILE?.trim()
      : role === "admin"
        ? process.env.SMOKE_ADMIN_COOKIE_FILE?.trim()
        : undefined;
    if (cookieFile) await writeFile(cookieFile, `${cookie}\n`, { mode: 0o600 });

    const headers = new Headers({ Accept: "application/json", Cookie: cookie });
    const sessionUrl = new URL("/api/session", base);
    const sessionResponse = await getWithRetry(sessionUrl, headers, `${role} GET /api/session`, fetcher);
    const session = await requireJson<unknown>(sessionResponse, "/api/session", role, sessionSchema);
    if (!session || typeof session !== "object" || !("role" in session) || session.role !== role) {
      throw new ReleaseSmokeFailure(`${role} GET /api/session returned the wrong role.`);
    }
    if (sessionResponse.headers.get("x-vektor-dataset") !== config.expectedDataset) {
      throw new ReleaseSmokeFailure(`${role} GET /api/session returned the wrong X-Vektor-Dataset.`);
    }

    for (const [path, schema] of checks[role]) {
      const response = await getWithRetry(new URL(path, base), headers, `${role} GET ${path}`, fetcher);
      await requireJson(response, path, role, schema);
    }
  }
}

if (import.meta.main) {
  try {
    await runReleaseSmoke(configFromEnvironment());
    console.log("Authenticated release smoke passed for Petani, PPL, and Admin.");
  } catch (error) {
    console.error(error instanceof ReleaseSmokeFailure ? error.message : "Authenticated release smoke failed.");
    process.exitCode = 1;
  }
}
