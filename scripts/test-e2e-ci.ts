import { assertSafeTestDatabase } from "../tests/integration/helpers/test-environment";
import { appendFile } from "node:fs/promises";
import { generateVAPIDKeys } from "web-push";

const bun = process.execPath;
const node = "node";
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const shard = process.env.E2E_SHARD;
const project = process.env.E2E_PROJECT ?? "chromium";
const smokeOnly = process.env.E2E_SMOKE_ONLY === "1";
const benchmarkOnly = process.env.E2E_BENCHMARK_ONLY === "1";
const appUrl = new URL(baseURL);
if (appUrl.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(appUrl.hostname)) {
  throw new Error("CI E2E must use an HTTP loopback E2E_BASE_URL.");
}
const appPort = Number(appUrl.port || "80");

const database = assertSafeTestDatabase();
if (database.dbName !== "vektor_test") throw new Error("CI E2E requires the dedicated vektor_test database.");
if (!shard && !smokeOnly && !benchmarkOnly) throw new Error("Set E2E_SHARD to a Playwright shard such as 1/4.");
if (project !== "chromium" && project !== "webkit") throw new Error("E2E_PROJECT must be chromium or webkit.");

const configuredPublicKey = process.env.VAPID_PUBLIC_KEY?.trim();
const configuredPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();
const vapid =
  configuredPublicKey && configuredPrivateKey
    ? { publicKey: configuredPublicKey, privateKey: configuredPrivateKey }
    : generateVAPIDKeys();

const runtimeEnv = {
  ...process.env,
  NODE_ENV: "production",
  BETTER_AUTH_URL: baseURL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "vektor-github-e2e-secret-at-least-32-characters",
  FONNTE_TOKEN: "vektor-e2e",
  FONNTE_TEST_URL: "http://127.0.0.1:18080/send",
  E2E_BASE_URL: baseURL,
  VEKTOR_E2E_SEED: "1",
  VEKTOR_E2E_SEED_URL: process.env.DATABASE_URL,
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT?.trim() || "mailto:e2e@vektor.invalid",
  PLANT_AI_BENCH_URL: baseURL,
  PLANT_AI_BENCH_EMAIL: process.env.PLANT_AI_BENCH_EMAIL ?? "gading@gmail.com",
  PLANT_AI_BENCH_PASSWORD: process.env.PLANT_AI_BENCH_PASSWORD ?? "password",
  PLANT_AI_BENCH_ROUNDS: process.env.PLANT_AI_BENCH_ROUNDS ?? "30",
  PLANT_AI_BENCH_CONCURRENCY: process.env.PLANT_AI_BENCH_CONCURRENCY ?? "1",
  PLANT_AI_BENCH_OUT: "artifacts/plant-ai-benchmark.json",
};

async function runChecked(command: string[], env: Record<string, string | undefined>) {
  const child = Bun.spawn(command, { stdin: "ignore", stdout: "inherit", stderr: "inherit", env });
  const code = await child.exited;
  if (code !== 0) throw new Error(`Command failed (${code}): ${command.join(" ")}`);
}

async function waitForServer(url: string) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`${url}/api/session`);
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await Bun.sleep(500);
  }
  throw new Error(`Timed out waiting for the production server at ${url}`);
}

async function waitForFonnte() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:18080/messages");
      if (response.ok) return;
    } catch {
      // The stub is still starting.
    }
    await Bun.sleep(250);
  }
  throw new Error("Timed out waiting for the Fonnte test stub.");
}

const fonnte = Bun.spawn([bun, "tests/e2e/fonnte-stub.ts"], {
  stdin: "ignore",
  stdout: "inherit",
  stderr: "inherit",
  env: runtimeEnv,
});
let app: ReturnType<typeof Bun.spawn> | undefined;
const startedAt = Date.now();

try {
  await waitForFonnte();
  console.log(`Preparing isolated E2E database ${database.dbName} on port ${database.port}...`);
  await runChecked([bun, "scripts/migrate.ts"], runtimeEnv);
  await runChecked([bun, "scripts/seed.ts"], runtimeEnv);

  console.log("Starting production Next.js server...");
  app = Bun.spawn([node, "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(appPort)], {
    stdin: "ignore",
    stdout: "inherit",
    stderr: "inherit",
    env: runtimeEnv,
  });
  await waitForServer(baseURL);

  if (benchmarkOnly) {
    await runChecked([bun, "run", "ai:benchmark"], {
      ...runtimeEnv,
      PLANT_AI_BENCH_OUT: "artifacts/plant-ai-benchmark-in-process.json",
    });
    await runChecked([bun, "run", "ai:benchmark:http"], runtimeEnv);
  } else {
    const args = ["x", "playwright", "test", `--project=${project}`];
    if (smokeOnly) args.push("tests/e2e/browser-smoke.spec.ts");
    else if (shard) args.push(`--shard=${shard}`);
    await runChecked([bun, ...args], runtimeEnv);
    const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
    console.log(`E2E ${project}${shard ? ` shard ${shard}` : " smoke"} completed in ${elapsedSeconds}s.`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(
        process.env.GITHUB_STEP_SUMMARY,
        `\n### Browser E2E\n\n- Project: ${project}\n- Shard: ${shard ?? "WebKit smoke"}\n- Elapsed: ${elapsedSeconds}s\n`,
      );
    }
  }
} finally {
  if (app) {
    app.kill("SIGTERM");
    await app.exited.catch(() => {});
  }
  fonnte.kill("SIGTERM");
  await fonnte.exited.catch(() => {});
}
