"use client";

import React from "react";
import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { StudioProvider, useStudio } from "./StudioProvider";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { ToastProvider } from "./ui";

/** Client-side app chrome shared by every route. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <StudioProvider>
        <Chrome>{children}</Chrome>
      </StudioProvider>
    </ToastProvider>
  );
}

function Chrome({ children }: { children: React.ReactNode }) {
  const { configError, refreshAll } = useStudio();

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:border-2 focus:border-ink focus:bg-white focus:px-3 focus:py-2 focus:text-[11px] focus:font-black focus:uppercase focus:tracking-wide focus:text-ink"
      >
        Skip to content
      </a>
      <Header />
      <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:px-7">
        {configError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 border-2 border-danger/50 bg-danger-soft px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <WifiOff className="h-4 w-4 flex-shrink-0 text-danger" aria-hidden />
              <p className="text-[11px] font-bold leading-snug tracking-wide text-danger">{configError}</p>
            </div>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex min-h-9 items-center gap-1.5 border-2 border-ink bg-white px-2.5 py-1 text-[10.5px] font-black uppercase tracking-wide text-ink hover:bg-paper"
            >
              <RefreshCw className="h-3 w-3" aria-hidden /> Retry
            </button>
          </div>
        )}
        {children}
      </main>
      <Footer />
    </div>
  );
}

/** Route-level error fallback. */
export function RouteError({ error, reset }: { error: Error; reset?: () => void }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center gap-3 py-20 text-center">
      <span className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-danger text-white">
        <AlertTriangle className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="font-display text-lg font-bold uppercase tracking-tight text-ink">Something went wrong</h1>
      <p className="text-xs font-semibold text-muted">{error.message}</p>
      <button
        type="button"
        onClick={reset || (() => window.location.reload())}
        className="inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-ink px-4 py-2 text-[11px] font-black uppercase tracking-wide text-white shadow-hard-xs"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Reload
      </button>
    </div>
  );
}
