import { createRequire } from "node:module";

const bun = process.execPath;
const resolve = createRequire(import.meta.url).resolve;
const shutdown = new AbortController();
const processes: Promise<number>[] = [];
const [mode, ...nextArgs] = process.argv.slice(2);

for (const [signal, exitCode] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
] as const) {
  process.once(signal, () => {
    process.exitCode = exitCode;
    shutdown.abort();
  });
}

function run(command: string[], env = process.env) {
  const child = Bun.spawn(command, {
    env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    signal: shutdown.signal,
  });
  processes.push(child.exited);
  return child.exited;
}

async function startAll() {
  if (mode !== "dev" && mode !== "start") {
    throw new Error("Gunakan bun run dev:all atau bun run start:all.");
  }
  const script = `${mode}:all`;
  if (mode === "start") {
    const distDir = process.env.VEKTOR_TEST_NEXT_DIST_DIR || ".next";
    const files = [`${distDir}/BUILD_ID`, "public/sw.js", "public/maplibre-worker.mjs"];
    const present = await Promise.all(files.map((path) => Bun.file(path).exists()));
    if (present.includes(false)) {
      throw new Error("Hasil build belum lengkap. Jalankan bun run build sebelum bun run start:all.");
    }
  }

  if (!(await Bun.file(".env").exists())) {
    throw new Error(`Siapkan .env sesuai README sebelum menjalankan ${script}.`);
  }
  const database = URL.parse(process.env.DATABASE_URL ?? "");
  if (!database || !["127.0.0.1", "localhost"].includes(database.hostname) || database.port !== "5433") {
    throw new Error(`${script} memerlukan DATABASE_URL ke PostgreSQL lokal pada port 5433.`);
  }

  const next = resolve("next/dist/bin/next");
  const steps = [
    {
      name: "Memperbarui Prisma Client",
      command: [bun, "run", "db:generate"],
    },
    {
      name: "Menyalakan PostGIS",
      command: ["docker", "compose", "--env-file", ".env", "-f", "docker/compose.yaml", "up", "-d", "--wait", "db"],
    },
    {
      name: "Menyiapkan database",
      command: [bun, "scripts/setup-db.ts"],
    },
  ];
  if (mode === "dev") {
    steps.push({
      name: "Menyiapkan aset development",
      command: [bun, "run", "dev:prepare"],
    });
  }

  for (const { name, command } of steps) {
    if (shutdown.signal.aborted) return;
    console.log(name);
    const status = await run(command);
    if (shutdown.signal.aborted) return;
    if (status !== 0) throw new Error(`${name} gagal dengan kode ${status}.`);
  }

  const env: NodeJS.ProcessEnv = mode === "start" ? { ...process.env, NODE_ENV: "production" } : process.env;
  const status = await Promise.race([
    run([bun, "scripts/worker.ts"], env),
    run(["node", next, mode, ...nextArgs], env),
  ]);
  if (!shutdown.signal.aborted) process.exitCode = status;
}

try {
  await startAll();
} catch (error) {
  if (!shutdown.signal.aborted) {
    console.error(error instanceof Error ? error.message : "Gagal menjalankan VEKTOR.");
    process.exitCode = 1;
  }
} finally {
  shutdown.abort();
  await Promise.allSettled(processes);
}
