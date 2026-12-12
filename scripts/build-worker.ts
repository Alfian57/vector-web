import { readdir } from "node:fs/promises";
import { homePath, offlineLibraryPath } from "../lib/routes";

const development = process.argv.includes("--dev");
const distDir = process.env.VEKTOR_TEST_NEXT_DIST_DIR ?? ".next";
const build = development ? "dev" : (await Bun.file(`${distDir}/BUILD_ID`).text()).trim();
const staticAssets = development
  ? []
  : (await readdir(`${distDir}/static`, { recursive: true }))
      .filter((path) => /\.(js|css|woff2|woff|ttf)$/.test(path))
      .map((path) => `/_next/static/${path}`);
const assets = [
  homePath,
  offlineLibraryPath,
  "/hero-vector.webp",
  "/botanical-harvest-olive.svg",
  "/botanical-harvest-sage.svg",
  "/botanical-harvest-paper.svg",
  "/botanical-harvest-rice.webp",
  "/botanical-harvest-blades.svg",
  "/padi-pengamatan.webp",
  "/about-sawah-pagi.webp",
  "/about-soft-contour.svg",
  "/workflow-role-contour.svg",
  "/radar-topography.svg",
  "/about-field-edge.svg",
  "/about-preview-radar.webp",
  "/about-preview-laporan.webp",
  "/about-preview-ppl.webp",
  "/sawah-cikampek.webp",
  "/landing-features/map.webp",
  "/landing-features/report.webp",
  "/landing-features/alert.webp",
  "/landing-features/watch.webp",
  "/landing-features/scan.webp",
  "/landing-features/offline.webp",
  "/landing-features/notice.webp",
  "/landing-features/guide.webp",
  "/landing-features/leaf-guide.webp",
  "/education/hero.webp",
  "/education/report.webp",
  "/education/leaf.webp",
  "/education/notebook.webp",
  "/radar-sawah.webp",
  "/manifest.webmanifest",
  "/logo-vector-tunas.webp",
  "/favicon-vector.png",
  "/favicon.ico?v=tunas-4",
  "/favicon-vector.png?v=tunas-4",
  "/icon-192.png",
  "/icon-512.png",
  "/demo-avatars/default.webp",
  "/maps/karawang-districts.geojson",
  "/maplibre-worker.mjs",
  ...staticAssets,
];

const result = await Bun.build({
  entrypoints: ["lib/pwa/service-worker.ts"],
  target: "browser",
  format: "iife",
  minify: !development,
  define: { SW_BUILD: JSON.stringify(build), SW_ASSETS: JSON.stringify(assets) },
});
if (!result.success) throw new Error(result.logs.join("\n"));
await Bun.write(development ? "public/sw-dev.js" : "public/sw.js", result.outputs[0]);
