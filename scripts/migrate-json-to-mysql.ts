import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import type { LibraryItem } from "../src/types";
import { probeDatabaseStatus } from "../src/db/client";
import { libraryStats, saveToLibrary } from "../src/db/repository";

dotenv.config({ path: path.join(process.cwd(), ".env") });
dotenv.config({ path: path.join(process.cwd(), ".env.local"), override: true });
dotenv.config({ path: path.join(process.cwd(), ".dev.vars"), override: true });

async function main() {
  process.env.STRICT_MYSQL = "true";
  const status = await probeDatabaseStatus();
  if (!status.connected || status.driver === "memory-fallback" || status.driver === "kv") {
    console.error("❌ Cannot migrate: MySQL is not connected.", status.message);
    console.error("Set DATABASE_URL in .env.local or .dev.vars and re-run `pnpm run db:seed-legacy`.");
    process.exit(1);
  }

  const libraryPath = path.join(process.cwd(), "data", "library.json");
  let raw: string;
  try {
    raw = await fs.readFile(libraryPath, "utf-8");
  } catch {
    console.log("ℹ️ No data/library.json found — nothing to migrate.");
    return;
  }

  const items = JSON.parse(raw) as LibraryItem[];
  if (!Array.isArray(items) || items.length === 0) {
    console.log("ℹ️ data/library.json is empty — nothing to migrate.");
    return;
  }

  let migrated = 0;
  for (const item of items) {
    if (!item?.id || !item?.result?.deliverables?.formattedHtml) continue;
    await saveToLibrary({ result: item.result, thumbnailUrl: item.thumbnailUrl }, item.createdAt);
    migrated += 1;
  }

  const stats = await libraryStats();
  console.log(
    `✅ Migrated ${migrated} listing(s) to MySQL (${status.hostHint}). Total rows: ${stats.count} (${Math.round(stats.bytes / 1024)} KB).`
  );
}

main().catch((error) => {
  console.error("❌ Migration failed:", error);
  process.exit(1);
});
