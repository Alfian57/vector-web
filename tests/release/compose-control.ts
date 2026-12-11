import { resolve } from "node:path";

function labSettings() {
  const project = process.env.VECTOR_TEST_COMPOSE_PROJECT;
  const composeFile = process.env.VECTOR_TEST_COMPOSE_FILE;
  const envFile = process.env.VECTOR_TEST_COMPOSE_ENV_FILE;
  if (!project || !/^vector-release-[a-z0-9-]+$/.test(project)) {
    throw new Error("Refusing a Docker Compose project outside the vector-release- namespace.");
  }
  if (!composeFile || resolve(composeFile) !== resolve("tests/release/compose.yaml")) {
    throw new Error("Refusing an unexpected release Compose file.");
  }
  if (!envFile || !resolve(envFile).includes("vector-release-")) {
    throw new Error("Refusing an unexpected release Compose environment file.");
  }
  return { project, composeFile, envFile };
}

export async function runReleaseCompose(args: string[]) {
  const { project, composeFile, envFile } = labSettings();
  const command = [
    "docker",
    "compose",
    "--project-name",
    project,
    "--file",
    composeFile,
    "--env-file",
    envFile,
    ...args,
  ];
  const child = Bun.spawn(command, { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    throw new Error(`Release Compose command failed at ${args[0] ?? "operation"} (${exitCode}).\n${stdout}\n${stderr}`);
  }
  return stdout;
}
