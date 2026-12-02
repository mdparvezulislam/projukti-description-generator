import { isCloudflareWorkersRuntime } from "../../db/env";

type Level = "debug" | "info" | "warn" | "error";

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function currentThreshold(): number {
  const raw = (typeof process !== "undefined" ? process.env?.LOG_LEVEL : undefined) as Level | undefined;
  return ORDER[raw || "info"] ?? ORDER.info;
}

function emit(level: Level, scope: string, message: string, meta?: unknown) {
  if (ORDER[level] < currentThreshold()) return;
  if (isCloudflareWorkersRuntime() || (typeof process !== "undefined" && process.env?.LOG_FORMAT === "json")) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      scope,
      message,
      ...(meta !== undefined ? { meta } : {}),
    };
    if (level === "error") console.error(JSON.stringify(entry));
    else if (level === "warn") console.warn(JSON.stringify(entry));
    else console.log(JSON.stringify(entry));
    return;
  }
  const stamp = new Date().toISOString().slice(11, 23);
  const prefix = `${stamp} ${level.toUpperCase().padEnd(5)} [${scope}]`;
  if (meta === undefined) {
    console.log(`${prefix} ${message}`);
  } else {
    console.log(`${prefix} ${message}`, typeof meta === "string" ? meta : JSON.stringify(meta));
  }
}

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

export function createLogger(scope: string): Logger {
  return {
    debug: (m, meta) => emit("debug", scope, m, meta),
    info: (m, meta) => emit("info", scope, m, meta),
    warn: (m, meta) => emit("warn", scope, m, meta),
    error: (m, meta) => emit("error", scope, m, meta),
  };
}

export const log = createLogger("app");
