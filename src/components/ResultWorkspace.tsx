"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Code,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Gauge,
  Globe,
  LayoutTemplate,
  ListChecks,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Wand2,
} from "lucide-react";
import type { DescriptionLayout, GenerationRequestInputs, GenerationResult } from "../types";
import {
  getLayoutMeta,
  renderDescriptionLayoutHtml,
  renderDescriptionLayoutPlainText,
} from "../lib/layouts";
import { LANGUAGE_MIXES, LENGTHS, TONES } from "../lib/storage";
import { copyToClipboard, copyText } from "../lib/clipboard";
import {
  downloadText,
  resultToCsv,
  resultToHtmlDocument,
  resultToJson,
  resultToMarkdown,
  safeFilename,
} from "../lib/export";
import { formatDateTime, formatRelative, qualityLabel } from "../lib/format";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  ScoreRing,
  Tabs,
  TextInput,
  useToast,
  type TabItem,
} from "./ui";
import {
  ContentPanel,
  DescriptionPanel,
  JsonPanel,
  QualityPanel,
  ResearchPanel,
  SeoPanel,
} from "./panels";

const REFINE_PRESETS: Array<{ label: string; instruction: string }> = [
  {
    label: "Deeper Key Features",
    instruction:
      "Expand the Key Features section so every feature has a crisp bold title and two factual, benefit-rich sentences grounded strictly in verified product specs.",
  },
  { label: "More persuasive", instruction: "Make the copy more persuasive and benefit-driven without changing any facts. Keep the same HTML structure." },
  { label: "Shorter + punchier", instruction: "Make it noticeably shorter and punchier: trim filler, keep every required section and the SEO fields valid." },
  { label: "Add offer urgency", instruction: "Add an honest limited-stock / order-now urgency angle in the CTA and hooks without inventing discounts or deadlines." },
  { label: "Stronger Bangla", instruction: "Rewrite the Bangla so it sounds like a native Bangladeshi shopkeeper wrote it. Remove any translation feel while keeping the specs in English." },
  { label: "Sharper SEO title", instruction: "Rewrite the SEO title to be more searchable and click-worthy (keep it under 65 characters) and update the meta fields to match." },
  { label: "More FAQs", instruction: "Add two more buyer FAQs about delivery, warranty and compatibility, keeping the answers factual and based only on existing information." },
];

export function ResultWorkspace({
  result,
  isSaved,
  saving,
  onSave,
  onRegenerate,
  onRefine,
  refining,
  refineDisabled,
  activeLayout,
  onLayoutChange,
  pendingStyle,
}: {
  result: GenerationResult;
  isSaved: boolean;
  saving: boolean;
  onSave: () => void;
  onRegenerate: () => void;
  onRefine: (instruction: string) => Promise<void>;
  refining: boolean;
  refineDisabled?: boolean;
  activeLayout?: DescriptionLayout;
  onLayoutChange?: (layout: DescriptionLayout) => void;
  pendingStyle?: Pick<GenerationRequestInputs, "brand" | "tone" | "length" | "languageMix">;
}) {
  const [tab, setTab] = useState("description");
  const [refineInput, setRefineInput] = useState("");
  const generatedLayout: DescriptionLayout = result.input.layoutStyle || "editorial-pro";
  const [localLayout, setLocalLayout] = useState<DescriptionLayout>(generatedLayout);
  const exportDetailsRef = useRef<HTMLDetailsElement>(null);
  const toast = useToast();
  const { deliverables: d, quality, meta, identity, research } = result;

  useEffect(() => {
    setLocalLayout(result.input.layoutStyle || "editorial-pro");
  }, [result.id, result.input.layoutStyle]);

  const effectiveLayout: DescriptionLayout = activeLayout || localLayout;
  const handleLayoutSwitch = (next: DescriptionLayout) => {
    setLocalLayout(next);
    onLayoutChange?.(next);
  };

  const canRerenderLayout = Boolean(d.keyFeatures && d.keyFeatures.length);
  const effectiveResult = useMemo<GenerationResult>(() => {
    if (effectiveLayout === generatedLayout && d.formattedHtml) return result;
    if (!canRerenderLayout) return result;
    const formattedHtml = renderDescriptionLayoutHtml(
      d,
      identity,
      { brand: result.input.brand, languageMix: result.input.languageMix, tone: result.input.tone },
      effectiveLayout
    );
    const plainText = renderDescriptionLayoutPlainText(
      d,
      identity,
      { brand: result.input.brand, languageMix: result.input.languageMix, tone: result.input.tone },
      effectiveLayout
    );
    return {
      ...result,
      input: { ...result.input, layoutStyle: effectiveLayout },
      deliverables: { ...d, formattedHtml, plainText },
    };
  }, [canRerenderLayout, d, effectiveLayout, generatedLayout, identity, result]);

  const styleChanges = useMemo(() => {
    if (!pendingStyle) return [];
    const diffs: string[] = [];
    if (pendingStyle.languageMix !== result.input.languageMix) {
      const label = LANGUAGE_MIXES.find((m) => m.value === pendingStyle.languageMix)?.label || pendingStyle.languageMix;
      diffs.push(`Language → ${label}`);
    }
    if (pendingStyle.tone !== result.input.tone) {
      const label = TONES.find((t) => t.value === pendingStyle.tone)?.label || pendingStyle.tone;
      diffs.push(`Tone → ${label}`);
    }
    if (pendingStyle.length !== result.input.length) {
      const label = LENGTHS.find((l) => l.value === pendingStyle.length)?.label || pendingStyle.length;
      diffs.push(`Length → ${label}`);
    }
    const nextBrand = pendingStyle.brand.trim();
    if (nextBrand && nextBrand !== result.input.brand) {
      diffs.push(`Brand → ${nextBrand}`);
    }
    return diffs;
  }, [pendingStyle, result.input.brand, result.input.languageMix, result.input.length, result.input.tone]);

  const tabs: TabItem[] = useMemo(
    () => [
      { id: "description", label: "Description", icon: <LayoutTemplate className="h-3.5 w-3.5" aria-hidden /> },
      { id: "seo", label: "SEO pack", icon: <Target className="h-3.5 w-3.5" aria-hidden /> },
      { id: "content", label: "Content blocks", icon: <ListChecks className="h-3.5 w-3.5" aria-hidden /> },
      { id: "research", label: "Research", icon: <Globe className="h-3.5 w-3.5" aria-hidden />, count: research.sources.length },
      { id: "quality", label: "Quality", icon: <Gauge className="h-3.5 w-3.5" aria-hidden />, count: quality.checks.length },
      { id: "json", label: "JSON", icon: <FileJson className="h-3.5 w-3.5" aria-hidden /> },
    ],
    [quality.checks.length, research.sources.length]
  );

  const exportFile = (format: "html" | "json" | "md" | "csv") => {
    const base = safeFilename(d.slug || identity.productName);
    if (format === "html") downloadText(`${base}.html`, resultToHtmlDocument(effectiveResult), "text/html");
    if (format === "json") downloadText(`${base}.json`, resultToJson(effectiveResult), "application/json");
    if (format === "md") downloadText(`${base}.md`, resultToMarkdown(effectiveResult), "text/markdown");
    if (format === "csv") downloadText(`${base}.csv`, resultToCsv(effectiveResult), "text/csv");
    if (exportDetailsRef.current) exportDetailsRef.current.open = false;
    toast(`Downloaded ${format.toUpperCase()} (${getLayoutMeta(effectiveLayout).shortLabel}).`, "success");
  };

  const copyRich = async () => {
    const ok = await copyToClipboard(
      effectiveResult.deliverables.formattedHtml,
      effectiveResult.deliverables.plainText
    );
    toast(
      ok ? `Copied ${getLayoutMeta(effectiveLayout).shortLabel} formatted listing.` : "Clipboard blocked by the browser.",
      ok ? "success" : "error"
    );
  };

  const submitRefine = async (instruction: string) => {
    const value = instruction.trim();
    if (!value || refining || refineDisabled) return;
    setRefineInput("");
    await onRefine(value);
  };

  return (
    <div id="result-workspace" className="animate-fade-up space-y-4">
      {styleChanges.length > 0 && (
        <div className="flex flex-col gap-2.5 border-2 border-ink bg-brand-soft px-4 py-3 shadow-hard-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="micro-label text-brand-dark">Form style updated</p>
            <p className="mt-0.5 text-xs font-bold leading-snug text-ink">
              {styleChanges.join(" · ")} — regenerate to rewrite the copy with these settings.
            </p>
          </div>
          <Button
            size="sm"
            variant="brand"
            onClick={onRegenerate}
            icon={<Sparkles className="h-3.5 w-3.5" aria-hidden />}
            className="flex-shrink-0"
          >
            Apply &amp; regenerate
          </Button>
        </div>
      )}

      <Card brandShadow className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-ink px-4 py-2.5 text-white">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={meta.mode === "live" ? "success" : meta.mode === "demo" ? "warn" : "danger"}>
              {meta.mode === "live" ? "Live agent run" : meta.mode === "demo" ? "Demo pipeline" : "Offline fallback"}
            </Badge>
            {meta.cached && <Badge tone="neutral">cache hit</Badge>}
            <Badge tone="neutral" className="border-white/25 bg-white/10 text-white">
              {formatRelative(meta.generatedAt)}
            </Badge>
            {meta.usage?.totalTokens ? (
              <Badge tone="neutral" className="border-white/25 bg-white/10 text-white">
                {meta.usage.totalTokens} tokens
              </Badge>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="xs"
              variant={isSaved ? "secondary" : "brand"}
              onClick={onSave}
              loading={saving}
              disabled={isSaved || saving}
              icon={isSaved ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Bookmark className="h-3.5 w-3.5" aria-hidden />}
            >
              {isSaved ? "Saved" : "Save to library"}
            </Button>
            {onRegenerate && (
              <Button
                size="xs"
                variant="secondary"
                onClick={onRegenerate}
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden />}
              >
                Regenerate
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_auto] lg:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="brand">{result.input.brand}</Badge>
              <Badge tone="ink">{getLayoutMeta(effectiveLayout).shortLabel}</Badge>
              <Badge tone="neutral">{result.input.tone} tone</Badge>
              <Badge tone="outline">{identity.category}</Badge>
              {identity.model && <Badge tone="neutral">Model {identity.model}</Badge>}
              {identity.brand && <Badge tone="neutral">{identity.brand}</Badge>}
            </div>
            <h2 className="mt-2 font-display text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl">
              {d.seoTitle}
            </h2>
            <p className="mt-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-brand-dark">{d.tagline}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
              <span className="flex items-center gap-1">
                <Globe className="h-3.5 w-3.5 text-brand" aria-hidden />
                {quality.languageRatio.bangla}% বাংলা / {quality.languageRatio.english}% EN
              </span>
              <span className="flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 text-brand" aria-hidden />
                {quality.wordCount} words · {quality.readingTimeMinutes} min read
              </span>
              <span className="flex items-center gap-1">
                <Search className="h-3.5 w-3.5 text-brand" aria-hidden />
                {d.focusKeywords.length} keywords · {d.tags.length} tags
              </span>
              <span className="flex items-center gap-1">
                <Wand2 className="h-3.5 w-3.5 text-brand" aria-hidden />
                {meta.models.write || "offline template"}
              </span>
            </div>

            {d.highlights.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {d.highlights.map((highlight, index) => (
                  <span
                    key={index}
                    className="border border-ink bg-paper px-2 py-0.5 text-[11px] font-bold text-ink"
                  >
                    ✓ {highlight}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 border-2 border-ink bg-white px-3.5 py-2.5">
            <ScoreRing score={quality.score} size={62} />
            <div className="min-w-0">
              <p className="micro-label text-muted-soft">Quality</p>
              <p className="font-display text-sm font-bold uppercase leading-none text-ink">
                {qualityLabel(quality.score)}
              </p>
              <p className="mt-1 text-[10.5px] font-bold uppercase tracking-wide text-muted">
                {quality.checks.filter((check) => check.status === "pass").length}/{quality.checks.length} checks
              </p>
            </div>
          </div>
        </div>

        {meta.notice && (
          <div className="mx-4 mb-4 flex items-start gap-2 border-2 border-warn/50 bg-warn-soft px-3 py-2.5 sm:mx-5">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-warn" aria-hidden />
            <p className="text-xs font-semibold leading-snug text-warn">{meta.notice}</p>
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-col gap-2 border-t-2 border-ink bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="brand" size="sm" onClick={copyRich} icon={<Sparkles className="h-3.5 w-3.5" aria-hidden />}>
              Copy formatted
            </Button>
            <CopyButton text={effectiveResult.deliverables.plainText} label="Plain text" copiedLabel="Copied plain" />
            <CopyButton text={effectiveResult.deliverables.formattedHtml} label="Copy HTML" copiedLabel="Copied HTML" />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const ok = await copyText(`${d.seoTitle}\n${d.metaDescription}\n${d.focusKeywords.join(", ")}`);
                toast(
                  ok ? "SEO title, description and keywords copied." : "Clipboard blocked by the browser.",
                  ok ? "success" : "error"
                );
              }}
              icon={<Target className="h-3.5 w-3.5" aria-hidden />}
            >
              SEO block
            </Button>
          </div>

          <details ref={exportDetailsRef} className="group relative self-start sm:self-auto">
            <summary className="inline-flex min-h-10 sm:min-h-9 cursor-pointer list-none items-center gap-1.5 border-2 border-ink bg-white px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.07em] text-ink shadow-hard-xs transition-colors hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
              <Download className="h-3.5 w-3.5" aria-hidden /> Export
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="absolute left-0 sm:left-auto sm:right-0 z-20 mt-1 w-48 border-2 border-ink bg-white shadow-hard-sm">
              {[
                { id: "html", label: "HTML page", icon: <Code className="h-3.5 w-3.5" aria-hidden /> },
                { id: "json", label: "JSON payload", icon: <FileJson className="h-3.5 w-3.5" aria-hidden /> },
                { id: "md", label: "Markdown", icon: <FileText className="h-3.5 w-3.5" aria-hidden /> },
                { id: "csv", label: "CSV row", icon: <FileCode2 className="h-3.5 w-3.5" aria-hidden /> },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => exportFile(option.id as "html" | "json" | "md" | "csv")}
                  className="flex min-h-10 w-full items-center gap-2 border-b border-ink/10 px-3 py-2 text-[11px] font-black uppercase tracking-wide text-ink last:border-0 hover:bg-brand-soft"
                >
                  {option.icon}
                  {option.label}
                </button>
              ))}
            </div>
          </details>
        </div>
      </Card>

      {/* Tabs */}
      <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Listing deliverables" idPrefix="result-tabs" />

      <Card className="relative overflow-hidden p-3.5 sm:p-5">
        {refining && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-paper/85 backdrop-blur-sm">
            <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden />
            <span className="text-xs font-black uppercase tracking-wide text-ink">Agent is revising the listing…</span>
          </div>
        )}
        <div role="tabpanel" id={`result-tabs-panel-${tab}`} aria-labelledby={`result-tabs-tab-${tab}`}>
          {tab === "description" && (
            <DescriptionPanel
              result={result}
              activeLayout={effectiveLayout}
              onLayoutChange={handleLayoutSwitch}
            />
          )}
          {tab === "seo" && <SeoPanel result={effectiveResult} />}
          {tab === "content" && <ContentPanel result={effectiveResult} />}
          {tab === "research" && <ResearchPanel result={effectiveResult} />}
          {tab === "quality" && <QualityPanel result={effectiveResult} />}
          {tab === "json" && <JsonPanel result={effectiveResult} />}
        </div>
      </Card>

      {/* Refine agent */}
      <Card className="border-brand/70 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="micro-label flex items-center gap-1.5 text-brand-dark">
              <Wand2 className="h-3.5 w-3.5" aria-hidden /> Refine with the agent
            </p>
            <p className="mt-1 text-xs font-semibold leading-snug text-muted">
              {refineDisabled
                ? "Agent revisions need a live Gemini key. Connect one in Settings to rewrite this listing from an instruction."
                : "Ask for a revision. Facts and brand stay locked; the agent rewrites the listing to match your instruction."}
            </p>
          </div>
          <Badge tone="neutral">{formatDateTime(meta.generatedAt)}</Badge>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {REFINE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={refining || refineDisabled}
              onClick={() => void submitRefine(preset.instruction)}
              className="inline-flex min-h-9 sm:min-h-8 items-center border border-ink/40 bg-white px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-ink transition-colors hover:border-ink hover:bg-brand-soft disabled:opacity-40"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void submitRefine(refineInput);
          }}
        >
          <TextInput
            value={refineInput}
            onChange={(event) => setRefineInput(event.target.value)}
            placeholder="e.g. Make the intro focus on battery life and add a delivery promise"
            aria-label="Instruction for the agent"
            disabled={refining || refineDisabled}
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={refining}
            disabled={!refineInput.trim() || refining || refineDisabled}
            icon={!refining ? <Sparkles className="h-3.5 w-3.5 text-brand-bright" aria-hidden /> : undefined}
          >
            Revise
          </Button>
        </form>
      </Card>
    </div>
  );
}
