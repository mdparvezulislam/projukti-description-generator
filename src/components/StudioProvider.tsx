"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AppConfig, GenerationResult, LibrarySummary } from "../types";
import { getConfig, listLibrary } from "../lib/api";
import {
  clearSavedDefaults,
  DEFAULT_DRAFT,
  loadDraft,
  loadSavedDefaults,
  saveDraft,
  saveSavedDefaults,
  type StudioDefaults,
  type StudioDraft,
} from "../lib/storage";
import type { StudioImage } from "./ImageUploader";

export interface StudioContextValue {
  config: AppConfig | null;
  configError: string | null;
  library: LibrarySummary[];
  stats: { count: number; bytes: number } | null;
  libraryLoading: boolean;
  draft: StudioDraft;
  patchDraft: (patch: Partial<StudioDraft>) => void;
  resetDraft: () => void;
  savedDefaults: StudioDefaults | null;
  saveAsDefaults: () => void;
  resetDefaults: () => void;
  image: StudioImage | null;
  setImage: (image: StudioImage | null) => void;
  result: GenerationResult | null;
  setResult: (result: GenerationResult | null) => void;
  savedIds: Set<string>;
  refreshConfig: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const context = useContext(StudioContext);
  if (!context) throw new Error("useStudio must be used inside StudioProvider.");
  return context;
}

export function StudioProvider({
  children,
  initialConfig = null,
  initialLibrary = [],
  initialStats = null,
}: {
  children: React.ReactNode;
  initialConfig?: AppConfig | null;
  initialLibrary?: LibrarySummary[];
  initialStats?: { count: number; bytes: number } | null;
}) {
  const [config, setConfig] = useState<AppConfig | null>(initialConfig);
  const [configError, setConfigError] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibrarySummary[]>(initialLibrary);
  const [stats, setStats] = useState<{ count: number; bytes: number } | null>(initialStats);
  const [libraryLoading, setLibraryLoading] = useState(initialStats === null);
  const [draft, setDraft] = useState<StudioDraft>(DEFAULT_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const [savedDefaults, setSavedDefaults] = useState<StudioDefaults | null>(null);
  const [image, setImage] = useState<StudioImage | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);

  useEffect(() => {
    setDraft(loadDraft());
    setSavedDefaults(loadSavedDefaults());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => saveDraft(draft), 300);
    return () => window.clearTimeout(timer);
  }, [draft, hydrated]);

  const patchDraft = useCallback((patch: Partial<StudioDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);

  const resetDraft = useCallback(() => {
    const defaults = loadSavedDefaults();
    setDraft({ ...DEFAULT_DRAFT, ...(defaults || {}) });
  }, []);

  const saveAsDefaults = useCallback(() => {
    setSavedDefaults(saveSavedDefaults(draft));
  }, [draft]);

  const resetDefaults = useCallback(() => {
    clearSavedDefaults();
    setSavedDefaults(null);
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const response = await getConfig();
      setConfig(response.config);
      setConfigError(null);
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : "The app server is not responding.");
    }
  }, []);

  const refreshLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const response = await listLibrary();
      setLibrary(response.items);
      setStats(response.stats);
    } catch {
      /* the config banner already reports connectivity problems */
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshConfig(), refreshLibrary()]);
  }, [refreshConfig, refreshLibrary]);

  useEffect(() => {
    if (!initialConfig || initialStats === null) {
      void refreshAll();
    }
  }, [initialConfig, initialStats, refreshAll]);

  const savedIds = useMemo(() => new Set(library.map((item) => item.id)), [library]);

  const value = useMemo<StudioContextValue>(
    () => ({
      config,
      configError,
      library,
      stats,
      libraryLoading,
      draft,
      patchDraft,
      resetDraft,
      savedDefaults,
      saveAsDefaults,
      resetDefaults,
      image,
      setImage,
      result,
      setResult,
      savedIds,
      refreshConfig,
      refreshLibrary,
      refreshAll,
    }),
    [
      config,
      configError,
      draft,
      image,
      library,
      libraryLoading,
      patchDraft,
      refreshAll,
      refreshConfig,
      refreshLibrary,
      resetDefaults,
      resetDraft,
      result,
      saveAsDefaults,
      savedDefaults,
      savedIds,
      stats,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}
