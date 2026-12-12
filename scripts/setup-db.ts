import { requireJurySeedTarget, seedDemo } from "./seed";

const args = process.argv.slice(2);
const jury = args[0] === "--jury";
if (args.length) {
  if (args.length !== 1 || !jury) throw new Error("Jalankan setup tanpa argumen atau dengan --jury.");
  requireJurySeedTarget();
}

const migration = Bun.spawn([process.execPath, "run", "db:migrate"], {
  stdin: "ignore",
  stdout: "inherit",
  stderr: "inherit",
});
if ((await migration.exited) !== 0) throw new Error("Migrasi database gagal.");

await seedDemo({ onlyIfEmpty: true, jury });
