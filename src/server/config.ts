import type { AppConfig, DescriptionLayout, LanguageMix, LengthMode, ModelBinding, TaskKind, Tone } from "../types";
import { probeDatabaseStatus } from "../db/client";
import { isCloudflareWorkersRuntime, readRuntimeVar } from "../db/env";
import { deleteSetting, getSetting, libraryStats, setSetting } from "../db/repository";

export const APP_NAME = "Projukti Description Generator";
export const APP_VERSION = "4.0.0";

const SETTING_GEMINI_KEY = "gemini_api_key";
const DISABLED_KEY_SENTINEL = "__DISABLED__";

export const DEFAULTS: {
  brand: string;
  tone: Tone;
  length: LengthMode;
  languageMix: LanguageMix;
  layoutStyle: DescriptionLayout;
  deepResearch: boolean;
} = {
  brand: "Projukti",
  tone: "persuasive",
  length: "standard",
  languageMix: "60-40",
  layoutStyle: "editorial-pro",
  deepResearch: true,
};

export const KNOWN_BRANDS = ["Projukti", "NN Enterprise", "Unique Store BD"];

export function normalizeApiKeyInput(raw: string): string {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*/i, "");
  cleaned = cleaned.replace(/^["'`]+|["'`]+$/g, "").trim();
  return cleaned;
}

export function validateApiKeyFormat(raw: string): string {
  const key = normalizeApiKeyInput(raw);
  if (!/^[A-Za-z0-9_\-.]{16,256}$/.test(key)) {
    throw new Error("That does not look like a valid Gemini API key (expected AIza... or AQ....).");
  }
  return key;
}

async function readEnvKey(): Promise<string | null> {
  const envKey = ((await readRuntimeVar("GEMINI_API_KEY")) || (await readRuntimeVar("GOOGLE_API_KEY")) || "").trim();
  if (!envKey || envKey === "MY_GEMINI_API_KEY") return null;
  return normalizeApiKeyInput(envKey);
}

export async function resolveKeyInfo(): Promise<{
  key: string | null;
  source: "env" | "database" | "none";
  hasEnvKey: boolean;
  envKeyDisabled: boolean;
}> {
  const [storedRaw, envKey] = await Promise.all([getSetting(SETTING_GEMINI_KEY), readEnvKey()]);
  const dbKey = storedRaw?.trim() || "";
  const hasEnvKey = Boolean(envKey);

  if (dbKey === DISABLED_KEY_SENTINEL) {
    return { key: null, source: "none", hasEnvKey, envKeyDisabled: hasEnvKey };
  }
  if (dbKey && dbKey !== "MY_GEMINI_API_KEY") {
    return { key: normalizeApiKeyInput(dbKey), source: "database", hasEnvKey, envKeyDisabled: false };
  }
  if (envKey) {
    return { key: envKey, source: "env", hasEnvKey: true, envKeyDisabled: false };
  }
  return { key: null, source: "none", hasEnvKey: false, envKeyDisabled: false };
}

export async function getApiKey(): Promise<string | null> {
  const resolved = await resolveKeyInfo();
  return resolved.key;
}

export async function keyHint(): Promise<string | null> {
  const key = await getApiKey();
  if (!key) return null;
  const prefix = key.startsWith("AQ.") ? "AQ.•" : key.startsWith("AIza") ? "AIza•" : "••••";
  return `${prefix}••••${key.slice(-4)}`;
}

export async function setApiKey(rawKey: string): Promise<string> {
  const key = validateApiKeyFormat(rawKey);
  await setSetting(SETTING_GEMINI_KEY, key);
  return key;
}

export async function clearApiKey(): Promise<void> {
  await deleteSetting(SETTING_GEMINI_KEY);
}

export async function disableApiKey(): Promise<void> {
  await setSetting(SETTING_GEMINI_KEY, DISABLED_KEY_SENTINEL);
}

export async function isDemoMode(): Promise<boolean> {
  if ((await readRuntimeVar("DEMO_MODE")) === "true") return true;
  return !(await getApiKey());
}

export async function isQcEnabled(): Promise<boolean> {
  const disable = await readRuntimeVar("DISABLE_QC");
  if (disable === "true") return false;
  if (disable === "false") return true;
  return (await readRuntimeVar("ENABLE_AI_QC")) === "true";
}

export async function maxDeepReadPages(): Promise<number> {
  const raw = await readRuntimeVar("MAX_DEEP_READ_PAGES");
  const value = Number(raw ?? "2");
  return Number.isFinite(value) ? Math.max(0, Math.min(6, Math.floor(value))) : 2;
}

export async function isDeepReadEnabled(): Promise<boolean> {
  if ((await readRuntimeVar("DISABLE_DEEP_READ")) === "true") return false;
  return (await maxDeepReadPages()) > 0;
}

const OVERRIDE_KEYS: Record<string, string> = {
  analyze: "GEMINI_MODEL_ANALYZE",
  research: "GEMINI_MODEL_RESEARCH",
  write: "GEMINI_MODEL_WRITE",
  qc: "GEMINI_MODEL_QC",
  refine: "GEMINI_MODEL_REFINE",
};

export async function modelOverride(task: string): Promise<string | null> {
  const envName = OVERRIDE_KEYS[task];
  if (!envName) return null;
  const value = ((await readRuntimeVar(envName)) || "").trim();
  return value || null;
}

const TASKS: TaskKind[] = ["analyze", "research", "write", "qc", "refine"];

function formatMaskedHint(key: string): string {
  const prefix = key.startsWith("AQ.") ? "AQ.•" : key.startsWith("AIza") ? "AIza•" : "••••";
  return `${prefix}••••${key.slice(-4)}`;
}

export async function buildAppConfig(deps: {
  listAvailableModels: () => Promise<string[] | null>;
  resolveModel: (task: TaskKind, available: string[] | null) => Promise<{ model: string; source: "auto" | "env" }>;
  catalogSize: () => number;
}): Promise<AppConfig> {
  const [keyInfo, demo, qc, deepRead, available, stats, dbStatus] = await Promise.all([
    resolveKeyInfo(),
    isDemoMode(),
    isQcEnabled(),
    isDeepReadEnabled(),
    deps.listAvailableModels().catch(() => null),
    libraryStats(),
    probeDatabaseStatus(),
  ]);

  const models: ModelBinding[] = await Promise.all(
    TASKS.map(async (task) => {
      const resolved = await deps.resolveModel(task, available);
      return { task, model: resolved.model, source: resolved.source };
    })
  );

  return {
    version: APP_VERSION,
    runtime: isCloudflareWorkersRuntime() ? "cloudflare-workers" : "node",
    hasApiKey: Boolean(keyInfo.key),
    hasEnvKey: keyInfo.hasEnvKey,
    envKeyDisabled: keyInfo.envKeyDisabled,
    keySource: keyInfo.source,
    keyHint: keyInfo.key ? formatMaskedHint(keyInfo.key) : null,
    demoMode: demo,
    catalogAvailable: Boolean(available?.length),
    catalogCount: available?.length || deps.catalogSize(),
    models,
    defaults: DEFAULTS,
    features: {
      grounding: true,
      deepRead,
      qc,
      cache: true,
    },
    libraryCount: stats.count,
    database: dbStatus,
  };
}
