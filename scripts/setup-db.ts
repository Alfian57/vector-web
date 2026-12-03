import { seedDemo } from "./seed";

const migration = Bun.spawn([process.execPath, "run", "db:migrate"], {
  stdin: "ignore",
  stdout: "inherit",
  stderr: "inherit",
});
if ((await migration.exited) !== 0) throw new Error("Migrasi database gagal.");

await seedDemo({ onlyIfEmpty: true });
