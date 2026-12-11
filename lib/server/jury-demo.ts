import { z } from "zod";

export const jurySeedId = "f2dd2def-2336-4c5c-ae1e-0000000002bc";

export function isJuryDatabase(url: URL) {
  return (
    ["postgresql:", "postgres:"].includes(url.protocol) &&
    url.hostname === "postgres-db" && url.port === "5432" && url.pathname === "/vector_web_jury" &&
    url.username === "vector_web_jury" && Boolean(url.password)
  );
}

export function isIsolatedSeedDatabase(url: URL, connection: string) {
  const loopback = ["localhost", "127.0.0.1"].includes(url.hostname) && url.port !== "5433";
  const releaseCompose = url.hostname === "postgres-db" && url.port === "5432" && url.username === "vector_app";
  return (loopback || releaseCompose) &&
    ["/vektor_test", "/vektor_test_seed", "/vektor_test_jury"].includes(url.pathname) &&
    process.env.VEKTOR_TEST_SEED_URL === connection;
}

export function juryDemoEnd() {
  const value = process.env.VEKTOR_JURY_END_AT?.trim();
  if (!value) return undefined;
  const connection = process.env.DATABASE_URL?.trim() ?? "";
  const url = URL.parse(connection);
  if (!url || !(isJuryDatabase(url) || isIsolatedSeedDatabase(url, connection))) return undefined;
  const end = z.iso.datetime({ offset: true }).safeParse(value);
  if (!end.success) throw new Error("VEKTOR_JURY_END_AT harus berupa waktu ISO 8601 dengan zona waktu.");
  return new Date(end.data);
}
