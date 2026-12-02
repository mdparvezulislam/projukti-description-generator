"use client";

import React from "react";
import Link from "next/link";
import { useStudio } from "./StudioProvider";

export function Footer() {
  const { config } = useStudio();
  const live = Boolean(config?.hasApiKey) && !config?.demoMode;
  const driver = config?.database?.driver || "memory-fallback";

  return (
    <footer className="mt-8 border-t-2 border-ink bg-ink text-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-3 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-7">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-white">
            Projukti Description Generator
          </span>
          <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/50">
            Ecommerce Product Generator · v{config?.version || "4.0.0"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] font-bold uppercase tracking-[0.1em] text-white/60">
          <span className="flex items-center gap-1.5">
            <span className={live ? "h-1.5 w-1.5 rounded-full bg-success" : "h-1.5 w-1.5 rounded-full bg-warn"} aria-hidden />
            {live ? "Gemini live" : "Demo mode"}
          </span>
          <span aria-hidden>·</span>
          <span>{driver === "hyperdrive" ? "Hyperdrive MySQL" : driver === "mysql" ? "MySQL" : driver === "kv" ? "Cloudflare KV" : "Session store"}</span>
          <span aria-hidden>·</span>
          <Link href="/settings" className="hover:text-white hover:underline">
            Settings
          </Link>
        </div>
      </div>
    </footer>
  );
}
