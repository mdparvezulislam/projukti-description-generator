import type { LibraryItem } from "../types";
import { isCloudflareWorkersRuntime } from "./env";

/**
 * Durable local fallback for the library + settings when no MySQL database is
 * configured. Writes `data/store.json` (mode 0600) so a local install keeps its
 * saved descriptions and API key across restarts. Cloudflare Workers has no
 * filesystem, so this module is a no-op there.
 */

const STORE_VERSION = 1;
const STORE_FILE = "store.json";

export interface LocalStoreSnapshot {
  version: number;
  savedAt: string;
  settings: Record<string, string>;
  library: LibraryItem[];
}

export function emptySnapshot(): LocalStoreSnapshot {
  return { version: STORE_VERSION, savedAt: new Date().toISOString(), settings: {}, library: [] };
}

function fsAvailable(): boolean {
  return !isCloudflareWorkersRuntime() && typeof process !== "undefined" && Boolean(process.versions?.node);
}

async function storePaths(): Promise<{ dir: string; file: string; tmp: string }> {
  const path = await import("node:path");
  const dir = path.join(process.cwd(), "data");
  return { dir, file: path.join(dir, STORE_FILE), tmp: path.join(dir, `${STORE_FILE}.tmp`) };
}

export async function readLocalStore(): Promise<LocalStoreSnapshot | null> {
  if (!fsAvailable()) return null;
  try {
    const fs = await import("node:fs/promises");
    const { file } = await storePaths();
    const raw = await fs.readFile(file, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreSnapshot>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      version: typeof parsed.version === "number" ? parsed.version : STORE_VERSION,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
      settings: parsed.settings && typeof parsed.settings === "object" ? parsed.settings : {},
      library: Array.isArray(parsed.library) ? parsed.library.filter((item) => item?.id && item?.result) : [],
    };
  } catch {
    return null;
  }
}

async function writeLocalStore(snapshot: LocalStoreSnapshot): Promise<void> {
  const fs = await import("node:fs/promises");
  const { dir, file, tmp } = await storePaths();
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.writeFile(tmp, JSON.stringify(snapshot), { encoding: "utf-8", mode: 0o600 });
  await fs.rename(tmp, file);
}

let timer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
let lastSnapshot: (() => LocalStoreSnapshot) | null = null;
let writing: Promise<void> | null = null;

/** Debounced, crash-safe persistence. Safe to call on every mutation. */
export function schedulePersist(getSnapshot: () => LocalStoreSnapshot): void {
  if (!fsAvailable()) return;
  lastSnapshot = getSnapshot;
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushPersist();
  }, 400);
  // Do not keep the process alive just to flush the store.
  (timer as unknown as { unref?: () => void }).unref?.();
}

export async function flushPersist(): Promise<void> {
  if (!dirty || !lastSnapshot) return;
  dirty = false;
  const snapshot = lastSnapshot();
  writing = writeLocalStore(snapshot).catch(() => undefined);
  await writing;
}
