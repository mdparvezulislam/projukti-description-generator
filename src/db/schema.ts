import {
  bigint,
  boolean,
  datetime,
  index,
  int,
  longtext,
  mediumtext,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

export const libraryItems = mysqlTable(
  "library_items",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    brand: varchar("brand", { length: 100 }).notNull(),
    category: varchar("category", { length: 120 }).notNull(),
    mode: varchar("mode", { length: 24 }).notNull(),
    qualityScore: int("quality_score").notNull().default(0),
    banglaRatio: int("bangla_ratio").notNull().default(0),
    englishRatio: int("english_ratio").notNull().default(0),
    hasSources: boolean("has_sources").notNull().default(false),
    sourceCount: int("source_count").notNull().default(0),
    thumbnailUrl: mediumtext("thumbnail_url"),
    resultJson: longtext("result_json").notNull(),
    byteSize: int("byte_size").notNull().default(0),
    createdAt: datetime("created_at", { mode: "string", fsp: 3 }).notNull(),
    updatedAt: datetime("updated_at", { mode: "string", fsp: 3 }).notNull(),
  },
  (table) => [
    index("idx_library_created").on(table.createdAt),
    index("idx_library_brand_created").on(table.brand, table.createdAt),
    index("idx_library_score").on(table.qualityScore),
  ]
);

export const appSettings = mysqlTable("app_settings", {
  settingKey: varchar("setting_key", { length: 64 }).primaryKey(),
  settingValue: text("setting_value").notNull(),
  updatedAt: datetime("updated_at", { mode: "string", fsp: 3 }).notNull(),
});

export const generationCache = mysqlTable(
  "generation_cache",
  {
    cacheKey: varchar("cache_key", { length: 64 }).primaryKey(),
    resultJson: longtext("result_json").notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [index("idx_cache_expires").on(table.expiresAt)]
);

export const rateLimits = mysqlTable("rate_limits", {
  bucketKey: varchar("bucket_key", { length: 128 }).primaryKey(),
  hitCount: int("hit_count").notNull().default(0),
  resetAt: bigint("reset_at", { mode: "number" }).notNull(),
});

export type LibraryItemRow = typeof libraryItems.$inferSelect;
export type NewLibraryItemRow = typeof libraryItems.$inferInsert;
