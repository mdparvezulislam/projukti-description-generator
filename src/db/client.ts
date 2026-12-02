import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql, { type Connection, type ConnectionOptions } from "mysql2/promise";
import type { DatabaseDriverMode, DatabaseStatus } from "../types";
import { getWorkerBindings, readRuntimeVar, type HyperdriveBinding } from "./env";
import { getStoreKv } from "./kvStore";
import * as schema from "./schema";

export type AppDb = MySql2Database<typeof schema>;

const PLACEHOLDER_URL = "mysql://root:password@127.0.0.1:3306/nn_description_studio";

export interface ResolvedMysqlTarget {
  mode: "hyperdrive" | "mysql";
  hostHint: string;
  options: ConnectionOptions;
}

function parseMysqlUrl(rawUrl: string): { hostHint: string; options: ConnectionOptions } {
  const parsed = new URL(rawUrl);
  if (!/^mysql2?:$/i.test(parsed.protocol)) {
    throw new Error(`Unsupported DATABASE_URL protocol "${parsed.protocol}" — expected mysql://`);
  }
  const database = parsed.pathname.replace(/^\//, "");
  if (!database) {
    throw new Error("DATABASE_URL must include a database name in the path (e.g. /nn_description_studio).");
  }
  const sslParam = parsed.searchParams.get("ssl") || parsed.searchParams.get("ssl-mode") || "";
  const needsSsl =
    /^(true|1|required|verify_identity|preferred)$/i.test(sslParam) ||
    /tidbcloud\.com|psdb\.cloud|aivencloud\.com|planetscale|digitalocean\.com/i.test(parsed.hostname);

  const port = parsed.port ? Number(parsed.port) : 3306;
  return {
    hostHint: `${parsed.hostname}:${port}/${database}`,
    options: {
      host: parsed.hostname,
      port,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: decodeURIComponent(database),
      charset: "utf8mb4",
      connectTimeout: 8000,
      // Mandatory on Cloudflare Workers V8 isolates (no dynamic code generation)
      disableEval: true,
      ...(needsSsl ? { ssl: { rejectUnauthorized: true } } : {}),
    },
  };
}

function fromHyperdrive(hd: HyperdriveBinding): ResolvedMysqlTarget {
  return {
    mode: "hyperdrive",
    hostHint: `hyperdrive://${hd.host}:${hd.port}/${hd.database}`,
    options: {
      host: hd.host,
      port: hd.port,
      user: hd.user,
      password: hd.password,
      database: hd.database,
      charset: "utf8mb4",
      connectTimeout: 8000,
      disableEval: true,
    },
  };
}

export async function resolveMysqlTarget(): Promise<ResolvedMysqlTarget | null> {
  const bindings = await getWorkerBindings();
  if (bindings?.HYPERDRIVE && typeof bindings.HYPERDRIVE.host === "string") {
    return fromHyperdrive(bindings.HYPERDRIVE);
  }
  const url = await readRuntimeVar("DATABASE_URL");
  if (!url) return null;
  if (url === PLACEHOLDER_URL && (await readRuntimeVar("FORCE_LOCAL_MYSQL")) !== "true") {
    return null;
  }
  return {
    mode: "mysql",
    ...parseMysqlUrl(url),
  };
}

const BOOTSTRAP_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS library_items (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    brand VARCHAR(100) NOT NULL,
    category VARCHAR(120) NOT NULL,
    mode VARCHAR(24) NOT NULL,
    quality_score INT NOT NULL DEFAULT 0,
    bangla_ratio INT NOT NULL DEFAULT 0,
    english_ratio INT NOT NULL DEFAULT 0,
    has_sources BOOLEAN NOT NULL DEFAULT FALSE,
    source_count INT NOT NULL DEFAULT 0,
    thumbnail_url MEDIUMTEXT NULL,
    result_json LONGTEXT NOT NULL,
    byte_size INT NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    INDEX idx_library_created (created_at),
    INDEX idx_library_brand_created (brand, created_at),
    INDEX idx_library_score (quality_score)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS generation_cache (
    cache_key VARCHAR(64) NOT NULL PRIMARY KEY,
    result_json LONGTEXT NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX idx_cache_expires (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key VARCHAR(128) NOT NULL PRIMARY KEY,
    hit_count INT NOT NULL DEFAULT 0,
    reset_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const bootstrappedTargets = new Set<string>();

async function ensureSchema(connection: Connection, key: string): Promise<void> {
  if (bootstrappedTargets.has(key)) return;
  for (const sql of BOOTSTRAP_STATEMENTS) {
    await connection.query(sql);
  }
  bootstrappedTargets.add(key);
}

export async function withMysql<T>(
  runner: (db: AppDb, connection: Connection, target: ResolvedMysqlTarget) => Promise<T>
): Promise<{ ok: true; value: T; target: ResolvedMysqlTarget } | { ok: false; reason: string; configured: boolean }> {
  let target: ResolvedMysqlTarget | null = null;
  try {
    target = await resolveMysqlTarget();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if ((await readRuntimeVar("STRICT_MYSQL")) === "true") throw error;
    return { ok: false, reason, configured: true };
  }

  if (!target) {
    if ((await readRuntimeVar("STRICT_MYSQL")) === "true") {
      throw new Error("STRICT_MYSQL is enabled, but neither HYPERDRIVE nor DATABASE_URL is configured.");
    }
    return { ok: false, reason: "No DATABASE_URL or HYPERDRIVE binding configured.", configured: false };
  }

  let connection: Connection | null = null;
  try {
    connection = await mysql.createConnection(target.options);
    await ensureSchema(connection, target.hostHint);
    const db = drizzle(connection, { schema, mode: "default" });
    const value = await runner(db, connection, target);
    return { ok: true, value, target };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if ((await readRuntimeVar("STRICT_MYSQL")) === "true") throw error;
    return { ok: false, reason, configured: true };
  } finally {
    if (connection) {
      await connection.end().catch(() => undefined);
    }
  }
}

export async function probeDatabaseStatus(): Promise<DatabaseStatus> {
  const started = Date.now();
  let target: ResolvedMysqlTarget | null = null;
  try {
    target = await resolveMysqlTarget();
  } catch (error) {
    return {
      driver: "mysql",
      connected: false,
      configured: true,
      latencyMs: null,
      hostHint: null,
      message: error instanceof Error ? error.message : "Invalid DATABASE_URL.",
    };
  }

  if (!target) {
    if (await getStoreKv()) {
      return {
        driver: "kv",
        connected: true,
        configured: true,
        latencyMs: 0,
        hostHint: "Cloudflare KV · PROJUKTI_STORE",
        message: "Saved descriptions and settings are stored durably in Cloudflare KV.",
      };
    }
    return {
      driver: "memory-fallback",
      connected: true,
      configured: false,
      latencyMs: 0,
      hostHint: "in-memory edge fallback",
      message: "Set DATABASE_URL or bind Cloudflare Hyperdrive for persistent MySQL storage.",
    };
  }

  let connection: Connection | null = null;
  try {
    connection = await mysql.createConnection(target.options);
    await ensureSchema(connection, target.hostHint);
    await connection.query("SELECT 1");
    return {
      driver: target.mode as DatabaseDriverMode,
      connected: true,
      configured: true,
      latencyMs: Date.now() - started,
      hostHint: target.hostHint,
      message:
        target.mode === "hyperdrive"
          ? "Connected to MySQL via Cloudflare Hyperdrive edge pool."
          : "Connected directly to MySQL via mysql2 TCP.",
    };
  } catch (error) {
    return {
      driver: target.mode as DatabaseDriverMode,
      connected: false,
      configured: true,
      latencyMs: Date.now() - started,
      hostHint: target.hostHint,
      message: `MySQL unreachable (${error instanceof Error ? error.message : "connection error"}) — fallback active.`,
    };
  } finally {
    if (connection) {
      await connection.end().catch(() => undefined);
    }
  }
}
