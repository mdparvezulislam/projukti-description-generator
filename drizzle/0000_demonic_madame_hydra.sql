CREATE TABLE `app_settings` (
	`setting_key` varchar(64) NOT NULL,
	`setting_value` text NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `app_settings_setting_key` PRIMARY KEY(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `generation_cache` (
	`cache_key` varchar(64) NOT NULL,
	`result_json` longtext NOT NULL,
	`expires_at` bigint NOT NULL,
	`created_at` bigint NOT NULL,
	CONSTRAINT `generation_cache_cache_key` PRIMARY KEY(`cache_key`)
);
--> statement-breakpoint
CREATE TABLE `library_items` (
	`id` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`brand` varchar(100) NOT NULL,
	`category` varchar(120) NOT NULL,
	`mode` varchar(24) NOT NULL,
	`quality_score` int NOT NULL DEFAULT 0,
	`bangla_ratio` int NOT NULL DEFAULT 0,
	`english_ratio` int NOT NULL DEFAULT 0,
	`has_sources` boolean NOT NULL DEFAULT false,
	`source_count` int NOT NULL DEFAULT 0,
	`thumbnail_url` mediumtext,
	`result_json` longtext NOT NULL,
	`byte_size` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `library_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`bucket_key` varchar(128) NOT NULL,
	`hit_count` int NOT NULL DEFAULT 0,
	`reset_at` bigint NOT NULL,
	CONSTRAINT `rate_limits_bucket_key` PRIMARY KEY(`bucket_key`)
);
--> statement-breakpoint
CREATE INDEX `idx_cache_expires` ON `generation_cache` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_library_created` ON `library_items` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_library_brand_created` ON `library_items` (`brand`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_library_score` ON `library_items` (`quality_score`);