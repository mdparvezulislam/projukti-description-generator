import { desc, eq, lt, sql } from "drizzle-orm";
import type { GenerationMode, GenerationResult, LibraryItem, LibrarySummary } from "../types";
import { AppError } from "../server/lib/errors";
import { TtlCache } from "../server/lib/cache";
import { normalizeDescriptionHtml } from "../server/lib/html";
import { createLogger } from "../server/lib/logger";
import { mysqlDatetimeToIso, nowIso, nowMysqlDatetime, slugify } from "../server/lib/text";
import { isCloudflareWorkersRuntime } from "./env";
import { withMysql } from "./client";
import { emptySnapshot, readLocalStore, schedulePersist, type LocalStoreSnapshot } from "./localStore";
import {
  byteSizeOf,
  getStoreKv,
  kvClearItems,
  kvDeleteItem,
  kvGetItem,
  kvGetSettings,
  kvListSummaries,
  kvPutItem,
  kvPutSettings,
} from "./kvStore";
import { appSettings, generationCache, libraryItems, rateLimits } from "./schema";

const log = createLogger("db");
const MAX_ITEMS = 400;
const MAX_THUMBNAIL_CHARS = 700_000;
export const KNOWN_BRANDS = ["Projukti", "NN Enterprise", "Unique Store BD"];

export interface SaveLibraryInput {
  result: GenerationResult;
  thumbnailUrl?: string;
}

interface MemoryStore {
  library: Map<string, LibraryItem>;
  summaries: Map<string, LibrarySummary>;
  settings: Map<string, string>;
  cache: Map<string, { result: GenerationResult; expiresAt: number }>;
  rateLimits: Map<string, { count: number; resetAt: number }>;
  seededFromDisk: boolean;
  kvMode: boolean;
}

const memory: MemoryStore = {
  library: new Map(),
  summaries: new Map(),
  settings: new Map(),
  cache: new Map(),
  rateLimits: new Map(),
  seededFromDisk: false,
  kvMode: false,
};

const isolateGenerationCache = new TtlCache<GenerationResult>(40, 6 * 60 * 60 * 1000);
let kvSettingsSyncedAt = 0;
let kvSummariesSyncedAt = 0;
const KV_SYNC_TTL_MS = 2_000;

export function __resetRepositoryForTests(): void {
  memory.library.clear();
  memory.summaries.clear();
  memory.settings.clear();
  memory.cache.clear();
  memory.rateLimits.clear();
  memory.seededFromDisk = true;
  memory.kvMode = false;
  kvSettingsSyncedAt = 0;
  kvSummariesSyncedAt = 0;
  isolateGenerationCache.clear();
}

async function syncKvSettingsIfStale(): Promise<void> {
  if (!(await getStoreKv())) return;
  memory.kvMode = true;
  if (Date.now() - kvSettingsSyncedAt < KV_SYNC_TTL_MS) return;
  const fresh = await kvGetSettings();
  if (fresh) {
    memory.settings.clear();
    for (const [k, v] of Object.entries(fresh)) memory.settings.set(k, v);
  }
  kvSettingsSyncedAt = Date.now();
}

async function syncKvSummariesIfStale(): Promise<void> {
  if (!(await getStoreKv())) return;
  memory.kvMode = true;
  if (Date.now() - kvSummariesSyncedAt < KV_SYNC_TTL_MS) return;
  const listed = await kvListSummaries();
  if (listed) {
    memory.summaries.clear();
    for (const s of listed.summaries) memory.summaries.set(s.id, s);
  }
  kvSummariesSyncedAt = Date.now();
}

/** Snapshot used by the durable local fallback store. */
function memorySnapshot(): LocalStoreSnapshot {
  return {
    ...emptySnapshot(),
    settings: Object.fromEntries(memory.settings),
    library: Array.from(memory.library.values()),
  };
}

function persistLocal(): void {
  schedulePersist(memorySnapshot);
}

/**
 * Hydrates the in-memory fallback once, in priority order:
 *   1. Cloudflare KV (`PROJUKTI_STORE`) — durable on Workers
 *   2. `data/store.json` — durable on Node
 *   3. legacy `data/library.json` — one-time migration
 */
async function seedMemoryFromLegacyJsonOnce(): Promise<void> {
  if (memory.seededFromDisk) return;
  memory.seededFromDisk = true;
  if (typeof process !== "undefined" && process.env?.NODE_ENV === "test") return;

  // 1. Cloudflare KV
  if (await getStoreKv()) {
    memory.kvMode = true;
    const [listed, settings] = await Promise.all([kvListSummaries(), kvGetSettings()]);
    if (listed) {
      for (const summary of listed.summaries) memory.summaries.set(summary.id, summary);
    }
    if (settings) {
      for (const [key, value] of Object.entries(settings)) memory.settings.set(key, value);
    }
    if (memory.summaries.size || memory.settings.size) {
      log.info(`Hydrated ${memory.summaries.size} saved descriptions and ${memory.settings.size} settings from KV.`);
      return;
    }
    return;
  }

  if (isCloudflareWorkersRuntime()) return;

  // 2. Local JSON store
  const stored = await readLocalStore();
  if (stored) {
    for (const item of stored.library) {
      if (item?.id && item?.result?.deliverables?.formattedHtml) {
        memory.library.set(item.id, item);
        memory.summaries.set(item.id, summaryOf(item));
      }
    }
    for (const [key, value] of Object.entries(stored.settings)) {
      if (typeof value === "string") memory.settings.set(key, value);
    }
    if (memory.library.size || memory.settings.size) {
      log.info(`Hydrated ${memory.library.size} saved descriptions from data/store.json.`);
      return;
    }
  }

  // 3. Legacy migration
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const candidate = path.join(process.cwd(), "data", "library.json");
    const raw = await fs.readFile(candidate, "utf-8");
    const parsed = JSON.parse(raw) as LibraryItem[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.id && item?.result?.deliverables?.formattedHtml) {
          memory.library.set(item.id, item);
          memory.summaries.set(item.id, summaryOf(item));
        }
      }
      if (memory.library.size > 0) {
        log.info(`Migrated ${memory.library.size} legacy items from data/library.json.`);
        persistLocal();
      }
    }
  } catch {
    /* optional local dev convenience only */
  }
}

function sanitizeThumbnail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(value)) return undefined;
  if (value.length > MAX_THUMBNAIL_CHARS) return undefined;
  return value;
}

export function summaryOf(item: LibraryItem): LibrarySummary {
  const { result, ...rest } = item;
  void result;
  return rest;
}

export function makeLibraryItem(input: SaveLibraryInput, existingCreatedAt?: string): LibraryItem {
  const { result } = input;
  const summary: LibrarySummary = {
    id: result.id,
    title: result.deliverables.seoTitle,
    brand: result.input.brand,
    thumbnailUrl: sanitizeThumbnail(input.thumbnailUrl),
    createdAt: existingCreatedAt || nowIso(),
    qualityScore: result.quality.score,
    mode: result.meta.mode,
    category: result.identity.category,
    languageRatio: result.quality.languageRatio,
    hasSources: result.research.sources.length > 0,
    sourceCount: result.research.sources.length,
  };
  return { ...summary, result };
}

function toMysqlTimestamp(isoOrMysql: string): string {
  const parsed = new Date(isoOrMysql);
  if (Number.isNaN(parsed.getTime())) return nowMysqlDatetime();
  return parsed.toISOString().replace("T", " ").replace("Z", "");
}

/* ── Library CRUD (MySQL + Drizzle with resilient fallback) ──────────── */

export async function listLibrary(): Promise<LibrarySummary[]> {
  const dbRes = await withMysql(async (db) => {
    const rows = await db
      .select({
        id: libraryItems.id,
        title: libraryItems.title,
        brand: libraryItems.brand,
        thumbnailUrl: libraryItems.thumbnailUrl,
        createdAt: libraryItems.createdAt,
        qualityScore: libraryItems.qualityScore,
        mode: libraryItems.mode,
        category: libraryItems.category,
        banglaRatio: libraryItems.banglaRatio,
        englishRatio: libraryItems.englishRatio,
        hasSources: libraryItems.hasSources,
        sourceCount: libraryItems.sourceCount,
      })
      .from(libraryItems)
      .orderBy(desc(libraryItems.createdAt))
      .limit(MAX_ITEMS);

    return rows.map(
      (row): LibrarySummary => ({
        id: row.id,
        title: row.title,
        brand: row.brand,
        ...(row.thumbnailUrl ? { thumbnailUrl: row.thumbnailUrl } : {}),
        createdAt: mysqlDatetimeToIso(row.createdAt),
        qualityScore: row.qualityScore,
        mode: (row.mode as GenerationMode) || "live",
        category: row.category,
        languageRatio: { bangla: row.banglaRatio, english: row.englishRatio },
        hasSources: Boolean(row.hasSources),
        sourceCount: row.sourceCount,
      })
    );
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  await syncKvSummariesIfStale();
  const source = memory.kvMode ? Array.from(memory.summaries.values()) : Array.from(memory.library.values()).map(summaryOf);
  return source.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getLibraryItem(id: string): Promise<LibraryItem | null> {
  const dbRes = await withMysql(async (db) => {
    const rows = await db.select().from(libraryItems).where(eq(libraryItems.id, id)).limit(1);
    const row = rows[0];
    if (!row) return null;
    const result = JSON.parse(row.resultJson) as GenerationResult;
    return {
      id: row.id,
      title: row.title,
      brand: row.brand,
      ...(row.thumbnailUrl ? { thumbnailUrl: row.thumbnailUrl } : {}),
      createdAt: mysqlDatetimeToIso(row.createdAt),
      qualityScore: row.qualityScore,
      mode: (row.mode as GenerationMode) || result.meta.mode,
      category: row.category,
      languageRatio: { bangla: row.banglaRatio, english: row.englishRatio },
      hasSources: Boolean(row.hasSources),
      sourceCount: row.sourceCount,
      result,
    } satisfies LibraryItem;
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  const inMemory = memory.library.get(id);
  if (inMemory) return inMemory;
  if (memory.kvMode) {
    const fromKv = await kvGetItem(id);
    if (fromKv) memory.library.set(id, fromKv);
    return fromKv;
  }
  return null;
}

export async function saveToLibrary(input: SaveLibraryInput, preserveCreatedAt?: string): Promise<LibraryItem> {
  if (!input.result?.deliverables?.formattedHtml) {
    throw new AppError("BAD_REQUEST", "Nothing to save: the listing HTML is missing.");
  }

  const dbRes = await withMysql(async (db) => {
    const existing = await db
      .select({ createdAt: libraryItems.createdAt })
      .from(libraryItems)
      .where(eq(libraryItems.id, input.result.id))
      .limit(1);

    const createdAtIso = existing[0]
      ? mysqlDatetimeToIso(existing[0].createdAt)
      : preserveCreatedAt || nowIso();

    const item = makeLibraryItem(input, createdAtIso);
    const serialized = JSON.stringify(item.result);
    const byteSize = Buffer.byteLength(serialized, "utf-8") + (item.thumbnailUrl ? item.thumbnailUrl.length : 0);
    const nowSql = nowMysqlDatetime();
    const createdSql = toMysqlTimestamp(item.createdAt);
    const slug = slugify(item.result.deliverables.slug || item.title);

    await db
      .insert(libraryItems)
      .values({
        id: item.id,
        title: item.title.slice(0, 255),
        slug: slug.slice(0, 255),
        brand: item.brand.slice(0, 100),
        category: (item.category || "General").slice(0, 120),
        mode: item.mode,
        qualityScore: Math.round(item.qualityScore),
        banglaRatio: Math.round(item.languageRatio.bangla),
        englishRatio: Math.round(item.languageRatio.english),
        hasSources: item.hasSources,
        sourceCount: item.sourceCount,
        thumbnailUrl: item.thumbnailUrl ?? null,
        resultJson: serialized,
        byteSize,
        createdAt: createdSql,
        updatedAt: nowSql,
      })
      .onDuplicateKeyUpdate({
        set: {
          title: item.title.slice(0, 255),
          slug: slug.slice(0, 255),
          brand: item.brand.slice(0, 100),
          category: (item.category || "General").slice(0, 120),
          mode: item.mode,
          qualityScore: Math.round(item.qualityScore),
          banglaRatio: Math.round(item.languageRatio.bangla),
          englishRatio: Math.round(item.languageRatio.english),
          hasSources: item.hasSources,
          sourceCount: item.sourceCount,
          thumbnailUrl: item.thumbnailUrl ?? null,
          resultJson: serialized,
          byteSize,
          updatedAt: nowSql,
        },
      });

    return item;
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  const prev = memory.library.get(input.result.id) || memory.summaries.get(input.result.id);
  const item = makeLibraryItem(input, prev?.createdAt || preserveCreatedAt);
  memory.library.set(item.id, item);
  memory.summaries.set(item.id, summaryOf(item));
  if (memory.summaries.size > MAX_ITEMS) {
    const sorted = Array.from(memory.summaries.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const stale of sorted.slice(MAX_ITEMS)) {
      memory.library.delete(stale.id);
      memory.summaries.delete(stale.id);
      if (memory.kvMode) await kvDeleteItem(stale.id);
    }
  }
  if (memory.kvMode) {
    await kvPutItem(item);
  } else {
    persistLocal();
  }
  return item;
}

function replaceBrand(raw: string, oldBrands: string[], newBrand: string): string {
  let output = raw;
  for (const oldBrand of oldBrands) {
    if (!oldBrand || oldBrand === newBrand) continue;
    const escaped = oldBrand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    output = output.replace(new RegExp(escaped, "gi"), newBrand);
  }
  return output;
}

export async function updateLibraryItem(
  id: string,
  patch: { brand?: string; title?: string }
): Promise<LibraryItem | null> {
  const current = await getLibraryItem(id);
  if (!current) return null;
  const next = structuredClone(current);

  if (patch.brand && patch.brand.trim()) {
    const newBrand = patch.brand.trim().slice(0, 80);
    const oldBrands = Array.from(new Set([current.result.input.brand, ...KNOWN_BRANDS, current.brand]));
    const d = next.result.deliverables;
    next.result.input.brand = newBrand;
    next.brand = newBrand;
    d.formattedHtml = normalizeDescriptionHtml(replaceBrand(d.formattedHtml, oldBrands, newBrand));
    d.plainText = replaceBrand(d.plainText, oldBrands, newBrand);
    d.seoTitle = replaceBrand(d.seoTitle, oldBrands, newBrand);
    d.shortTitle = replaceBrand(d.shortTitle, oldBrands, newBrand);
    d.metaTitle = replaceBrand(d.metaTitle, oldBrands, newBrand);
    d.metaDescription = replaceBrand(d.metaDescription, oldBrands, newBrand);
    d.tagline = replaceBrand(d.tagline, oldBrands, newBrand);
    if (d.overview) d.overview = replaceBrand(d.overview, oldBrands, newBrand);
    d.highlights = d.highlights.map((value) => replaceBrand(value, oldBrands, newBrand));
    if (d.keyFeatures) {
      d.keyFeatures = d.keyFeatures.map((item) => ({
        title: replaceBrand(item.title, oldBrands, newBrand),
        detail: replaceBrand(item.detail, oldBrands, newBrand),
      }));
    }
    d.bullets = d.bullets.map((value) => replaceBrand(value, oldBrands, newBrand));
    if (d.whyChoose) {
      d.whyChoose = d.whyChoose.map((value) => replaceBrand(value, oldBrands, newBrand));
    }
    if (d.closingCta) {
      d.closingCta = replaceBrand(d.closingCta, oldBrands, newBrand);
    }
    d.packageContents = d.packageContents.map((value) => replaceBrand(value, oldBrands, newBrand));
    d.howToUse = d.howToUse.map((value) => replaceBrand(value, oldBrands, newBrand));
    d.tags = d.tags.map((value) => replaceBrand(value, oldBrands, newBrand));
    d.imageAltText = replaceBrand(d.imageAltText, oldBrands, newBrand);
    d.social = {
      facebook: replaceBrand(d.social.facebook, oldBrands, newBrand),
      instagram: replaceBrand(d.social.instagram, oldBrands, newBrand),
      whatsapp: replaceBrand(d.social.whatsapp, oldBrands, newBrand),
    };
    next.title = d.seoTitle;
  }

  if (patch.title && patch.title.trim()) {
    next.title = patch.title.trim().slice(0, 200);
    next.result.deliverables.seoTitle = next.title;
  }

  return saveToLibrary({ result: next.result, thumbnailUrl: next.thumbnailUrl }, current.createdAt);
}

export async function deleteLibraryItem(id: string): Promise<boolean> {
  const dbRes = await withMysql(async (db) => {
    const existing = await db
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(eq(libraryItems.id, id))
      .limit(1);
    if (!existing.length) return false;
    await db.delete(libraryItems).where(eq(libraryItems.id, id));
    return true;
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  const removed = memory.library.delete(id);
  const summaryRemoved = memory.summaries.delete(id);
  if (removed || summaryRemoved) {
    if (memory.kvMode) await kvDeleteItem(id);
    else persistLocal();
    return true;
  }
  return false;
}

export async function clearLibrary(): Promise<number> {
  const dbRes = await withMysql(async (db) => {
    const countRows = await db.select({ count: sql<number>`COUNT(*)` }).from(libraryItems);
    const total = Number(countRows[0]?.count || 0);
    if (total > 0) {
      await db.delete(libraryItems);
    }
    return total;
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  const count = memory.kvMode ? memory.summaries.size : memory.library.size;
  memory.library.clear();
  memory.summaries.clear();
  if (memory.kvMode) await kvClearItems();
  else persistLocal();
  return count;
}

export async function libraryStats(): Promise<{ count: number; bytes: number }> {
  const dbRes = await withMysql(async (db) => {
    const rows = await db
      .select({
        count: sql<number>`COUNT(*)`,
        bytes: sql<number>`COALESCE(SUM(${libraryItems.byteSize}), 0)`,
      })
      .from(libraryItems);
    return {
      count: Number(rows[0]?.count || 0),
      bytes: Number(rows[0]?.bytes || 0),
    };
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  if (memory.kvMode) {
    let bytes = 0;
    for (const item of memory.library.values()) bytes += byteSizeOf(item);
    for (const item of memory.summaries.values()) {
      if (!memory.library.has(item.id)) bytes += 2048;
    }
    return { count: memory.summaries.size, bytes };
  }
  let bytes = 0;
  for (const item of memory.library.values()) {
    bytes += Buffer.byteLength(JSON.stringify(item), "utf-8");
  }
  return { count: memory.library.size, bytes };
}

export async function exportAllLibraryItems(): Promise<LibraryItem[]> {
  const dbRes = await withMysql(async (db) => {
    const rows = await db.select().from(libraryItems).orderBy(desc(libraryItems.createdAt)).limit(MAX_ITEMS);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      brand: row.brand,
      ...(row.thumbnailUrl ? { thumbnailUrl: row.thumbnailUrl } : {}),
      createdAt: mysqlDatetimeToIso(row.createdAt),
      qualityScore: row.qualityScore,
      mode: (row.mode as GenerationMode) || "live",
      category: row.category,
      languageRatio: { bangla: row.banglaRatio, english: row.englishRatio },
      hasSources: Boolean(row.hasSources),
      sourceCount: row.sourceCount,
      result: JSON.parse(row.resultJson) as GenerationResult,
    }));
  });

  if (dbRes.ok) return dbRes.value;

  await seedMemoryFromLegacyJsonOnce();
  if (memory.kvMode) {
    const ordered = Array.from(memory.summaries.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const items: LibraryItem[] = [];
    for (const summary of ordered) {
      const item = memory.library.get(summary.id) || (await kvGetItem(summary.id));
      if (item) items.push(item);
    }
    return items;
  }
  return Array.from(memory.library.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function importLibraryItems(rawItems: unknown[]): Promise<{ added: number; skipped: number }> {
  let added = 0;
  for (const raw of rawItems.slice(0, MAX_ITEMS)) {
    const item = raw as LibraryItem;
    if (!item?.id || !item?.result?.deliverables?.formattedHtml || !item?.result?.input?.brand) continue;
    const existing = await getLibraryItem(item.id);
    if (existing) continue;
    await saveToLibrary({ result: item.result, thumbnailUrl: item.thumbnailUrl }, item.createdAt);
    added += 1;
  }
  return { added, skipped: rawItems.length - added };
}

/* ── App Settings (Server-side Runtime Overrides in MySQL) ───────────── */

export async function getSetting(key: string): Promise<string | null> {
  await seedMemoryFromLegacyJsonOnce();
  const dbRes = await withMysql(async (db) => {
    const rows = await db.select().from(appSettings).where(eq(appSettings.settingKey, key)).limit(1);
    return rows[0]?.settingValue ?? null;
  });
  if (dbRes.ok) return dbRes.value;
  await syncKvSettingsIfStale();
  return memory.settings.get(key) ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await seedMemoryFromLegacyJsonOnce();
  if (memory.kvMode || (await getStoreKv())) {
    memory.kvMode = true;
    try {
      const fresh = (await kvGetSettings()) || Object.fromEntries(memory.settings);
      fresh[key] = value;
      memory.settings.clear();
      for (const [k, v] of Object.entries(fresh)) memory.settings.set(k, v);
      await kvPutSettings(fresh);
      kvSettingsSyncedAt = Date.now();
    } catch {
      memory.settings.set(key, value);
    }
  } else {
    memory.settings.set(key, value);
    persistLocal();
  }
  const nowSql = nowMysqlDatetime();
  await withMysql(async (db) => {
    await db
      .insert(appSettings)
      .values({ settingKey: key, settingValue: value, updatedAt: nowSql })
      .onDuplicateKeyUpdate({ set: { settingValue: value, updatedAt: nowSql } });
  });
}

export async function deleteSetting(key: string): Promise<void> {
  await seedMemoryFromLegacyJsonOnce();
  if (memory.kvMode || (await getStoreKv())) {
    memory.kvMode = true;
    try {
      const fresh = (await kvGetSettings()) || Object.fromEntries(memory.settings);
      delete fresh[key];
      memory.settings.clear();
      for (const [k, v] of Object.entries(fresh)) memory.settings.set(k, v);
      await kvPutSettings(fresh);
      kvSettingsSyncedAt = Date.now();
    } catch {
      memory.settings.delete(key);
    }
  } else {
    memory.settings.delete(key);
    persistLocal();
  }
  await withMysql(async (db) => {
    await db.delete(appSettings).where(eq(appSettings.settingKey, key));
  });
}

/* ── Cross-Isolate Generation Cache (L1 Memory + L2 MySQL) ────────────── */

export async function getCachedResult(cacheKey: string): Promise<GenerationResult | undefined> {
  const hit = isolateGenerationCache.get(cacheKey);
  if (hit) return structuredClone(hit);

  const now = Date.now();
  const dbRes = await withMysql(async (db) => {
    const rows = await db
      .select()
      .from(generationCache)
      .where(eq(generationCache.cacheKey, cacheKey))
      .limit(1);
    const row = rows[0];
    if (!row) return undefined;
    if (row.expiresAt < now) {
      await db.delete(generationCache).where(eq(generationCache.cacheKey, cacheKey));
      return undefined;
    }
    return JSON.parse(row.resultJson) as GenerationResult;
  });

  if (dbRes.ok) {
    if (dbRes.value) isolateGenerationCache.set(cacheKey, dbRes.value);
    return dbRes.value ? structuredClone(dbRes.value) : undefined;
  }

  const mem = memory.cache.get(cacheKey);
  if (!mem) return undefined;
  if (mem.expiresAt < now) {
    memory.cache.delete(cacheKey);
    return undefined;
  }
  return structuredClone(mem.result);
}

export async function setCachedResult(
  cacheKey: string,
  result: GenerationResult,
  ttlMs = 6 * 60 * 60 * 1000
): Promise<void> {
  const copy = structuredClone(result);
  isolateGenerationCache.set(cacheKey, copy);
  const now = Date.now();
  const expiresAt = now + ttlMs;
  memory.cache.set(cacheKey, { result: copy, expiresAt });

  await withMysql(async (db) => {
    const payload = JSON.stringify(copy);
    await db
      .insert(generationCache)
      .values({ cacheKey, resultJson: payload, expiresAt, createdAt: now })
      .onDuplicateKeyUpdate({ set: { resultJson: payload, expiresAt, createdAt: now } });
    // Opportunistically prune expired entries
    await db.delete(generationCache).where(lt(generationCache.expiresAt, now));
  });
}

export async function clearAllCachedResults(): Promise<number> {
  const l1Count = isolateGenerationCache.size;
  isolateGenerationCache.clear();
  const memCount = memory.cache.size;
  memory.cache.clear();

  const dbRes = await withMysql(async (db) => {
    const rows = await db.select({ count: sql<number>`COUNT(*)` }).from(generationCache);
    const total = Number(rows[0]?.count || 0);
    if (total > 0) await db.delete(generationCache);
    return total;
  });

  return dbRes.ok ? Math.max(l1Count, dbRes.value) : Math.max(l1Count, memCount);
}

/* ── Edge Rate Limiter (MySQL + Isolate Window) ───────────────────────── */

export function extractClientIdentity(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

export async function enforceRateLimit(
  request: Request,
  options: { scope: string; windowMs: number; max: number; label: string }
): Promise<void> {
  const ip = extractClientIdentity(request);
  const bucketKey = `${options.scope}:${ip}`.slice(0, 128);
  const now = Date.now();

  const dbRes = await withMysql(async (db) => {
    const rows = await db.select().from(rateLimits).where(eq(rateLimits.bucketKey, bucketKey)).limit(1);
    const current = rows[0];
    if (!current || current.resetAt <= now) {
      const resetAt = now + options.windowMs;
      await db
        .insert(rateLimits)
        .values({ bucketKey, hitCount: 1, resetAt })
        .onDuplicateKeyUpdate({ set: { hitCount: 1, resetAt } });
      return { count: 1, resetAt };
    }
    const nextCount = current.hitCount + 1;
    await db
      .update(rateLimits)
      .set({ hitCount: nextCount })
      .where(eq(rateLimits.bucketKey, bucketKey));
    return { count: nextCount, resetAt: current.resetAt };
  });

  let count: number;
  let resetAt: number;

  if (dbRes.ok) {
    count = dbRes.value.count;
    resetAt = dbRes.value.resetAt;
  } else {
    let bucket = memory.rateLimits.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      memory.rateLimits.set(bucketKey, bucket);
    }
    bucket.count += 1;
    count = bucket.count;
    resetAt = bucket.resetAt;
  }

  if (count > options.max) {
    const seconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    throw new AppError(
      "RATE_LIMITED",
      `Too many ${options.label}. Please wait ${seconds}s and try again.`
    );
  }
}
