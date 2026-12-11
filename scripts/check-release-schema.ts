import { db, type DatabaseTransaction } from "../lib/server/db";

type SchemaClient = Pick<DatabaseTransaction, "$queryRaw" | "$queryRawUnsafe">;

export type ReleaseSchemaFailure =
  | "DATABASE_TARGET_MISMATCH"
  | "DATABASE_CONNECTION_FAILED"
  | "POSTGIS_MISSING"
  | "MIGRATION_PENDING"
  | "SCHEMA_DRIFT"
  | "SCHEMA_PRIVILEGE_MISSING";

export class ReleaseSchemaError extends Error {
  constructor(
    readonly code: ReleaseSchemaFailure,
    readonly objects: string[] = [],
  ) {
    super(`${code}${objects.length ? `: ${objects.join(", ")}` : ""}`);
    this.name = "ReleaseSchemaError";
  }
}

const requiredTables = [
  "report_clarifications",
  "surveys",
  "survey_reports",
  "alert_recipients",
  "worker_job_status",
] as const;

const requiredColumns = [
  ["alerts", "survey_id"],
  ["alerts", "clarification_id"],
  ["reports", "crop"],
  ["reports", "evidence_revision"],
  ["reports", "resubmitted_at"],
  ["reports", "is_demo"],
  ["reports", "demo_zone"],
] as const;

const readableObjects = [
  ["report_clarifications", "id"],
  ["surveys", "id"],
  ["survey_reports", "survey_id"],
  ["alert_recipients", "owner_id"],
  ["worker_job_status", "job"],
  ["alerts", "survey_id"],
  ["reports", "evidence_revision"],
] as const;

function databaseNameFromUrl(connectionString: string | undefined) {
  if (!connectionString) throw new ReleaseSchemaError("DATABASE_TARGET_MISMATCH", ["DATABASE_URL"]);
  try {
    const url = new URL(connectionString);
    const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));
    if (!(url.protocol === "postgres:" || url.protocol === "postgresql:") || !databaseName) {
      throw new Error("Invalid PostgreSQL target");
    }
    return databaseName;
  } catch {
    throw new ReleaseSchemaError("DATABASE_TARGET_MISMATCH", ["DATABASE_URL"]);
  }
}

export async function assertReleaseDatabaseTarget(
  client: SchemaClient,
  {
    connectionString = process.env.DATABASE_URL,
    expectedDatabase = process.env.VEKTOR_EXPECTED_DATABASE?.trim(),
    datasetId = process.env.VEKTOR_DATASET_ID?.trim(),
  }: { connectionString?: string; expectedDatabase?: string; datasetId?: string } = {},
) {
  const configuredName = databaseNameFromUrl(connectionString);
  let actualName: string;
  try {
    const rows = await client.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    actualName = rows[0]?.name ?? "";
  } catch {
    throw new ReleaseSchemaError("DATABASE_CONNECTION_FAILED");
  }

  const mismatches = [
    actualName !== configuredName ? "DATABASE_URL" : undefined,
    expectedDatabase && expectedDatabase !== actualName ? "VEKTOR_EXPECTED_DATABASE" : undefined,
    actualName === "vector_web_jury" && expectedDatabase !== "vector_web_jury"
      ? "VEKTOR_EXPECTED_DATABASE"
      : undefined,
    actualName === "vector_web_jury" && datasetId !== "vector-web-jury-2026" ? "VEKTOR_DATASET_ID" : undefined,
  ].filter((value): value is string => Boolean(value));
  if (mismatches.length) throw new ReleaseSchemaError("DATABASE_TARGET_MISMATCH", [...new Set(mismatches)]);
}

export async function assertReleaseSchema(client: SchemaClient) {
  let postgis: boolean;
  try {
    const rows = await client.$queryRaw<{ installed: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS installed
    `;
    postgis = rows[0]?.installed === true;
  } catch {
    throw new ReleaseSchemaError("DATABASE_CONNECTION_FAILED");
  }
  if (!postgis) throw new ReleaseSchemaError("POSTGIS_MISSING");

  const migrationTable = await client.$queryRaw<{ exists: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists
  `;
  if (!migrationTable[0]?.exists) throw new ReleaseSchemaError("MIGRATION_PENDING", ["_prisma_migrations"]);
  let migrations: { applied: boolean }[];
  try {
    migrations = await client.$queryRaw<{ applied: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM public._prisma_migrations
        WHERE migration_name = '011_radar_demo_zones' AND finished_at IS NOT NULL AND rolled_back_at IS NULL
      ) AS applied
    `;
  } catch {
    throw new ReleaseSchemaError("SCHEMA_PRIVILEGE_MISSING", ["_prisma_migrations"]);
  }
  if (!migrations[0]?.applied) throw new ReleaseSchemaError("MIGRATION_PENDING", ["011_radar_demo_zones"]);

  const tableRows = await client.$queryRaw<{ table_name: string }[]>`
    SELECT relation.relname AS table_name
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public' AND relation.relkind IN ('r', 'p')
      AND relation.relname IN ('report_clarifications', 'surveys', 'survey_reports', 'alert_recipients', 'worker_job_status')
  `;
  const foundTables = new Set(tableRows.map(({ table_name }) => table_name));
  const missingTables = requiredTables.filter((table) => !foundTables.has(table));

  const expectedColumnRows = await client.$queryRaw<{ table_name: string; column_name: string }[]>`
    SELECT expected.table_name, expected.column_name
    FROM (VALUES
      ('alerts', 'survey_id'),
      ('alerts', 'clarification_id'),
      ('reports', 'crop'),
      ('reports', 'evidence_revision'),
      ('reports', 'resubmitted_at'),
      ('reports', 'is_demo'),
      ('reports', 'demo_zone')
    ) AS expected(table_name, column_name)
    JOIN pg_catalog.pg_class AS relation ON relation.relname = expected.table_name
    JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace AND namespace.nspname = 'public'
    JOIN pg_catalog.pg_attribute AS columns
      ON columns.attrelid = relation.oid
      AND columns.attname = expected.column_name
      AND columns.attnum > 0
      AND NOT columns.attisdropped
  `;
  const foundColumns = new Set(expectedColumnRows.map(({ table_name, column_name }) => `${table_name}.${column_name}`));
  const missingColumns = requiredColumns
    .map(([table, column]) => `${table}.${column}`)
    .filter((column) => !foundColumns.has(column));
  if (missingTables.length || missingColumns.length) {
    throw new ReleaseSchemaError("SCHEMA_DRIFT", [...missingTables, ...missingColumns]);
  }

  const unreadable: string[] = [];
  for (const [table, column] of readableObjects) {
    try {
      await client.$queryRawUnsafe(`SELECT ${column} FROM public.${table} LIMIT 0`);
    } catch {
      unreadable.push(`${table}.${column}`);
    }
  }
  if (unreadable.length) throw new ReleaseSchemaError("SCHEMA_PRIVILEGE_MISSING", unreadable);
}

if (import.meta.main) {
  const client = db();
  try {
    await assertReleaseDatabaseTarget(client);
    await assertReleaseSchema(client);
    console.log("Release database target and schema are ready.");
  } finally {
    await client.$disconnect();
  }
}
