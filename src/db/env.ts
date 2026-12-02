export interface HyperdriveBinding {
  connectionString: string;
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export interface RuntimeBindings {
  HYPERDRIVE?: HyperdriveBinding;
  DATABASE_URL?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  DEMO_MODE?: string;
  DISABLE_QC?: string;
  DISABLE_DEEP_READ?: string;
  MAX_DEEP_READ_PAGES?: string;
  STRICT_MYSQL?: string;
  GEMINI_MODEL_ANALYZE?: string;
  GEMINI_MODEL_RESEARCH?: string;
  GEMINI_MODEL_WRITE?: string;
  GEMINI_MODEL_QC?: string;
  GEMINI_MODEL_REFINE?: string;
  [key: string]: unknown;
}

let cachedWorkerEnv: RuntimeBindings | null | undefined;

export async function getWorkerBindings(): Promise<RuntimeBindings | null> {
  if (cachedWorkerEnv !== undefined) return cachedWorkerEnv;
  try {
    const mod = (await import(/* @vite-ignore */ "cloudflare:workers")) as unknown as { env?: RuntimeBindings };
    cachedWorkerEnv = mod?.env ?? null;
    return cachedWorkerEnv;
  } catch {
    cachedWorkerEnv = null;
    return null;
  }
}

export function isCloudflareWorkersRuntime(): boolean {
  return (
    typeof globalThis !== "undefined" &&
    ("WebSocketPair" in globalThis ||
      (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers"))
  );
}

let dotenvLoaded = false;

/** Load `.env.local` / `.env` once in Node so a key can be dropped in without a shell export. */
async function ensureDotenvLoaded(): Promise<void> {
  if (dotenvLoaded) return;
  dotenvLoaded = true;
  // Workerd polyfills `process`; importing dotenv there fails module resolution.
  if (isCloudflareWorkersRuntime()) return;
  if (typeof process === "undefined" || !process.versions?.node) return;
  if (process.env?.PROJUKTI_DOTENV_LOADED === "1") return;
  try {
    // Opaque specifier so the Workers build never tries to prerender dotenv.
    const specifier = "dotenv";
    const dotenv = (await import(/* @vite-ignore */ specifier)) as typeof import("dotenv");
    dotenv.config({ path: [".env.local", ".env"], quiet: true });
    process.env.PROJUKTI_DOTENV_LOADED = "1";
  } catch {
    /* dotenv is optional — env vars from the shell still work */
  }
}

export async function readRuntimeVar(name: string): Promise<string | undefined> {
  await ensureDotenvLoaded();
  const procVal = typeof process !== "undefined" ? process.env?.[name] : undefined;
  if (typeof procVal === "string" && procVal.trim() !== "") {
    return procVal.trim();
  }
  const bindings = await getWorkerBindings();
  const bound = bindings?.[name];
  if (typeof bound === "string" && bound.trim() !== "") {
    return bound.trim();
  }
  return undefined;
}
