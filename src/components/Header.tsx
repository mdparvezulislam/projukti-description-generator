"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, KeyRound, Sparkles, Wifi, WifiOff } from "lucide-react";
import { cx } from "../lib/format";
import { useStudio } from "./StudioProvider";

const NAV_ITEMS = [
  { href: "/", label: "Studio", match: (p: string) => p === "/", icon: Sparkles },
  { href: "/library", label: "Library", match: (p: string) => p.startsWith("/library"), icon: BookMarked },
  { href: "/settings", label: "Settings", match: (p: string) => p.startsWith("/settings"), icon: KeyRound },
] as const;

export function Header() {
  const pathname = usePathname() || "/";
  const { config, library } = useStudio();
  const live = Boolean(config?.hasApiKey) && !config?.demoMode;

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 sm:px-5 lg:px-7">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center border-2 border-ink bg-ink font-display text-[15px] font-bold tracking-tight text-brand-bright shadow-hard-xs transition-colors group-hover:bg-brand group-hover:text-white">
            PD
          </span>
          <span className="min-w-0">
            <span className="block truncate font-display text-[15px] font-bold uppercase leading-none tracking-tight text-ink sm:text-base">
              Projukti <span className="text-brand">Description Generator</span>
            </span>
            <span className="mt-1 block truncate text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted">
              Ecommerce Product Generator
            </span>
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-1.5">
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "inline-flex min-h-11 items-center gap-1.5 border-2 border-ink px-2.5 py-1.5 text-[10.5px] font-black uppercase tracking-[0.07em] transition-all sm:min-h-10 sm:px-3",
                    active ? "bg-ink text-white shadow-hard-xs" : "bg-white text-ink hover:bg-brand-soft hover:shadow-hard-xs"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 flex-shrink-0" aria-hidden />
                  <span>{item.label}</span>
                  {item.href === "/library" && library.length > 0 && (
                    <span
                      className={cx(
                        "border px-1 text-[9.5px] font-black leading-4 tabular-nums",
                        active ? "border-white/40 bg-white/15 text-white" : "border-ink/40 bg-paper text-ink"
                      )}
                    >
                      {library.length}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <Link
            href="/settings"
            aria-label={live ? "Gemini is connected — open settings" : "Demo mode — connect Gemini in settings"}
            className={cx(
              "inline-flex min-h-10 items-center gap-1.5 border-2 border-ink px-2.5 py-1.5 text-[10.5px] font-black uppercase tracking-[0.07em] transition-colors",
              live ? "bg-success-soft text-success hover:bg-success/15" : "bg-warn-soft text-warn hover:bg-warn/15"
            )}
          >
            {live ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}
            <span className="hidden min-[380px]:inline">{live ? "Gemini live" : "Demo"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
