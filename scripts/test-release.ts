import { createServer } from "node:net";
import { randomBytes, randomUUID } from "node:crypto";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import sharp from "sharp";

const scenario = process.argv[process.argv.indexOf("--scenario") + 1];
if (!scenario || !["image", "recovery", "rollback", "load"].includes(scenario)) {
  throw new Error("Usage: bun run test:release --scenario image|recovery|rollback|load");
}

const image = process.env.VECTOR_TEST_IMAGE?.trim() ?? "";
const previousImage = process.env.VECTOR_TEST_PREVIOUS_IMAGE?.trim() ?? "";
const imagePattern = /^ghcr\.io\/alfian57\/vector-web-production@sha256:[0-9a-f]{64}$/;
if (!imagePattern.test(image)) throw new Error("VECTOR_TEST_IMAGE must be an immutable production image digest.");
if (["rollback", "load"].includes(scenario) && !imagePattern.test(previousImage)) {
  throw new Error("VECTOR_TEST_PREVIOUS_IMAGE must be an immutable production image digest for this scenario.");
}

const root = process.cwd();
const composeFile = resolve(root, "tests/release/compose.yaml");
const runId = randomUUID().replaceAll("-", "").slice(0, 10);
const project = `vector-release-${scenario}-${runId}`;
const envDirectory = await mkdtemp(join(tmpdir(), "vector-release-"));
const envFile = join(envDirectory, "compose.env");
const artifactDirectory = resolve(root, "release-artifacts", `${scenario}-${new Date().toISOString().replaceAll(":", "-")}-${runId}`);
await mkdir(artifactDirectory, { recursive: true });

async function freePort() {
  const server = createServer();
  await new Promise<void>((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a loopback test port.");
  await new Promise<void>((ok, fail) => server.close((error) => (error ? fail(error) : ok())));
  return address.port;
}

const [dbPort, appPort, appAPort, previousPort, proxyPort] = await Promise.all([
  freePort(), freePort(), freePort(), freePort(), freePort(),
]);
const proxyToken = randomBytes(24).toString("hex");
const adminPassword = randomBytes(20).toString("hex");
const databasePassword = "vector_release_db_test_password";
const baseUrl = `http://127.0.0.1:${appPort}`;
const proxyUrl = `http://127.0.0.1:${proxyPort}`;
const previous = previousImage || image;
const variables: Record<string, string> = {
  VECTOR_TEST_IMAGE: image,
  VECTOR_TEST_PREVIOUS_IMAGE: previous,
  VECTOR_TEST_BASE_URL: proxyUrl,
  VECTOR_TEST_AUTH_SECRET: randomBytes(32).toString("hex"),
  VECTOR_TEST_JURY_END_AT: new Date(Date.now() + 14 * 86_400_000).toISOString(),
  VECTOR_TEST_DB_PASSWORD: databasePassword,
  VECTOR_TEST_ADMIN_PASSWORD: adminPassword,
  VECTOR_TEST_DB_PORT: String(dbPort),
  VECTOR_TEST_APP_PORT: String(appPort),
  VECTOR_TEST_APP_A_PORT: String(appAPort),
  VECTOR_TEST_PREVIOUS_APP_PORT: String(previousPort),
  VECTOR_TEST_APP_DATABASE: scenario === "rollback" ? "vector_web_jury_restore" : "vector_web_jury",
  VECTOR_TEST_APP_DATASET: scenario === "rollback" ? "vector-web" : "vector-web-jury-2026",
  VECTOR_TEST_PREVIOUS_DATABASE: scenario === "rollback" ? "vector_web_jury_restore" : "vector_web_jury",
};
await writeFile(envFile, `${Object.entries(variables).map(([key, value]) => `${key}=${value}`).join("\n")}\n`, { mode: 0o600 });

process.env.VECTOR_TEST_COMPOSE_PROJECT = project;
process.env.VECTOR_TEST_COMPOSE_FILE = composeFile;
process.env.VECTOR_TEST_COMPOSE_ENV_FILE = envFile;
process.env.VECTOR_PROXY_CONTROL_TOKEN = proxyToken;
process.env.VECTOR_PROXY_PORT = String(proxyPort);
process.env.VECTOR_PROXY_TARGET_A = `http://127.0.0.1:${appAPort}`;
process.env.VECTOR_PROXY_TARGET_B = baseUrl;
process.env.VECTOR_PROXY_TARGET_PREVIOUS = `http://127.0.0.1:${previousPort}`;
process.env.VEKTOR_DATASET_B_DATABASE_URL = `postgresql://vector_web_jury:${databasePassword}@127.0.0.1:${dbPort}/vector_web_jury`;
process.env.DATABASE_URL = process.env.VEKTOR_DATASET_B_DATABASE_URL;
process.env.VEKTOR_EXPECTED_DATABASE = variables.VECTOR_TEST_APP_DATABASE;
process.env.VEKTOR_DATASET_ID = variables.VECTOR_TEST_APP_DATASET;
process.env.VEKTOR_JURY_END_AT = variables.VECTOR_TEST_JURY_END_AT;
process.env.VECTOR_TEST_IMAGE = image;
process.env.VECTOR_TEST_PREVIOUS_IMAGE = previous;

const compose = ["docker", "compose", "--project-name", project, "--file", composeFile, "--env-file", envFile];
const children: ReturnType<typeof Bun.spawn>[] = [];
const stages: Array<{ name: string; result: "passed" | "failed" | "pending"; detail?: string }> = [];

async function command(args: string[], options: { capture?: boolean; stdin?: ReturnType<typeof Bun.file>; stdoutFile?: string; env?: Record<string, string | undefined> } = {}) {
  const child = Bun.spawn(args, {
    stdin: options.stdin ?? "ignore",
    stdout: options.stdoutFile ? Bun.file(options.stdoutFile) : options.capture ? "pipe" : "inherit",
    stderr: options.capture ? "pipe" : "inherit",
    env: options.env ?? process.env,
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    options.capture && child.stdout instanceof ReadableStream ? new Response(child.stdout).text() : Promise.resolve(""),
    options.capture && child.stderr instanceof ReadableStream ? new Response(child.stderr).text() : Promise.resolve(""),
  ]);
  if (code !== 0) {
    const output = options.capture ? `\n${stdout}\n${stderr}` : "";
    throw new Error(`Command failed with exit code ${code}: ${args[0]}${output}`);
  }
  return stdout;
}

async function runCompose(args: string[], capture = false) {
  return command([...compose, ...args], { capture });
}

async function stage(name: string, action: () => Promise<void>) {
  process.stdout.write(`\n[release:${scenario}] ${name}\n`);
  const row = { name, result: "pending" as const };
  stages.push(row);
  try {
    await action();
    (row as { result: "passed" | "failed" | "pending" }).result = "passed";
  } catch (error) {
    (row as { result: "passed" | "failed" | "pending" }).result = "failed";
    (row as { detail?: string }).detail = error instanceof Error ? error.message : "Unexpected failure";
    throw error;
  }
}

async function waitForHttp(url: string, description: string, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  let status: number | undefined;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(5_000) });
      status = response.status;
      if (response.ok) return response;
    } catch {
      // Container is still starting or temporarily unavailable.
    }
    await Bun.sleep(1000);
  }
  throw new Error(`Timed out waiting for ${description}${status ? ` (last HTTP ${status})` : ""}.`);
}

async function startProxy(initialTarget: "a" | "b" | "previous" = "b") {
  const child = Bun.spawn([process.execPath, "scripts/release-proxy.ts"], {
    stdin: "ignore", stdout: "inherit", stderr: "inherit", env: process.env,
  });
  children.push(child);
  const deadline = Date.now() + 20_000;
  let selected = false;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${proxyUrl}/__vector-test/switch`, {
        method: "POST",
        headers: { "x-vector-proxy-token": proxyToken, "Content-Type": "application/json" },
        body: JSON.stringify({ target: initialTarget }),
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        selected = true;
        break;
      }
    } catch {
      // The proxy process may need a moment to bind its loopback port.
    }
    await Bun.sleep(250);
  }
  if (!selected) throw new Error("Could not select the initial loopback release target.");
  await waitForHttp(`${proxyUrl}/api/session`, "selected loopback release target");
}

async function switchProxy(target: "a" | "b" | "previous") {
  const response = await fetch(`${proxyUrl}/__vector-test/switch`, {
    method: "POST",
    headers: { "x-vector-proxy-token": proxyToken, "Content-Type": "application/json" },
    body: JSON.stringify({ target }),
  });
  if (!response.ok) throw new Error(`Could not switch loopback release proxy to ${target}.`);
}

async function psql(database: string, sql: string, user = "vector_release_admin") {
  return runCompose(["exec", "-T", "db", "psql", "-v", "ON_ERROR_STOP=1", "-U", user, "-d", database, "-c", sql], true);
}

async function insertFreshWeather(database: string, user: string) {
  await psql(database, `INSERT INTO local_weather (only_row, observed_at, fetched_at, wind_speed, wind_direction, humidity)
    VALUES (true, now(), now(), 4, 90, 70)
    ON CONFLICT (only_row) DO UPDATE SET observed_at=now(), fetched_at=now(), wind_speed=4, wind_direction=90, humidity=70`, user);
}

function runtimeEnvironment(databaseUrl: string, database: string, dataset: string, jury = false) {
  return {
    ...process.env,
    DATABASE_URL: databaseUrl,
    VEKTOR_TEST_SEED_URL: databaseUrl,
    VEKTOR_EXPECTED_DATABASE: database,
    VEKTOR_DATASET_ID: dataset,
    VEKTOR_JURY_END_AT: jury ? variables.VECTOR_TEST_JURY_END_AT : "",
    BETTER_AUTH_URL: proxyUrl,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  };
}

async function prepareImageLab() {
  await stage("start isolated PostGIS", async () => {
    await runCompose(["up", "-d", "db"]);
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      const ready = await runCompose(["exec", "-T", "db", "pg_isready", "-U", "vector_release_admin", "-d", "postgres"], true).then(() => true, () => false);
      if (ready) return;
      await Bun.sleep(1000);
    }
    throw new Error("PostGIS did not become ready within 90 seconds.");
  });

  await stage("migrate and seed jury dataset with the candidate image", async () => {
    await psql("postgres", "ALTER ROLE vector_web_jury SUPERUSER; ALTER ROLE vector_app SUPERUSER;");
    await runCompose(["run", "--rm", "--no-deps", "setup"]);
    const appAUrl = `postgresql://vector_app:vector_app_test_password@127.0.0.1:${dbPort}/vektor_test`;
    const envA = runtimeEnvironment(appAUrl, "vektor_test", "vector-web");
    await command([process.execPath, "scripts/setup-db.ts"], { env: envA });
    await psql("postgres", "ALTER ROLE vector_web_jury NOSUPERUSER; ALTER ROLE vector_app NOSUPERUSER;");
    await insertFreshWeather("vector_web_jury", "vector_release_admin");
    await insertFreshWeather("vektor_test", "vector_release_admin");
  });

  await stage("verify database targets, migrations, schema, and app permissions", async () => {
    await runCompose(["run", "--rm", "--no-deps", "app", "bun", "scripts/check-release-schema.ts"]);
    await runCompose(["run", "--rm", "--no-deps", "app-a", "bun", "scripts/check-release-schema.ts"]);
  });

  await stage("start candidate web and worker services", async () => {
    await runCompose(["up", "-d", "app", "app-a", "worker"]);
    await waitForHttp(`${baseUrl}/release.json`, "candidate release marker");
    const actual = await fetch(`${baseUrl}/release.json`, { cache: "no-store" }).then((response) => response.json()) as { commit?: string };
    const expected = process.env.GITHUB_SHA;
    if (expected && actual.commit !== expected) throw new Error("Candidate container does not serve the workflow commit SHA.");
    await waitForHttp(`http://127.0.0.1:${appAPort}/release.json`, "legacy dataset app");
    await startProxy("b");
  });
}

function smokeEnvironment(url: string, dataset: string, sha = process.env.GITHUB_SHA ?? "unknown") {
  return {
    ...process.env,
    SMOKE_BASE_URL: url,
    SMOKE_EXPECTED_SHA: sha,
    SMOKE_EXPECTED_DATASET: dataset,
    SMOKE_FARMER_EMAIL: "petani@gmail.com",
    SMOKE_FARMER_PASSWORD: "password",
    SMOKE_OFFICER_EMAIL: "petugas@gmail.com",
    SMOKE_OFFICER_PASSWORD: "password",
    SMOKE_ADMIN_EMAIL: "admin@gmail.com",
    SMOKE_ADMIN_PASSWORD: "password",
  };
}

async function signIn(url: string, email: string) {
  const origin = new URL(url).origin;
  const response = await fetch(new URL("/api/auth/sign-in/email", url), {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password: "password" }),
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Demo account sign-in failed (HTTP ${response.status}).`);
  const cookies = response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).filter(Boolean).join("; ");
  if (!cookies) throw new Error("Demo account sign-in returned no session cookie.");
  return cookies;
}

async function verifyStaticPwaAssets(cookie: string) {
  const manifestResponse = await fetch(`${proxyUrl}/manifest.webmanifest`);
  if (!manifestResponse.ok) throw new Error(`Manifest request returned HTTP ${manifestResponse.status}.`);
  const manifest = await manifestResponse.json() as { icons?: Array<{ src?: string }> };
  for (const path of ["/icon-192.png", "/icon-512.png", "/sw.js"]) {
    const response = await fetch(new URL(path, proxyUrl), { cache: "no-store" });
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}.`);
    if (path === "/sw.js" && !response.headers.get("content-type")?.toLowerCase().includes("javascript")) {
      throw new Error("Service worker response does not have a JavaScript content type.");
    }
  }
  if (!manifest.icons?.some((icon) => icon.src === "/icon-192.png") || !manifest.icons.some((icon) => icon.src === "/icon-512.png")) {
    throw new Error("PWA manifest does not declare both required icons.");
  }
  const packageResponse = await fetch(`${proxyUrl}/api/map-package`, { headers: { Cookie: cookie } });
  if (!packageResponse.ok) throw new Error(`Map package metadata returned HTTP ${packageResponse.status}.`);
  const metadata = await packageResponse.json() as { url?: string; bytes?: number };
  if (!metadata.url || !Number.isSafeInteger(metadata.bytes) || (metadata.bytes ?? 0) <= 0) throw new Error("Map package metadata is invalid.");
  const mapResponse = await fetch(new URL(metadata.url, proxyUrl));
  const map = new Uint8Array(await mapResponse.arrayBuffer());
  if (!mapResponse.ok || map.byteLength !== metadata.bytes || new TextDecoder().decode(map.slice(0, 7)) !== "PMTiles") {
    throw new Error("Candidate PMTiles package failed its byte count or signature check.");
  }
}

async function verifyRadarWorker() {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, max: 2 }) });
  try {
    const fixture = await client.$queryRaw<Array<{ id: string; district_id: string; crop: string; finding: string; count: number; last_success_at: Date | null }>>`
      SELECT r.id, r.district_id, r.crop::text, r.finding::text, c.count, j.last_success_at
      FROM reports r
      JOIN activity_logs seed ON seed.id = 'f2dd2def-2336-4c5c-ae1e-0000000002bc'::uuid
      JOIN radar_counts c ON c.district_id = r.district_id AND c.crop = r.crop AND c.finding = r.finding
      LEFT JOIN worker_job_status j ON j.job = 'radar'
      WHERE r.is_demo AND r.status = 'verified' AND r.finding NOT IN ('healthy', 'unknown')
        AND r.observed_at BETWEEN seed.created_at - INTERVAL '7 days' AND seed.created_at
        AND NOT EXISTS (SELECT 1 FROM survey_reports sr WHERE sr.report_id = r.id)
      ORDER BY r.observed_at DESC LIMIT 1
    `;
    const row = fixture[0];
    if (!row || row.count < 1) throw new Error("No eligible simulated report exists for the worker transition check.");
    await client.$executeRaw`UPDATE reports SET status='rejected', reviewed_at=now(), review_note='Release worker fixture' WHERE id=${row.id}::uuid`;
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      await Bun.sleep(1500);
      const [counts] = await client.$queryRaw<Array<{ count: number | null; last_success_at: Date | null }>>`
        SELECT (SELECT count FROM radar_counts WHERE district_id=${row.district_id} AND crop=${row.crop}::crop AND finding=${row.finding}::finding) AS count,
          (SELECT last_success_at FROM worker_job_status WHERE job='radar') AS last_success_at
      `;
      const previous = row.last_success_at?.getTime() ?? 0;
      if ((counts?.last_success_at?.getTime() ?? 0) > previous && (counts?.count ?? 0) === row.count - 1) return;
    }
    throw new Error("Radar worker did not recalculate the changed fixture within 90 seconds.");
  } finally {
    await client.$disconnect();
  }
}

async function runPlaywright(files: string[], url: string, env: Record<string, string | undefined>) {
  await command([process.execPath, "x", "playwright", "test", "--project=chromium", ...files], {
    env: { ...process.env, ...env, E2E_BASE_URL: url },
  });
}

async function runImageScenario() {
  await prepareImageLab();
  const farmerCookieFile = join(envDirectory, "smoke-farmer-cookie");
  const adminCookieFile = join(envDirectory, "smoke-admin-cookie");
  let benchmarkCookie = "";
  let adminCookie = "";
  await stage("authenticated three-role smoke on both prepared datasets", async () => {
    await switchProxy("b");
    await command([process.execPath, "scripts/smoke-release.ts"], {
      env: {
        ...smokeEnvironment(proxyUrl, "vector-web-jury-2026"),
        SMOKE_FARMER_COOKIE_FILE: farmerCookieFile,
        SMOKE_ADMIN_COOKIE_FILE: adminCookieFile,
      },
    });
    benchmarkCookie = (await readFile(farmerCookieFile, "utf8")).trim();
    adminCookie = (await readFile(adminCookieFile, "utf8")).trim();
    if (!benchmarkCookie) throw new Error("The authenticated smoke did not retain its farmer session for image checks.");
    if (!adminCookie) throw new Error("The authenticated smoke did not retain its admin session for the publishing check.");
    await switchProxy("a");
    await command([process.execPath, "scripts/smoke-release.ts"], { env: smokeEnvironment(proxyUrl, "vector-web") });
    await switchProxy("b");
  });
  await stage("writable media volume, ONNX inference, PMTiles, manifest, icons, and service worker", async () => {
    await runCompose(["exec", "-T", "app", "sh", "-lc", "test -w /app/uploads"]);
    await verifyStaticPwaAssets(benchmarkCookie);
    await command([process.execPath, "scripts/benchmark-plant-ai-http.ts"], {
      env: {
        ...smokeEnvironment(baseUrl, "vector-web-jury-2026"),
        PLANT_AI_BENCH_URL: proxyUrl,
        PLANT_AI_BENCH_COOKIE: benchmarkCookie,
        PLANT_AI_BENCH_ROUNDS: "1",
        PLANT_AI_BENCH_WARMUPS: "0",
        PLANT_AI_BENCH_OUT: join(artifactDirectory, "plant-ai.json"),
      },
    });
  });
  await stage("Admin publishes an article and visitor reads it after going offline", async () => {
    await runPlaywright(["tests/e2e/release-image.spec.ts"], proxyUrl, {
      VECTOR_RELEASE_IMAGE_SMOKE: "1",
      VECTOR_RELEASE_ADMIN_COOKIE: adminCookie,
    });
  });
  await stage("worker recomputes Radar after direct fixture change", verifyRadarWorker);
  await stage("same-origin PWA upgrade and dataset isolation", async () => {
    await switchProxy("a");
    await runPlaywright(["tests/e2e/pwa-upgrade.spec.ts"], proxyUrl, { VECTOR_DATASET_SWITCH_TEST: "1" });
    await switchProxy("b");
  });
}

async function runRecoveryScenario() {
  await prepareImageLab();
  await stage("exercise database outage, offline queue recovery, and app/worker restart", async () => {
    await runPlaywright(["tests/e2e/release-recovery.spec.ts"], proxyUrl, { VECTOR_RELEASE_RECOVERY: "1" });
  });
}

async function spawnPipe(args: string[], outputFile: string, stdinFile?: string) {
  const child = Bun.spawn(args, {
    stdin: stdinFile ? Bun.file(stdinFile) : "ignore",
    stdout: outputFile ? Bun.file(outputFile) : "ignore",
    stderr: "pipe",
  });
  const [code, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  if (code !== 0) throw new Error(`Database backup operation failed (${code}). ${stderr}`);
}

async function dbManifest(databaseUrl: string) {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, max: 2 }) });
  try {
    const [users, reports, surveys, surveyReports, articles, photos] = await Promise.all([
      client.user.count(),
      client.report.count(),
      client.survey.count(),
      client.surveyReport.count(),
      client.educationArticle.groupBy({ by: ["status"], _count: { _all: true }, orderBy: { status: "asc" } }),
      client.$queryRaw<Array<{ report_id: string; image: Uint8Array }>>`SELECT report_id, image FROM report_photos ORDER BY report_id LIMIT 1`,
    ]);
    const { createHash } = await import("node:crypto");
    return {
      users,
      reports,
      surveys,
      surveyReports,
      articles: Object.fromEntries(articles.map((entry) => [entry.status, entry._count._all])),
      firstPhoto: photos[0] ? { reportId: photos[0].report_id, sha256: createHash("sha256").update(photos[0].image).digest("hex") } : null,
    };
  } finally {
    await client.$disconnect();
  }
}

async function createCandidateReport(url: string, databaseUrl: string, cookie: string) {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, max: 2 }) });
  try {
    const [point] = await client.$queryRaw<Array<{ longitude: number; latitude: number }>>`
      SELECT ST_X(ST_PointOnSurface(geom)) AS longitude, ST_Y(ST_PointOnSurface(geom)) AS latitude
      FROM districts WHERE id='32-15-04'
    `;
    if (!point) throw new Error("Restored report fixture district is missing.");
    const id = randomUUID();
    const photoBytes = await sharp("public/education/thumbnails/chili-observation.webp").jpeg({ quality: 82 }).toBuffer();
    const form = new FormData();
    form.set("report", JSON.stringify({
      id,
      observedAt: new Date(Date.now() - 5000).toISOString(),
      longitude: point.longitude,
      latitude: point.latitude,
      crop: "chili",
      finding: "disease_powdery_mildew",
      notes: "Catatan tulis setelah restore untuk uji rilis.",
    }));
    form.set("photo", new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }), "restore-write.jpg");
    const response = await fetch(`${url}/api/reports`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: new URL(url).origin, "x-vektor-account": "vektor-demo-farmer-petani", "x-vektor-dataset": "vector-web" },
      body: form,
    });
    if (!response.ok) throw new Error(`Candidate report write after restore returned HTTP ${response.status}.`);
    const saved = await client.report.findFirst({ where: { ownerId: "vektor-demo-farmer-petani", clientId: id }, select: { id: true, photo: { select: { image: true } } } });
    if (!saved?.photo?.image.byteLength) throw new Error("Candidate report write or photo was not persisted after restore.");
    return id;
  } finally {
    await client.$disconnect();
  }
}

async function runRollbackScenario() {
  await stage("start isolated PostGIS and prepare prior-image fixture", async () => {
    await runCompose(["up", "-d", "db"]);
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (await runCompose(["exec", "-T", "db", "pg_isready", "-U", "vector_release_admin", "-d", "postgres"], true).then(() => true, () => false)) break;
      await Bun.sleep(1000);
    }
    const previousUrl = `postgresql://vector_app:vector_app_test_password@postgres-db:5432/vektor_test`;
    await command([...compose, "run", "--rm", "--no-deps", "-e", `DATABASE_URL=${previousUrl}`, "-e", `VEKTOR_TEST_SEED_URL=${previousUrl}`, "-e", "VEKTOR_EXPECTED_DATABASE=vektor_test", "-e", "VEKTOR_DATASET_ID=vector-web", "-e", "VEKTOR_JURY_END_AT=", "--entrypoint", "bun", "app", "scripts/setup-db.ts"]);
    await insertFreshWeather("vektor_test", "vector_release_admin");
  });

  const sourceUrl = `postgresql://vector_app:vector_app_test_password@127.0.0.1:${dbPort}/vektor_test`;
  const restoreUrl = `postgresql://vector_web_jury:${databasePassword}@127.0.0.1:${dbPort}/vector_web_jury_restore`;
  const dumpFile = join(envDirectory, "source.dump");
  await stage("dump, restore, and compare fixture manifest", async () => {
    const expected = await dbManifest(sourceUrl);
    await spawnPipe(["docker", "compose", "--project-name", project, "--file", composeFile, "--env-file", envFile, "exec", "-T", "db", "pg_dump", "-Fc", "-U", "vector_release_admin", "-d", "vektor_test"], dumpFile);
    await psql("vector_web_jury_restore", "CREATE EXTENSION IF NOT EXISTS postgis;", "vector_release_admin");
    await spawnPipe(["docker", "compose", "--project-name", project, "--file", composeFile, "--env-file", envFile, "exec", "-T", "db", "pg_restore", "--exit-on-error", "--no-owner", "--no-privileges", "-U", "vector_release_admin", "-d", "vector_web_jury_restore"], "", dumpFile);
    await psql("vector_web_jury_restore", "GRANT ALL ON SCHEMA public TO vector_web_jury; GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO vector_web_jury; GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO vector_web_jury;", "vector_release_admin");
    await psql("postgres", "ALTER ROLE vector_web_jury NOSUPERUSER;", "vector_release_admin");
    const restored = await dbManifest(restoreUrl);
    await writeFile(join(artifactDirectory, "restore-manifest.json"), `${JSON.stringify({ expected, restored }, null, 2)}\n`);
    if (JSON.stringify(restored) !== JSON.stringify(expected)) throw new Error("Restored fixture manifest does not match the source.");
  });

  await stage("apply candidate migrations to the restored database and verify candidate reads/writes", async () => {
    await runCompose(["run", "--rm", "--no-deps", "app", "bun", "scripts/migrate.ts"]);
    await runCompose(["up", "-d", "app", "worker"]);
    await waitForHttp(`${baseUrl}/release.json`, "candidate image on restored database");
    await startProxy("b");
    const rollbackCookieFiles = {
      farmer: join(envDirectory, "rollback-smoke-farmer-cookie"),
      officer: join(envDirectory, "rollback-smoke-officer-cookie"),
      admin: join(envDirectory, "rollback-smoke-admin-cookie"),
    };
    await command([process.execPath, "scripts/smoke-release.ts"], {
      env: {
        ...smokeEnvironment(proxyUrl, "vector-web"),
        SMOKE_FARMER_COOKIE_FILE: rollbackCookieFiles.farmer,
        SMOKE_OFFICER_COOKIE_FILE: rollbackCookieFiles.officer,
        SMOKE_ADMIN_COOKIE_FILE: rollbackCookieFiles.admin,
      },
    });
    const rollbackCookies = {
      farmer: (await readFile(rollbackCookieFiles.farmer, "utf8")).trim(),
      officer: (await readFile(rollbackCookieFiles.officer, "utf8")).trim(),
      admin: (await readFile(rollbackCookieFiles.admin, "utf8")).trim(),
    };
    if (Object.values(rollbackCookies).some((cookie) => !cookie)) throw new Error("The authenticated smoke did not retain all role sessions for rollback checks.");
    const response = await fetch(`${proxyUrl}/api/radar`, { headers: { Cookie: rollbackCookies.farmer } });
    if (!response.ok) throw new Error(`Candidate API read failed after restore (HTTP ${response.status}).`);
    const reportId = await createCandidateReport(proxyUrl, restoreUrl, rollbackCookies.farmer);
    await writeFile(join(artifactDirectory, "restore-candidate.json"), `${JSON.stringify({ candidateRead: true, candidateWrite: reportId, candidateDigest: image }, null, 2)}\n`);
  });

  await stage("classify prior-image compatibility against the migrated restore", async () => {
    const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: restoreUrl, max: 2 }) });
    const priorWorker = await client.workerJobStatus.findUnique({ where: { job: "radar" }, select: { lastSuccessAt: true } });
    await client.$disconnect();
    await runCompose(["stop", "worker"]);
    await runCompose(["up", "-d", "app-previous", "worker-previous"]);
    await waitForHttp(`http://127.0.0.1:${previousPort}/release.json`, "previous web image on restored database");
    await switchProxy("previous");
    const result = await legacyCompatibility(`http://127.0.0.1:${previousPort}`, priorWorker?.lastSuccessAt ?? null, rollbackCookies);
    await switchProxy("b");
    let offlineProfile = false;
    try {
      await runPlaywright(["tests/e2e/release-rollback-pwa.spec.ts"], proxyUrl, {
        VECTOR_RELEASE_ROLLBACK_PWA: "1",
        VECTOR_PROXY_CONTROL_TOKEN: proxyToken,
      });
      offlineProfile = true;
    } catch {
      // A prior client that cannot open the candidate's local database requires a forward fix.
    }
    result.checks.offlineProfile = offlineProfile;
    result.classification = Object.values(result.checks).every(Boolean) ? "image-rollback-compatible" : "forward-fix-required";
    await writeFile(join(artifactDirectory, "rollback-classification.json"), `${JSON.stringify(result, null, 2)}\n`);
    console.log(`Prior image classification: ${result.classification}`);
  });
}

async function legacyCompatibility(
  url: string,
  previousWorkerAt: Date | null,
  cookies: Record<"farmer" | "officer" | "admin", string>,
) {
  const checks: Record<string, boolean> = {};
  for (const [name, path] of [
    ["farmer", "/api/radar"],
    ["officer", "/api/ppl/surveys"],
    ["admin", "/api/admin/overview"],
  ]) {
    try {
      const cookie = cookies[name as keyof typeof cookies];
      const response = await fetch(`${url}${path}`, { headers: { Cookie: cookie, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      checks[name] = response.ok && response.headers.get("content-type")?.includes("application/json") === true;
      await response.body?.cancel();
    } catch {
      checks[name] = false;
    }
  }
  const database = new PrismaClient({ adapter: new PrismaPg({ connectionString: `postgresql://vector_web_jury:${databasePassword}@127.0.0.1:${dbPort}/vector_web_jury_restore`, max: 2 }) });
  try {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      const worker = await database.workerJobStatus.findUnique({ where: { job: "radar" }, select: { lastSuccessAt: true } });
      if (worker?.lastSuccessAt && worker.lastSuccessAt > (previousWorkerAt ?? new Date(0))) {
        checks.worker = true;
        break;
      }
      await Bun.sleep(1500);
    }
  } finally {
    await database.$disconnect();
  }
  return { classification: Object.values(checks).every(Boolean) ? "image-rollback-compatible" : "forward-fix-required", checks };
}

async function runLoadScenario() {
  await prepareImageLab();
  await stage("run mixed load, soak, collect container metrics, and compare immutable image digests", async () => {
    await runCompose(["up", "-d", "app-previous", "worker"]);
    await waitForHttp(`http://127.0.0.1:${previousPort}/release.json`, "previous image for baseline measurements");
    const loadReport = join(artifactDirectory, "load-report.json");
    const metricsFile = join(artifactDirectory, "container-stats.ndjson");
    await writeFile(metricsFile, "");
    const loadChild = Bun.spawn([process.execPath, "scripts/load-release.ts"], {
      stdin: "ignore", stdout: "inherit", stderr: "inherit",
      env: {
        ...process.env,
        RELEASE_BASELINE_URL: `http://127.0.0.1:${previousPort}`,
        RELEASE_CANDIDATE_URL: baseUrl,
        RELEASE_AUTH_ORIGIN: proxyUrl,
        RELEASE_BASELINE_DIGEST: previousImage,
        RELEASE_CANDIDATE_DIGEST: image,
        RELEASE_LOAD_OUT: loadReport,
      },
    });
    children.push(loadChild);
    let done = false;
    const monitor = (async () => {
      while (!done) {
        await Bun.sleep(15_000);
        if (done) return;
        const snapshot = await runCompose(["stats", "--no-stream", "--format", "json"], true).catch(() => "");
        if (snapshot.trim()) await appendFile(metricsFile, `${JSON.stringify({ at: new Date().toISOString(), stats: snapshot.trim() })}\n`);
      }
    })();
    const exitCode = await loadChild.exited;
    done = true;
    await monitor;
    if (exitCode !== 0) throw new Error(`Mixed load runner exited with code ${exitCode}.`);

    const containerIds = (await runCompose(["ps", "-q"], true)).trim().split(/\s+/).filter(Boolean);
    if (containerIds.length) {
      const inspection = await command(["docker", "inspect", "--format", "{{.Name}} {{.RestartCount}} {{.State.OOMKilled}}", ...containerIds], { capture: true });
      await writeFile(join(artifactDirectory, "container-restarts.txt"), inspection);
      const unhealthy = inspection.trim().split("\n").filter((line) => {
        const [, restarts, oomKilled] = line.trim().split(/\s+/);
        return Number(restarts) > 0 || oomKilled === "true";
      });
      if (unhealthy.length) throw new Error("Release lab container restarted or was OOM-killed during the load run.");
    }
  });
}

let failure: unknown;
try {
  if (scenario === "image") await runImageScenario();
  else if (scenario === "recovery") await runRecoveryScenario();
  else if (scenario === "rollback") await runRollbackScenario();
  else await runLoadScenario();
} catch (error) {
  failure = error;
} finally {
  for (const child of children) {
    child.kill("SIGTERM");
    await child.exited.catch(() => {});
  }
  try {
    if (/^vector-release-[a-z0-9-]+$/.test(project) && resolve(composeFile) === resolve("tests/release/compose.yaml")) {
      await command([...compose, "down", "--volumes", "--remove-orphans"], { env: process.env });
    }
  } catch (cleanupError) {
    const message = cleanupError instanceof Error ? cleanupError.message : "Release lab cleanup failed.";
    failure ??= new Error(message);
    console.error(message);
  }
  const summary = {
    scenario,
    candidateImage: image,
    previousImage: previousImage || null,
    commit: process.env.GITHUB_SHA ?? "local",
    dataset: variables.VECTOR_TEST_APP_DATASET,
    results: stages,
    result: failure ? "failed" : "passed",
    manualDeviceStatus: scenario === "image" ? "pending: Android Chrome and iPhone Safari physical device checklist" : undefined,
  };
  await writeFile(join(artifactDirectory, "release-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      `## Release lab · ${scenario}`,
      "",
      `- Candidate: \`${image}\``,
      ...(previousImage ? [`- Previous: \`${previousImage}\``] : []),
      `- Result: **${summary.result}**`,
      "",
      ...stages.map((item) => `- ${item.result === "passed" ? "PASS" : item.result === "failed" ? "FAIL" : "PENDING"} — ${item.name}${item.detail ? `: ${item.detail}` : ""}`),
    ].join("\n");
    await Bun.write(process.env.GITHUB_STEP_SUMMARY, `\n${lines}\n`);
  }
  await rm(envDirectory, { recursive: true, force: true });
}

if (failure) {
  console.error(failure instanceof Error ? failure.message : "Release lab failed.");
  process.exitCode = 1;
} else {
  console.log(`Release scenario '${scenario}' passed. Artifacts: ${artifactDirectory}`);
}
