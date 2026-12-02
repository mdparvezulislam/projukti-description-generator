import type { GenerationMode, LibraryItem, LibrarySummary } from "../types";
import { getWorkerBindings } from "./env";

/**
 * Durable storage on Cloudflare Workers via the `PROJUKTI_STORE` KV binding.
 *
 * Layout:
 *   library:index:v1    { items: LibrarySummary[], bytes: number }
 *   library:item:<id>   full LibraryItem JSON (thumbnail removed to keep values small)
 *   library:thumb:<id>  data URL thumbnail
 *   settings:v1         JSON map of runtime settings (includes the saved API key)
 *
 * The index holds summaries only, so listing never has to read every item. KV
 * *metadata* is deliberately not used: it travels in a header and must stay
 * ASCII-safe, which product titles are not.
 */

const INDEX_KEY = "library:index:v1";
const ITEM_PREFIX = "library:item:";
const THUMB_PREFIX = "library:thumb:";
const SETTINGS_KEY = "settings:v1";
const THUMBNAIL_BUDGET = 24;
const MAX_ITEMS = 400;

export interface KvLike {
  get(key: string, type?: "text" | "json"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number }): Promise<{
    keys: Array<{ name: string; metadata?: unknown }>;
  }>;
}

interface LibraryIndex {
  items: LibrarySummary[];
  bytes: number;
}

let cachedKv: KvLike | null | undefined;
let indexQueue: Promise<unknown> = Promise.resolve();

export async function getStoreKv(): Promise<KvLike | null> {
  if (cachedKv !== undefined) return cachedKv;
  try {
    const bindings = await getWorkerBindings();
    const candidate = bindings?.PROJUKTI_STORE as KvLike | undefined;
    cachedKv = candidate && typeof candidate.get === "function" && typeof candidate.list === "function" ? candidate : null;
  } catch {
    cachedKv = null;
  }
  return cachedKv;
}

export function __setStoreKvForTests(kv: KvLike | null): void {
  cachedKv = kv;
  indexQueue = Promise.resolve();
}

export function byteSizeOf(item: LibraryItem): number {
  try {
    return JSON.stringify(item).length + (item.thumbnailUrl ? item.thumbnailUrl.length : 0);
  } catch {
    return 0;
  }
}

/** Serialises read-modify-write cycles on the index within one isolate. */
function enqueueIndex<T>(work: () => Promise<T>): Promise<T> {
  const run = indexQueue.then(work, work);
  indexQueue = run.catch(() => undefined);
  return run;
}

async function readIndex(kv: KvLike): Promise<LibraryIndex> {
  try {
    const raw = (await kv.get(INDEX_KEY, "json")) as Partial<LibraryIndex> | null;
    if (!raw || !Array.isArray(raw.items)) return { items: [], bytes: 0 };
    return { items: raw.items.filter((item) => Boolean(item?.id)), bytes: Number(raw.bytes) || 0 };
  } catch {
    return { items: [], bytes: 0 };
  }
}

async function writeIndex(kv: KvLike, index: LibraryIndex): Promise<void> {
  await kv.put(INDEX_KEY, JSON.stringify(index));
}

function summaryOfItem(item: LibraryItem, thumbnailUrl?: string): LibrarySummary {
  return {
    id: item.id,
    title: item.title,
    brand: item.brand,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    createdAt: item.createdAt,
    qualityScore: item.qualityScore,
    mode: (item.mode as GenerationMode) || "live",
    category: item.category,
    languageRatio: item.languageRatio,
    hasSources: item.hasSources,
    sourceCount: item.sourceCount,
  };
}

export async function kvListSummaries(): Promise<{ summaries: LibrarySummary[]; bytes: number } | null> {
  const kv = await getStoreKv();
  if (!kv) return null;
  try {
    const index = await readIndex(kv);
    const ordered = [...index.items].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const withThumbs = await Promise.all(
      ordered.map(async (summary, position) => {
        if (position >= THUMBNAIL_BUDGET) return summary;
        const thumb = (await kv.get(`${THUMB_PREFIX}${summary.id}`)) as string | null;
        return typeof thumb === "string" && thumb.startsWith("data:image/")
          ? { ...summary, thumbnailUrl: thumb }
          : summary;
      })
    );
    return { summaries: withThumbs, bytes: index.bytes };
  } catch {
    return null;
  }
}

export async function kvGetItem(id: string): Promise<LibraryItem | null> {
  const kv = await getStoreKv();
  if (!kv) return null;
  try {
    const raw = (await kv.get(`${ITEM_PREFIX}${id}`, "json")) as LibraryItem | null;
    if (!raw) return null;
    const thumb = (await kv.get(`${THUMB_PREFIX}${id}`)) as string | null;
    return typeof thumb === "string" && thumb.startsWith("data:image/") ? { ...raw, thumbnailUrl: thumb } : raw;
  } catch {
    return null;
  }
}

export async function kvPutItem(item: LibraryItem): Promise<void> {
  const kv = await getStoreKv();
  if (!kv) return;
  const { thumbnailUrl, ...rest } = item;
  const bytes = byteSizeOf(item);
  await kv.put(`${ITEM_PREFIX}${item.id}`, JSON.stringify(rest));
  if (thumbnailUrl && thumbnailUrl.startsWith("data:image/")) {
    await kv.put(`${THUMB_PREFIX}${item.id}`, thumbnailUrl);
  } else {
    await kv.delete(`${THUMB_PREFIX}${item.id}`);
  }

  await enqueueIndex(async () => {
    const index = await readIndex(kv);
    const previous = index.items.find((entry) => entry.id === item.id);
    const previousBytes = previous ? estimateSummaryBytes(previous) : 0;
    const summary = summaryOfItem(item, thumbnailUrl);
    const items = index.items.filter((entry) => entry.id !== item.id);
    items.push(summary);
    const sorted = items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    for (const stale of sorted.slice(MAX_ITEMS)) {
      await kv.delete(`${ITEM_PREFIX}${stale.id}`);
      await kv.delete(`${THUMB_PREFIX}${stale.id}`);
    }
    await writeIndex(kv, {
      items: sorted.slice(0, MAX_ITEMS),
      bytes: Math.max(0, index.bytes - previousBytes + bytes),
    });
  });
}

function estimateSummaryBytes(summary: LibrarySummary): number {
  try {
    return JSON.stringify(summary).length;
  } catch {
    return 0;
  }
}

export async function kvDeleteItem(id: string): Promise<void> {
  const kv = await getStoreKv();
  if (!kv) return;
  await Promise.all([kv.delete(`${ITEM_PREFIX}${id}`), kv.delete(`${THUMB_PREFIX}${id}`)]);
  await enqueueIndex(async () => {
    const index = await readIndex(kv);
    const removed = index.items.find((entry) => entry.id === id);
    await writeIndex(kv, {
      items: index.items.filter((entry) => entry.id !== id),
      bytes: Math.max(0, index.bytes - (removed ? estimateSummaryBytes(removed) : 0)),
    });
  });
}

export async function kvClearItems(): Promise<number> {
  const kv = await getStoreKv();
  if (!kv) return 0;
  const index = await readIndex(kv);
  const [items, thumbs] = await Promise.all([
    kv.list({ prefix: ITEM_PREFIX, limit: 1000 }),
    kv.list({ prefix: THUMB_PREFIX, limit: 1000 }),
  ]);
  await Promise.all([...items.keys, ...thumbs.keys].map((key) => kv.delete(key.name)));
  await enqueueIndex(() => writeIndex(kv, { items: [], bytes: 0 }));
  return index.items.length;
}

export async function kvGetSettings(): Promise<Record<string, string> | null> {
  const kv = await getStoreKv();
  if (!kv) return null;
  try {
    const raw = (await kv.get(SETTINGS_KEY, "json")) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") return {};
    const settings: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === "string") settings[key] = value;
    }
    return settings;
  } catch {
    return {};
  }
}

export async function kvPutSettings(settings: Record<string, string>): Promise<void> {
  const kv = await getStoreKv();
  if (!kv) return;
  await kv.put(SETTINGS_KEY, JSON.stringify(settings));
}
