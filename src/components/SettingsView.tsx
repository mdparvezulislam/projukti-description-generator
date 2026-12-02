"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  clearGenerationCache,
  clearLibrary as apiClearLibrary,
  importLibrary,
  removeApiKey,
  restoreServerApiKey,
  saveApiKey,
  testApiKey,
} from "../lib/api";
import { CATEGORIES, LANGUAGE_MIXES, LAYOUT_STYLES, LENGTHS, TONES } from "../lib/storage";
import { cx, formatBytes } from "../lib/format";
import { useStudio } from "./StudioProvider";
import {
  Badge,
  Button,
  Card,
  Collapsible,
  Field,
  PanelHeader,
  Select,
  TextInput,
  Toggle,
  useToast,
} from "./ui";

const TASK_LABELS: Record<string, string> = {
  analyze: "Analyze",
  research: "Research",
  write: "Write",
  qc: "Quality",
  refine: "Refine",
};

export function SettingsView() {
  const { config, library, stats, draft, patchDraft, refreshConfig, refreshAll, savedDefaults, saveAsDefaults, resetDefaults } =
    useStudio();
  const toast = useToast();
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [changingKey, setChangingKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [restoringEnvKey, setRestoringEnvKey] = useState(false);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [confirmClearLibrary, setConfirmClearLibrary] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const live = Boolean(config?.hasApiKey) && !config?.demoMode;
  const driver = config?.database?.driver || "memory-fallback";

  const handleSaveKey = async () => {
    if (!keyInput.trim()) {
      toast("Paste a Gemini API key first.", "error");
      return;
    }
    setSavingKey(true);
    try {
      const response = await saveApiKey(keyInput.trim());
      setKeyInput("");
      setChangingKey(false);
      await refreshConfig();
      toast(response.message || "Gemini key verified and saved.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "That key did not work.", "error");
    } finally {
      setSavingKey(false);
    }
  };

  const handleRestoreEnvKey = async () => {
    setRestoringEnvKey(true);
    try {
      const response = await restoreServerApiKey();
      setChangingKey(false);
      await refreshConfig();
      toast(response.message, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not restore server default key.", "error");
    } finally {
      setRestoringEnvKey(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const response = await testApiKey();
      toast(response.result.message, "success");
      await refreshConfig();
    } catch (error) {
      toast(error instanceof Error ? error.message : "The key test failed.", "error");
    } finally {
      setTesting(false);
    }
  };

  const handleRemove = async (mode?: "revert" | "disable") => {
    setRemoving(true);
    try {
      const response = await removeApiKey(mode);
      setChangingKey(false);
      await refreshConfig();
      toast(response.message, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update key status.", "error");
    } finally {
      setRemoving(false);
    }
  };

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      await refreshConfig();
      toast("Model catalog refreshed.", "success");
    } finally {
      setRefreshingModels(false);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const response = await clearGenerationCache();
      toast(`Cleared ${response.cleared} cached description${response.cleared === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not clear the cache.", "error");
    } finally {
      setClearingCache(false);
    }
  };

  const handleClearLibrary = async () => {
    try {
      const response = await apiClearLibrary();
      setConfirmClearLibrary(false);
      await refreshAll();
      toast(`Removed ${response.removed} saved description${response.removed === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not clear the library.", "error");
    }
  };

  const handleImport = async (file: File | undefined | null) => {
    if (!file) return;
    setImporting(true);
    try {
      const parsed = JSON.parse(await file.text()) as { items?: unknown[] } | unknown[];
      const list = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(list)) throw new Error("That file is not a library export.");
      const response = await importLibrary(list);
      await refreshAll();
      toast(`Imported ${response.added} description${response.added === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Import failed.", "error");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveDefaults = () => {
    saveAsDefaults();
    toast("Defaults saved for this browser.", "success");
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <PanelHeader
        eyebrow="Setup"
        title="Settings"
        description="Connect Gemini once, set your house style, and everything else is remembered automatically."
        icon={<Gauge className="h-4 w-4 text-brand" aria-hidden />}
        actions={<Badge tone="ink">v{config?.version || "4.0.0"}</Badge>}
      />

      {/* 1. Gemini connection */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className={cx(
                "flex h-8 w-8 items-center justify-center border-2 border-ink",
                live ? "bg-success text-white" : "bg-warn text-white"
              )}
            >
              {live ? <Wifi className="h-4 w-4" aria-hidden /> : <WifiOff className="h-4 w-4" aria-hidden />}
            </span>
            <div>
              <h2 className="font-display text-[13px] font-bold uppercase leading-none tracking-tight text-ink">
                1 · Gemini connection
              </h2>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-muted">
                {live
                  ? `Live · ${config?.catalogCount || 0} models available`
                  : config?.hasApiKey
                    ? "Key present but demo mode is forced"
                    : "Demo mode · offline template"}
              </p>
            </div>
          </div>
          <Badge tone={live ? "success" : "warn"}>{live ? "Google grounding on" : "no live model"}</Badge>
        </div>

        <div className="space-y-2.5 px-3.5 py-3">
          {config?.hasApiKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-ink/15 bg-paper px-2.5 py-2">
              <div className="min-w-0">
                <p className="micro-label text-muted-soft">Active key</p>
                <p className="font-mono text-[12px] font-bold text-ink">{config.keyHint}</p>
                <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-wide text-muted">
                  source:{" "}
                  {config.keySource === "env"
                    ? "server default secret"
                    : config.keySource === "database"
                      ? config.hasEnvKey
                        ? "saved in app (overrides server key)"
                        : "saved in app"
                      : "active"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant={changingKey ? "secondary" : "brand"}
                  onClick={() => setChangingKey((v) => !v)}
                  icon={<KeyRound className="h-3 w-3" aria-hidden />}
                >
                  {changingKey ? "Cancel" : "Change key"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleTest()}
                  loading={testing}
                  icon={<Zap className="h-3 w-3" aria-hidden />}
                >
                  Test
                </Button>
                {config.keySource === "database" && config.hasEnvKey && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRemove("revert")}
                    loading={removing}
                    icon={<RotateCcw className="h-3 w-3" aria-hidden />}
                  >
                    Use server key
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleRemove("disable")}
                  loading={removing}
                  icon={<Trash2 className="h-3 w-3" aria-hidden />}
                >
                  {config.keySource === "env" ? "Disconnect" : "Remove"}
                </Button>
              </div>
            </div>
          )}

          {(!config?.hasApiKey || changingKey) && (
            <div className="space-y-2 border-2 border-ink/15 bg-paper/60 p-2.5">
              <Field
                label={config?.hasApiKey ? "Replace Gemini API key" : "Gemini API key"}
                htmlFor="api-key-input"
                hint="Supports both Google AI Studio keys (AIza...) and Google Cloud Gemini auth keys (AQ....). Verified live before saving; stored durably server-side."
              >
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
                    <TextInput
                      id="api-key-input"
                      type={showKey ? "text" : "password"}
                      value={keyInput}
                      onChange={(event) => setKeyInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleSaveKey();
                        }
                      }}
                      placeholder="AIza... or AQ...."
                      autoComplete="off"
                      spellCheck={false}
                      className="pl-8 pr-9 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((value) => !value)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center text-muted hover:text-ink"
                    >
                      {showKey ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="brand" onClick={() => void handleSaveKey()} loading={savingKey}>
                      Save & verify
                    </Button>
                    {config?.envKeyDisabled && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleRestoreEnvKey()}
                        loading={restoringEnvKey}
                        icon={<RefreshCw className="h-3 w-3" aria-hidden />}
                      >
                        Reconnect server key
                      </Button>
                    )}
                  </div>
                </div>
              </Field>
              <p className="text-[10.5px] font-semibold leading-snug text-muted">
                Create or rotate keys anytime at{" "}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="font-bold text-brand-dark underline">
                  aistudio.google.com/apikey
                </a>
                . Saved keys persist in MySQL / Cloudflare KV across deployments and override any server default key.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Vision", on: Boolean(config?.hasApiKey) },
              { label: "Search", on: Boolean(config?.features?.grounding) },
              { label: "Deep read", on: Boolean(config?.features?.deepRead) },
              { label: "Review", on: Boolean(config?.features?.qc) },
            ].map((feature) => (
              <div key={feature.label} className="flex items-center gap-1.5 border-2 border-ink/15 bg-white px-2 py-1.5">
                <span className={cx("h-1.5 w-1.5 flex-shrink-0", feature.on ? "bg-success" : "bg-muted-soft")} aria-hidden />
                <span className="text-[9.5px] font-black uppercase tracking-wide text-muted">{feature.label}</span>
                <span className="ml-auto text-[9.5px] font-black uppercase tracking-wide text-ink">{feature.on ? "on" : "off"}</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* 2. Defaults */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-white px-3.5 py-2.5">
          <div>
            <h2 className="font-display text-[13px] font-bold uppercase leading-none tracking-tight text-ink">
              2 · Your defaults
            </h2>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-muted">
              {savedDefaults ? "Saved in this browser · applied to new sessions" : "Not saved yet"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="xs" variant="brand" onClick={saveDefaults} icon={<BookmarkCheck className="h-3 w-3" aria-hidden />}>
              Save as default
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                resetDefaults();
                toast("Saved defaults cleared.", "info");
              }}
              icon={<RotateCcw className="h-3 w-3" aria-hidden />}
            >
              Clear
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 px-3.5 py-3 sm:grid-cols-2">
          <Field label="Brand / store name" htmlFor="default-brand">
            <TextInput
              id="default-brand"
              value={draft.brand}
              onChange={(event) => patchDraft({ brand: event.target.value.slice(0, 80) })}
              placeholder="Projukti"
            />
          </Field>
          <Field label="Category" htmlFor="default-category">
            <Select id="default-category" value={draft.category} onChange={(event) => patchDraft({ category: event.target.value })}>
              <option value="">Auto-detect</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tone" htmlFor="default-tone">
            <Select id="default-tone" value={draft.tone} onChange={(event) => patchDraft({ tone: event.target.value as typeof draft.tone })}>
              {TONES.map((tone) => (
                <option key={tone.value} value={tone.value}>
                  {tone.label} — {tone.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Length" htmlFor="default-length">
            <Select id="default-length" value={draft.length} onChange={(event) => patchDraft({ length: event.target.value as typeof draft.length })}>
              {LENGTHS.map((length) => (
                <option key={length.value} value={length.value}>
                  {length.label} — {length.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Description layout" htmlFor="default-layout" className="sm:col-span-2">
            <Select
              id="default-layout"
              value={draft.layoutStyle}
              onChange={(event) => patchDraft({ layoutStyle: event.target.value as typeof draft.layoutStyle })}
            >
              {LAYOUT_STYLES.map((layout) => (
                <option key={layout.value} value={layout.value}>
                  {layout.label} — {layout.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language mix" htmlFor="default-language" className="sm:col-span-2">
            <Select
              id="default-language"
              value={draft.languageMix}
              onChange={(event) => patchDraft({ languageMix: event.target.value as typeof draft.languageMix })}
            >
              {LANGUAGE_MIXES.map((mix) => (
                <option key={mix.value} value={mix.value}>
                  {mix.label} — {mix.hint}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              checked={draft.deepResearch}
              onChange={(deepResearch) => patchDraft({ deepResearch })}
              label="Deep-read sources by default"
              description="Opens the top search results and verifies specs before writing."
            />
          </div>
        </div>
      </Card>

      {/* 3. Models */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-[13px] font-bold uppercase tracking-tight text-ink">3 · Gemini models</h2>
            <p className="mt-0.5 text-[10.5px] font-semibold text-muted">
              Auto-routed per stage from the live catalog. The newest capable model available to your key wins.
            </p>
          </div>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => void handleRefreshModels()}
            loading={refreshingModels}
            icon={!refreshingModels ? <RefreshCw className="h-3 w-3" aria-hidden /> : undefined}
          >
            Refresh
          </Button>
        </div>

        <div className="mt-2 divide-y-2 divide-ink/10 border-2 border-ink bg-white">
          {(config?.models || []).map((binding) => (
            <div key={binding.task} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-[10px] font-black uppercase tracking-wide text-muted">
                {TASK_LABELS[binding.task] || binding.task}
              </span>
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-mono text-[10px] text-ink">{binding.model}</span>
                <Badge tone={binding.source === "env" ? "warn" : "success"}>{binding.source === "env" ? "override" : "auto"}</Badge>
              </div>
            </div>
          ))}
          {!config?.models?.length && <p className="px-2.5 py-3 text-[11px] text-muted">Connect a key to see routing.</p>}
        </div>

        <Collapsible className="mt-2.5 border-ink/30" summary="Advanced environment overrides">
          <p className="text-[10.5px] font-semibold leading-relaxed text-muted">
            Optional, in <code className="font-mono text-ink">.dev.vars</code> (dev) or as Worker secrets:
          </p>
          <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-ink-soft">
            <li>GEMINI_MODEL_ANALYZE / _RESEARCH / _WRITE / _QC / _REFINE</li>
            <li>DISABLE_QC=true · DISABLE_DEEP_READ=true · MAX_DEEP_READ_PAGES=3</li>
            <li>DATABASE_URL=mysql://… (optional, for MySQL storage)</li>
          </ul>
        </Collapsible>
      </Card>

      {/* 4. Data */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-[13px] font-bold uppercase tracking-tight text-ink">4 · Saved data</h2>
            <p className="mt-0.5 text-[10.5px] font-semibold text-muted">
              {driver === "hyperdrive"
                ? "Stored in MySQL through Cloudflare Hyperdrive."
                : driver === "mysql"
                  ? "Stored in MySQL."
                  : driver === "kv"
                    ? "Stored durably in Cloudflare KV (PROJUKTI_STORE)."
                    : "Stored for this session only. Bind PROJUKTI_STORE or set DATABASE_URL for durability."}
            </p>
          </div>
          <Badge tone={driver === "memory-fallback" ? "neutral" : "success"}>
            <Database className="mr-1 h-3 w-3" aria-hidden />{" "}
            {driver === "kv" ? "cloudflare kv" : driver === "memory-fallback" ? "session only" : "connected"}
          </Badge>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Saved", value: String(library.length) },
            { label: "Size", value: stats ? formatBytes(stats.bytes) : "—" },
            { label: "Cache", value: config?.features.cache ? "on" : "off" },
            { label: "Key", value: config?.hasApiKey ? "set" : "missing" },
          ].map((metric) => (
            <div key={metric.label} className="border-2 border-ink/15 bg-paper px-2 py-1.5">
              <p className="micro-label text-muted-soft">{metric.label}</p>
              <p className="mt-0.5 font-display text-sm font-bold text-ink">{metric.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="secondary" icon={<Download className="h-3 w-3" aria-hidden />} onClick={() => window.open("/api/library/export", "_blank", "noopener")}>
            Export
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={importing ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <Upload className="h-3 w-3" aria-hidden />}
            onClick={() => fileRef.current?.click()}
          >
            Import
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            aria-label="Import a library backup file"
            className="hidden"
            onChange={(event) => void handleImport(event.target.files?.[0])}
          />
          <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3 w-3" aria-hidden />} onClick={() => void handleClearCache()} loading={clearingCache}>
            Clear cache
          </Button>
          {confirmClearLibrary ? (
            <span className="flex items-center gap-1">
              <Button size="sm" variant="danger" onClick={() => void handleClearLibrary()}>
                Confirm delete all
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setConfirmClearLibrary(false)}>
                Cancel
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="ghost" icon={<Trash2 className="h-3 w-3" aria-hidden />} onClick={() => setConfirmClearLibrary(true)}>
              Clear library
            </Button>
          )}
        </div>
      </Card>

      {/* 5. About */}
      <Card className="overflow-hidden">
        <div className="border-b-2 border-ink bg-ink px-3.5 py-2.5 text-white">
          <h2 className="font-display text-[13px] font-bold uppercase tracking-tight">How Projukti works</h2>
        </div>
        <div className="space-y-2.5 px-3.5 py-3">
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              ["Add product", "Photo, link or details — vision and page import do the reading."],
              ["Identify", "Gemini extracts the product name, specs and the right search queries."],
              ["Research", "Google Search grounding plus a deep read of the best sources."],
              ["Write", "One structured call produces the full bilingual listing and SEO pack."],
              ["Review", "AI reviewer plus deterministic checks for ratio, claims and markup."],
              ["Save & reuse", "Keep it in the library, export, or copy straight into your store."],
            ].map(([title, body], index) => (
              <li key={title} className="flex gap-2 border-2 border-ink/15 bg-white px-2.5 py-2">
                <span className="font-display text-[11px] font-bold text-brand">0{index + 1}</span>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wide text-ink">{title}</p>
                  <p className="mt-0.5 text-[10px] font-semibold leading-snug text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-2 border-2 border-success/30 bg-success-soft px-2.5 py-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-success" aria-hidden />
            <p className="text-[10px] font-semibold leading-snug text-ink">
              Originality: copy is written from verified facts, never copied from competitor pages. HTML is sanitised with
              a strict allowlist, page imports block private network addresses, and generation is rate-limited.
            </p>
          </div>

          <div className="flex items-start gap-2 border-2 border-warn/30 bg-warn-soft px-2.5 py-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-warn" aria-hidden />
            <p className="text-[10px] font-semibold leading-snug text-ink">
              Publish responsibly: the agent avoids unverifiable claims, but offers, warranties and prices are your
              responsibility. Check the Quality tab before going live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] font-bold uppercase tracking-wide text-muted">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-brand" aria-hidden /> vinext · React 19 · Tailwind v4
            </span>
            <span>@google/genai</span>
            <span>{config?.runtime === "cloudflare-workers" ? "Cloudflare Workers" : "Node runtime"}</span>
            <span>v{config?.version || "4.0.0"}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
