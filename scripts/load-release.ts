import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import sharp from "sharp";

type Role = "farmer" | "officer" | "admin";
type VirtualClient = { role: Role; cookie: string; accountId: string; nextPath: number };
type Sample = { path: string; elapsedMs: number };
type PhaseResult = {
  profile: "baseline" | "candidate";
  round: number;
  users: number;
  soak: boolean;
  measuredSeconds: number;
  requestsByPath: Record<string, number>;
  p50MsByPath: Record<string, number>;
  p95MsByPath: Record<string, number>;
  p99MsByPath: Record<string, number>;
  inferenceP95Ms: number | null;
  failures: { status5xx: number; timeout: number; other: number };
};

const baselineUrl = process.env.RELEASE_BASELINE_URL?.trim() ?? "";
const candidateUrl = process.env.RELEASE_CANDIDATE_URL?.trim() ?? "";
const baselineDigest = process.env.RELEASE_BASELINE_DIGEST?.trim() ?? "";
const candidateDigest = process.env.RELEASE_CANDIDATE_DIGEST?.trim() ?? "";
const authOrigin = process.env.RELEASE_AUTH_ORIGIN?.trim() ?? "";
const outputPath = process.env.RELEASE_LOAD_OUT?.trim();
const loadProfile = process.env.RELEASE_LOAD_PROFILE?.trim() || "full";
if (loadProfile !== "quick" && loadProfile !== "full") {
  throw new Error("RELEASE_LOAD_PROFILE must be 'quick' or 'full'.");
}
const loadRounds = loadProfile === "quick" ? 1 : 3;
const datasetId = "vector-web-jury-2026";
const farmerId = "vektor-demo-farmer-petani";
const accounts: Record<Role, { email: string; id: string }> = {
  farmer: { email: "petani@gmail.com", id: farmerId },
  officer: { email: "petugas@gmail.com", id: "vektor-demo-officer" },
  admin: { email: "admin@gmail.com", id: "vektor-demo-admin" },
};
const readPaths: Record<Role, string[]> = {
  farmer: ["/api/radar", "/api/alerts", "/api/reports?page=0"],
  officer: ["/api/ppl/surveys", "/api/reports?scope=ppl&page=0", "/api/reports?scope=ppl&status=pending&page=0"],
  admin: ["/api/admin/overview", "/api/admin/education?status=draft", "/api/admin/accounts"],
};
const roleOrder: Role[] = ["farmer", "officer", "admin", "farmer", "officer", "admin", "farmer", "officer"];
const reportIds = new Set<string>();
const phases: PhaseResult[] = [];
const failures: string[] = [];

function assertLoopback(value: string, setting: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${setting} must be a valid HTTP loopback URL.`); }
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`${setting} must use HTTP loopback.`);
  }
  return url.origin;
}

if (!baselineUrl || !candidateUrl || !/^ghcr\.io\/alfian57\/vector-web-production@sha256:[a-f0-9]{64}$/.test(baselineDigest) ||
  !/^ghcr\.io\/alfian57\/vector-web-production@sha256:[a-f0-9]{64}$/.test(candidateDigest)) {
  throw new Error("Set loopback baseline/candidate URLs and immutable image digests before running mixed load.");
}
const baselineOrigin = assertLoopback(baselineUrl, "RELEASE_BASELINE_URL");
const candidateOrigin = assertLoopback(candidateUrl, "RELEASE_CANDIDATE_URL");
const authOriginValue = assertLoopback(authOrigin || candidateOrigin, "RELEASE_AUTH_ORIGIN");

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)] ?? 0;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function summarize(profile: "baseline" | "candidate", round: number, users: number, soak: boolean, measuredSeconds: number, samples: Sample[], inference: number[], errors: PhaseResult["failures"]): PhaseResult {
  const paths = [...new Set(samples.map((sample) => sample.path))].sort();
  return {
    profile,
    round,
    users,
    soak,
    measuredSeconds,
    requestsByPath: Object.fromEntries(paths.map((path) => [path, samples.filter((sample) => sample.path === path).length])),
    p50MsByPath: Object.fromEntries(paths.map((path) => [path, percentile(samples.filter((sample) => sample.path === path).map((sample) => sample.elapsedMs), 0.5)])),
    p95MsByPath: Object.fromEntries(paths.map((path) => [path, percentile(samples.filter((sample) => sample.path === path).map((sample) => sample.elapsedMs), 0.95)])),
    p99MsByPath: Object.fromEntries(paths.map((path) => [path, percentile(samples.filter((sample) => sample.path === path).map((sample) => sample.elapsedMs), 0.99)])),
    inferenceP95Ms: inference.length ? percentile(inference, 0.95) : null,
    failures: errors,
  };
}

async function signIn(baseUrl: string, role: Role, index: number) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      Origin: authOriginValue,
      "Content-Type": "application/json",
      "x-forwarded-for": `fd00:0:0:0:0:0:${index + 1}:1`,
    },
    body: JSON.stringify({ email: accounts[role].email, password: "password" }),
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`${role} sign-in for the load fixture failed with HTTP ${response.status}.`);
  const cookie = response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error(`${role} load session did not return a cookie.`);
  return { role, cookie, accountId: accounts[role].id, nextPath: 0 } satisfies VirtualClient;
}

async function createReportPoint() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for the isolated load fixture.");
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 2 }) });
  try {
    const [point] = await client.$queryRaw<Array<{ longitude: number; latitude: number }>>`
      SELECT ST_X(ST_PointOnSurface(geom)) AS longitude, ST_Y(ST_PointOnSurface(geom)) AS latitude
      FROM districts WHERE id='32-15-04'
    `;
    if (!point) throw new Error("Load fixture district is missing from the prepared database.");
    return point;
  } finally {
    await client.$disconnect();
  }
}

const point = await createReportPoint();
const photo = await sharp("public/education/thumbnails/chili-observation.webp").jpeg({ quality: 82 }).toBuffer();
const photoBlob = new Blob([new Uint8Array(photo)], { type: "image/jpeg" });

async function createClients(baseUrl: string) {
  const [farmer, officer, admin] = await Promise.all([
    signIn(baseUrl, "farmer", 0),
    signIn(baseUrl, "officer", 1),
    signIn(baseUrl, "admin", 2),
  ]);
  const byRole = { farmer, officer, admin };
  return roleOrder.map((role, index) => ({ ...byRole[role], nextPath: index % readPaths[role].length }));
}

async function executeRead(baseUrl: string, client: VirtualClient, path: string, samples: Sample[], errors: PhaseResult["failures"], record: boolean) {
  const started = performance.now();
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Accept: "application/json", Cookie: client.cookie, Origin: authOriginValue, "x-vektor-account": client.accountId },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    await response.arrayBuffer();
    const elapsedMs = performance.now() - started;
    if (response.status >= 500) errors.status5xx++;
    else if (!response.ok) errors.other++;
    else if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) errors.other++;
    if (record) samples.push({ path, elapsedMs });
  } catch {
    errors.timeout++;
  }
}

async function executeWrite(baseUrl: string, client: VirtualClient, samples: Sample[], errors: PhaseResult["failures"], record: boolean) {
  const id = randomUUID();
  reportIds.add(id);
  const form = new FormData();
  form.set("report", JSON.stringify({
    id,
    observedAt: new Date(Date.now() - 5000).toISOString(),
    longitude: point.longitude,
    latitude: point.latitude,
    crop: "chili",
    finding: "disease_powdery_mildew",
    notes: "Catatan singkat untuk uji beban lokal.",
  }));
  form.set("photo", photoBlob, "beban.jpg");
  const started = performance.now();
  try {
    const response = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: {
        Origin: authOriginValue,
        Cookie: client.cookie,
        "x-vektor-account": client.accountId,
        "x-vektor-dataset": datasetId,
      },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    const value: unknown = await response.json().catch(() => null);
    if (!response.ok || !value || typeof value !== "object" || !("id" in value)) {
      if (response.status >= 500) errors.status5xx++;
      else errors.other++;
    }
    if (record) samples.push({ path: "POST /api/reports", elapsedMs: performance.now() - started });
  } catch {
    errors.timeout++;
  }
}

async function runInference(baseUrl: string, cookie: string) {
  const form = new FormData();
  form.set("file", photoBlob, "inference.jpg");
  const response = await fetch(`${baseUrl}/api/ai/predict`, {
    method: "POST",
    headers: { Origin: authOriginValue, Cookie: cookie },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object" || !("modelVersion" in body)) {
    throw new Error(`Warm inference failed with HTTP ${response.status}.`);
  }
}

async function measuredPhase(baseUrl: string, profile: "baseline" | "candidate", round: number, clients: VirtualClient[], users: number, soak = false) {
  const warmMs = 30_000;
  const measuredMs = soak
    ? (loadProfile === "quick" ? 3 : 10) * 60_000
    : (loadProfile === "quick" ? 60 : 90) * 1000;
  const warmUntil = Date.now() + warmMs;
  const finishedAt = warmUntil + measuredMs;
  const samples: Sample[] = [];
  const inference: number[] = [];
  const errors: PhaseResult["failures"] = { status5xx: 0, timeout: 0, other: 0 };
  let inferencesInFlight = 0;
  const tasks = clients.slice(0, users).map(async (client, index) => {
    let sequence = 0;
    while (Date.now() < finishedAt) {
      const rolePaths = readPaths[client.role];
      const path = rolePaths[client.nextPath++ % rolePaths.length]!;
      const measured = Date.now() >= warmUntil;
      await executeRead(baseUrl, client, path, samples, errors, measured);
      sequence++;
      if (client.role === "farmer" && sequence % 17 === 0) {
        await executeWrite(baseUrl, client, samples, errors, measured);
      }
      if (client.role === "farmer" && index < 2 && sequence % 31 === 0 && inferencesInFlight < 2) {
        inferencesInFlight++;
        const started = performance.now();
        try {
          await runInference(baseUrl, client.cookie);
          if (Date.now() >= warmUntil) inference.push(performance.now() - started);
        } catch {
          errors.other++;
        } finally {
          inferencesInFlight--;
        }
      }
      await Bun.sleep(1000);
    }
  });
  await Promise.all(tasks);
  const result = summarize(profile, round, users, soak, measuredMs / 1000, samples, inference, errors);
  phases.push(result);
  return result;
}

async function prepareProfile(baseUrl: string, existingClients?: VirtualClient[]) {
  const clients = existingClients ?? await createClients(baseUrl);
  const farmer = clients.find((client) => client.role === "farmer");
  if (!farmer) throw new Error("A farmer session is required for load measurements.");
  await runInference(baseUrl, farmer.cookie);
  await Promise.all([runInference(baseUrl, farmer.cookie), runInference(baseUrl, farmer.cookie)]);
  return clients;
}

async function cleanupWriteFixtures() {
  const ids = [...reportIds];
  if (!ids.length) return;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return;
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 2 }) });
  try {
    await client.report.deleteMany({ where: { ownerId: farmerId, clientId: { in: ids } } });
  } finally {
    await client.$disconnect();
  }
}

async function writeReport() {
  if (!outputPath) return;
  await mkdir(dirname(outputPath), { recursive: true });
  const body = {
    loadProfile,
    candidateDigest,
    baselineDigest,
    phases,
    failures,
  };
  await writeFile(outputPath, `${JSON.stringify(body, null, 2)}\n`);
}

try {
  console.log(`Load profile: ${loadProfile} (${loadRounds} round${loadRounds === 1 ? "" : "s"} per image).`);
  const baselineClients = await prepareProfile(baselineUrl);
  const candidateClients = await prepareProfile(candidateUrl, baselineClients.map((client) => ({ ...client, nextPath: 0 })));

  for (let round = 1; round <= loadRounds; round++) {
    for (const users of [2, 4, 8]) {
      await measuredPhase(baselineUrl, "baseline", round, baselineClients, users);
      await writeReport();
    }
  }
  if (loadProfile === "full") {
    await measuredPhase(baselineUrl, "baseline", loadRounds, baselineClients, 4, true);
    await writeReport();
  }
  for (let round = 1; round <= loadRounds; round++) {
    for (const users of [2, 4, 8]) {
      await measuredPhase(candidateUrl, "candidate", round, candidateClients, users);
      await writeReport();
    }
  }
  await measuredPhase(candidateUrl, "candidate", loadRounds, candidateClients, 4, true);
  await writeReport();
} catch (error) {
  failures.push(error instanceof Error ? error.message : "Unexpected load runner failure.");
} finally {
  await cleanupWriteFixtures().catch(() => failures.push("Could not clean up temporary load report fixtures."));
}

const baselineResults = phases.filter((phase) => phase.profile === "baseline");
const candidateResults = phases.filter((phase) => phase.profile === "candidate");
const comparison: Record<string, { baselineP95Ms: number; candidateP95Ms: number; thresholdMs: number; regression: boolean }> = {};
const allReadPaths = [...new Set(baselineResults.flatMap((phase) => Object.keys(phase.p95MsByPath)).filter((path) => path.startsWith("/")))];
for (const path of allReadPaths) {
  const baselineP95Ms = median(baselineResults.map((phase) => phase.p95MsByPath[path]).filter((value): value is number => Number.isFinite(value)));
  const candidateP95Ms = median(candidateResults.map((phase) => phase.p95MsByPath[path]).filter((value): value is number => Number.isFinite(value)));
  const thresholdMs = Math.max(baselineP95Ms * 1.25, baselineP95Ms + 150);
  comparison[path] = { baselineP95Ms, candidateP95Ms, thresholdMs, regression: candidateP95Ms > thresholdMs };
}
const baselineInference = median(baselineResults.map((phase) => phase.inferenceP95Ms).filter((value): value is number => value !== null));
const candidateInference = median(candidateResults.map((phase) => phase.inferenceP95Ms).filter((value): value is number => value !== null));
const inferenceThreshold = Math.max(baselineInference * 1.25, baselineInference + 500);
const inferenceComparison = {
  baselineP95Ms: baselineInference,
  candidateP95Ms: candidateInference,
  thresholdMs: inferenceThreshold,
  regression: candidateInference > inferenceThreshold,
};
const totalErrors = phases.reduce((total, phase) => ({
  status5xx: total.status5xx + phase.failures.status5xx,
  timeout: total.timeout + phase.failures.timeout,
  other: total.other + phase.failures.other,
}), { status5xx: 0, timeout: 0, other: 0 });
if (totalErrors.status5xx || totalErrors.timeout || totalErrors.other) failures.push(`Load phases had unexpected responses: ${JSON.stringify(totalErrors)}.`);
if (!baselineResults.length || !candidateResults.length) failures.push("A valid baseline or candidate data set was not measured.");
if (Object.values(comparison).some(({ regression }) => regression) || inferenceComparison.regression) failures.push("Candidate p95 latency exceeded the configured regression threshold.");

await writeReport();
const final = {
  loadProfile,
  roundsPerImage: loadRounds,
  baselineDigest,
  candidateDigest,
  phases,
  comparison,
  inferenceComparison,
  totalErrors,
  failures,
  result: failures.length ? "failed" : "passed",
};
if (outputPath) await writeFile(outputPath, `${JSON.stringify(final, null, 2)}\n`);
console.log(JSON.stringify(final, null, 2));
if (failures.length) process.exitCode = 1;
