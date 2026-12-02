"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileCode2,
  FileText,
  Gauge,
  Globe,
  Info,
  Layers,
  LayoutTemplate,
  ListChecks,
  Package,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  XCircle,
} from "lucide-react";
import type { DescriptionLayout, GenerationResult } from "../types";
import { copyText } from "../lib/clipboard";
import {
  getLayoutMeta,
  LAYOUT_OPTIONS,
  renderDescriptionLayoutHtml,
  renderDescriptionLayoutPlainText,
} from "../lib/layouts";
import {
  buildSearchUrl,
  cx,
  formatMs,
  qualityLabel,
  safeDomain,
  statusToneClass,
  truncate,
} from "../lib/format";
import {
  Badge,
  Button,
  CopyButton,
  ScoreRing,
  SegmentedControl,
  useToast,
} from "./ui";

function InlineCopy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async () => {
        const ok = await copyText(text);
        if (ok) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } else {
          toast("Clipboard blocked by the browser.", "error");
        }
      }}
      className="inline-flex min-h-9 min-w-9 sm:min-h-8 sm:min-w-8 flex-shrink-0 items-center justify-center border border-ink/40 bg-white text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
    </button>
  );
}

/* ── Description ──────────────────────────────────────────────────────── */

export function DescriptionPanel({
  result,
  activeLayout,
  onLayoutChange,
}: {
  result: GenerationResult;
  activeLayout?: DescriptionLayout;
  onLayoutChange?: (layout: DescriptionLayout) => void;
}) {
  const [view, setView] = useState<"preview" | "html" | "plain">("preview");
  const generatedLayout: DescriptionLayout = result.input.layoutStyle || "editorial-pro";
  const [internalLayout, setInternalLayout] = useState<DescriptionLayout>(generatedLayout);
  const { deliverables, identity, input } = result;

  useEffect(() => {
    setInternalLayout(result.input.layoutStyle || "editorial-pro");
  }, [result.id, result.input.layoutStyle, deliverables.formattedHtml]);

  const currentLayout: DescriptionLayout = activeLayout || internalLayout;
  const setLayout = (next: DescriptionLayout) => {
    setInternalLayout(next);
    onLayoutChange?.(next);
  };

  const canRerender = Boolean(deliverables.keyFeatures && deliverables.keyFeatures.length);

  const activeHtml = useMemo(() => {
    if (currentLayout === generatedLayout && !canRerender) return deliverables.formattedHtml;
    if (currentLayout === generatedLayout && deliverables.formattedHtml) return deliverables.formattedHtml;
    return renderDescriptionLayoutHtml(
      deliverables,
      identity,
      { brand: input.brand, languageMix: input.languageMix, tone: input.tone },
      currentLayout
    );
  }, [canRerender, currentLayout, deliverables, generatedLayout, identity, input.brand, input.languageMix, input.tone]);

  const activePlain = useMemo(() => {
    if (currentLayout === generatedLayout && !canRerender) return deliverables.plainText;
    if (currentLayout === generatedLayout && deliverables.plainText) return deliverables.plainText;
    return renderDescriptionLayoutPlainText(
      deliverables,
      identity,
      { brand: input.brand, languageMix: input.languageMix, tone: input.tone },
      currentLayout
    );
  }, [canRerender, currentLayout, deliverables, generatedLayout, identity, input.brand, input.languageMix, input.tone]);

  const activeLayoutMeta = getLayoutMeta(currentLayout);

  return (
    <div className="space-y-3">
      <div className="border-2 border-ink bg-paper p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <LayoutTemplate className="h-3.5 w-3.5 text-brand" aria-hidden /> Description design layout
          </span>
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted">
            Active: {activeLayoutMeta.label}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Select description design layout"
          className="no-scrollbar mt-2 flex max-w-full gap-1.5 overflow-x-auto pb-0.5"
        >
          {LAYOUT_OPTIONS.map((option) => {
            const active = currentLayout === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLayout(option.value)}
                className={cx(
                  "inline-flex min-h-9 flex-none items-center gap-1.5 border-2 px-2.5 py-1 text-[10.5px] font-black uppercase tracking-wide transition-colors",
                  active
                    ? "border-ink bg-ink text-white shadow-[2px_2px_0_0_#c2410c]"
                    : "border-ink/35 bg-white text-ink hover:border-ink hover:bg-brand-soft"
                )}
              >
                {active && <Check className="h-3 w-3 text-brand-bright" aria-hidden />}
                <span>{option.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Description view"
          className="w-full sm:w-auto"
          value={view}
          onChange={setView}
          options={[
            { value: "preview", label: "Storefront" },
            { value: "html", label: "HTML source" },
            { value: "plain", label: "Plain text" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <CopyButton
            text={activePlain}
            html={activeHtml}
            label="Copy rich text"
            copiedLabel="Copied formatted"
            variant="brand"
          />
          <CopyButton text={activeHtml} label="HTML" copiedLabel="Copied" />
        </div>
      </div>

      {view === "preview" && (
        <div
          className="max-h-[680px] overflow-x-auto overflow-y-auto border-2 border-ink bg-white p-4 sm:p-7"
          tabIndex={0}
          role="region"
          aria-label="Description preview, scrollable"
        >
          <div
            className="desc-preview scroll-area"
            dangerouslySetInnerHTML={{ __html: activeHtml }}
          />
        </div>
      )}

      {view === "html" && (
        <div
          className="max-h-[680px] overflow-auto border-2 border-ink bg-ink p-4 text-white"
          tabIndex={0}
          role="region"
          aria-label="HTML source, scrollable"
        >
          <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-white/90">
            {activeHtml}
          </pre>
        </div>
      )}

      {view === "plain" && (
        <div
          className="max-h-[680px] overflow-auto border-2 border-ink bg-white p-4 sm:p-5"
          tabIndex={0}
          role="region"
          aria-label="Plain text listing, scrollable"
        >
          <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-ink-soft">
            {activePlain}
          </pre>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-muted">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-success" aria-hidden />
        All 5 layouts use sanitised inline CSS (allowlist tags only), so pasting into Shopify, WooCommerce, Daraz or
        WordPress preserves exact typography without scripts.
      </p>
    </div>
  );
}

/* ── SEO pack ─────────────────────────────────────────────────────────── */

function LengthMeter({ length, min, max }: { length: number; min: number; max: number }) {
  const status = length === 0 ? "fail" : length < min ? "warn" : length <= max ? "pass" : length <= max + 15 ? "warn" : "fail";
  const percent = Math.min(100, (length / max) * 100);
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={cx(
          "text-[10.5px] font-black tabular-nums",
          status === "pass" ? "text-success" : status === "warn" ? "text-warn" : "text-danger"
        )}
      >
        {length}/{max}
      </span>
      <span className="relative h-2 w-12 overflow-hidden border border-ink/30 bg-paper-deep">
        <span
          className={cx(
            "absolute inset-y-0 left-0",
            status === "pass" ? "bg-success" : status === "warn" ? "bg-warn" : "bg-danger"
          )}
          style={{ width: `${percent}%` }}
        />
      </span>
    </div>
  );
}

function SeoField({
  label,
  value,
  ideal,
  multiline,
}: {
  label: string;
  value: string;
  ideal?: { min: number; max: number };
  multiline?: boolean;
}) {
  return (
    <div className="border-2 border-ink bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-1.5">
        <span className="micro-label text-ink">{label}</span>
        <div className="flex items-center gap-2">
          {ideal && <LengthMeter length={value.length} min={ideal.min} max={ideal.max} />}
          <InlineCopy text={value} label={`Copy ${label}`} />
        </div>
      </div>
      <p className={cx("px-3 py-2.5 text-[13px] leading-relaxed text-ink", multiline ? "whitespace-pre-line" : "")}>
        {value || <span className="text-muted-soft">— empty —</span>}
      </p>
    </div>
  );
}

export function SeoPanel({ result }: { result: GenerationResult }) {
  const { deliverables } = result;
  const domainPrefix = `${result.input.brand.toLowerCase().replace(/\s+/g, "")}.myshopify.com/products/`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SeoField label="SEO title" value={deliverables.seoTitle} ideal={{ min: 25, max: 70 }} />
        <SeoField label="Meta title (≤60)" value={deliverables.metaTitle} ideal={{ min: 25, max: 60 }} />
        <SeoField label="Meta description" value={deliverables.metaDescription} ideal={{ min: 120, max: 160 }} multiline />
        <SeoField label="Image alt text" value={deliverables.imageAltText} ideal={{ min: 60, max: 125 }} />
      </div>

      <div className="border-2 border-ink bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-1.5">
          <span className="micro-label text-ink">URL preview</span>
          <InlineCopy text={`/${deliverables.slug}`} label="Copy slug" />
        </div>
        <p className="flex min-w-0 items-start gap-1.5 break-all px-3 py-2.5 font-mono text-xs text-muted">
          <Globe className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-brand" aria-hidden />
          <span className="min-w-0">
            {domainPrefix}
            <strong className="font-bold text-ink">{deliverables.slug}</strong>
          </span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="border-2 border-ink bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="micro-label flex items-center gap-1.5 text-ink">
              <Target className="h-3.5 w-3.5 text-brand" aria-hidden /> Focus keywords ({deliverables.focusKeywords.length})
            </span>
            <InlineCopy text={deliverables.focusKeywords.join(", ")} label="Copy keywords" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {deliverables.focusKeywords.map((keyword, index) => (
              <span
                key={`${keyword}-${index}`}
                className="border border-ink bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-dark"
              >
                {keyword}
              </span>
            ))}
            {!deliverables.focusKeywords.length && <span className="text-xs text-muted-soft">No keywords</span>}
          </div>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="micro-label flex items-center gap-1.5 text-ink">
              <Package className="h-3.5 w-3.5 text-brand" aria-hidden /> Commerce tags ({deliverables.tags.length})
            </span>
            <InlineCopy text={deliverables.tags.join(", ")} label="Copy tags" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {deliverables.tags.map((tag, index) => (
              <span key={`${tag}-${index}`} className="border border-ink/30 bg-white px-2 py-0.5 text-xs font-bold text-ink">
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div>
        <p className="micro-label mb-2 flex items-center gap-1.5 text-ink">
          <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden /> Social captions
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(
            [
              ["Facebook", deliverables.social.facebook],
              ["Instagram", deliverables.social.instagram],
              ["WhatsApp", deliverables.social.whatsapp],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col border-2 border-ink bg-white">
              <div className="flex items-center justify-between border-b border-ink/15 bg-paper px-3 py-1.5">
                <span className="micro-label text-ink">{label}</span>
                <InlineCopy text={value} label={`Copy ${label} caption`} />
              </div>
              <p
                className="max-h-56 flex-1 overflow-y-auto whitespace-pre-line px-3 py-2.5 text-xs leading-relaxed text-ink-soft"
                tabIndex={0}
                aria-label={`${label} caption, scrollable`}
              >
                {value || <span className="text-muted-soft">— empty —</span>}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Content blocks ───────────────────────────────────────────────────── */

function ContentBlock({
  title,
  icon,
  count,
  copyValue,
  children,
  className,
}: {
  title: string;
  icon: React.ReactNode;
  count?: number;
  copyValue?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("border-2 border-ink bg-white", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-2">
        <span className="micro-label flex items-center gap-1.5 text-ink">
          {icon} {title}
        </span>
        <div className="flex items-center gap-1.5">
          {typeof count === "number" && (
            <span className="border border-ink/35 px-1.5 text-[10px] font-black leading-4 text-ink tabular-nums">
              {count}
            </span>
          )}
          {copyValue ? <InlineCopy text={copyValue} label={`Copy ${title}`} /> : null}
        </div>
      </div>
      <div className="px-3 py-2.5">{children}</div>
    </div>
  );
}

export function ContentPanel({ result }: { result: GenerationResult }) {
  const d = result.deliverables;
  const keyFeatures = d.keyFeatures || [];
  const whyChoose = d.whyChoose || [];

  return (
    <div className="space-y-4">
      {d.overview && (
        <ContentBlock
          title="Product overview"
          icon={<FileText className="h-3.5 w-3.5 text-brand" aria-hidden />}
          copyValue={d.overview}
        >
          <p className="text-[13.5px] leading-relaxed text-ink">{d.overview}</p>
        </ContentBlock>
      )}

      {keyFeatures.length > 0 && (
        <ContentBlock
          title="Key features"
          icon={<Layers className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={keyFeatures.length}
          copyValue={keyFeatures.map((item) => `${item.title}: ${item.detail}`).join("\n\n")}
        >
          <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {keyFeatures.map((feature, index) => (
              <li key={index} className="border border-ink/20 bg-paper/45 p-2.5">
                <p className="flex items-baseline gap-1.5 text-xs font-black uppercase tracking-wide text-ink">
                  <span className="font-mono text-[11px] text-brand">{String(index + 1).padStart(2, "0")}</span>
                  <span>{feature.title}</span>
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{feature.detail}</p>
              </li>
            ))}
          </ul>
        </ContentBlock>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <ContentBlock
          title={`Specifications of ${result.identity.productName}`}
          icon={<Gauge className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={d.specs.length}
          copyValue={d.specs.map((spec) => `${spec.label}: ${spec.value}`).join("\n")}
        >
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Product specifications">
            <table className="w-full border-collapse text-left">
              <tbody>
                {d.specs.map((spec, index) => (
                  <tr key={index} className="border-b border-ink/10 last:border-0">
                    <th scope="row" className="w-[42%] py-1.5 pr-2 align-top text-[11px] font-black uppercase tracking-wide text-muted">
                      {spec.label}
                    </th>
                    <td className="py-1.5 text-[13px] font-semibold text-ink">{spec.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ContentBlock>

        <ContentBlock
          title="Benefits & usability"
          icon={<Quote className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={d.bullets.length}
          copyValue={d.bullets.map((b) => `• ${b}`).join("\n")}
        >
          <ul className="space-y-2">
            {d.bullets.map((bullet, index) => (
              <li key={index} className="flex gap-2 text-[13px] leading-relaxed text-ink">
                <span className="font-display text-xs font-bold text-brand">{String(index + 1).padStart(2, "0")}</span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </ContentBlock>

        {whyChoose.length > 0 && (
          <ContentBlock
            title="Why choose this product"
            icon={<Award className="h-3.5 w-3.5 text-brand" aria-hidden />}
            count={whyChoose.length}
            copyValue={whyChoose.map((item) => `• ${item}`).join("\n")}
          >
            <ul className="space-y-1.5 text-[13px] leading-relaxed text-ink">
              {whyChoose.map((item, index) => (
                <li key={index} className="flex gap-2">
                  <span className="font-bold text-success" aria-hidden>✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </ContentBlock>
        )}

        <ContentBlock
          title="Packaging content"
          icon={<Package className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={d.packageContents.length}
          copyValue={d.packageContents.join("\n")}
        >
          <ul className="space-y-1.5 text-[13px] text-ink">
            {d.packageContents.map((item, index) => (
              <li key={index} className="flex gap-2">
                <span className="text-brand" aria-hidden>▸</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </ContentBlock>

        <ContentBlock
          title="How to use"
          icon={<BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={d.howToUse.length}
          copyValue={d.howToUse.map((step, i) => `${i + 1}. ${step}`).join("\n")}
        >
          <ol className="space-y-1.5 text-[13px] text-ink">
            {d.howToUse.map((step, index) => (
              <li key={index} className="flex gap-2">
                <span className="font-display text-xs font-bold text-brand">{index + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </ContentBlock>

        <ContentBlock
          title="Highlight chips"
          icon={<Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />}
          count={d.highlights.length}
          copyValue={d.highlights.join(" • ")}
        >
          <div className="flex flex-wrap gap-1.5">
            {d.highlights.map((highlight, index) => (
              <span key={index} className="border border-ink bg-white px-2 py-0.5 text-xs font-bold text-ink">
                ✓ {highlight}
              </span>
            ))}
          </div>
        </ContentBlock>
      </div>

      <div className="border-2 border-ink bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-1.5">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <ListChecks className="h-3.5 w-3.5 text-brand" aria-hidden /> FAQ
          </span>
          <InlineCopy text={d.faq.map((item) => `${item.question}\n${item.answer}`).join("\n\n")} label="Copy FAQ" />
        </div>
        <div className="divide-y divide-ink/10">
          {d.faq.map((item, index) => (
            <details key={index} className="group px-3 py-2.5">
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                <span className="text-[13.5px] font-bold leading-snug text-ink">{item.question}</span>
                <ChevronDown className="h-4 w-4 flex-shrink-0 text-brand transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 border-l-2 border-brand pl-2.5 text-[13px] leading-relaxed text-ink-soft">{item.answer}</p>
            </details>
          ))}
          {!d.faq.length && <p className="px-3 py-3 text-xs text-muted-soft">No FAQ pairs generated.</p>}
        </div>
      </div>
    </div>
  );
}

/* ── Research ─────────────────────────────────────────────────────────── */

export function ResearchPanel({ result }: { result: GenerationResult }) {
  const research = result.research;
  const hasDemoSources = research.sources.some((source) => source.demo);
  const insights = research.marketInsights;
  const facts = research.verifiedFacts;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Engine", value: research.engine.split("(")[0].trim(), icon: <Globe className="h-3.5 w-3.5" aria-hidden /> },
          { label: "Queries", value: String(research.searchQueries.length), icon: <Search className="h-3.5 w-3.5" aria-hidden /> },
          { label: "Sources", value: String(research.sources.length), icon: <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> },
          { label: "Pages read", value: String(research.deepReadCount), icon: <FileText className="h-3.5 w-3.5" aria-hidden /> },
        ].map((item) => (
          <div key={item.label} className="border-2 border-ink bg-white px-3 py-2">
            <span className="micro-label flex items-center gap-1 text-muted-soft">
              {item.icon} {item.label}
            </span>
            <p className="mt-1 truncate font-display text-sm font-bold text-ink">{item.value}</p>
          </div>
        ))}
      </div>

      {(hasDemoSources || result.meta.mode === "demo") && (
        <div className="flex items-start gap-2 border-2 border-warn/50 bg-warn-soft px-3 py-2.5">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-warn" aria-hidden />
          <p className="text-xs font-semibold leading-snug text-warn">
            Demo research. Sources below are Google search pointers, not live citations. Connect a Gemini API key in
            Settings to replace this with real grounding and source deep-reads.
          </p>
        </div>
      )}

      {research.summary && (
        <div className="border-2 border-ink bg-ink px-3.5 py-3 text-white">
          <span className="micro-label flex items-center gap-1.5 text-brand-bright">
            <Quote className="h-3.5 w-3.5" aria-hidden /> Research brief
          </span>
          <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-white/90">{research.summary}</p>
        </div>
      )}

      {research.priceHintBDT && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-ink bg-brand-soft px-3 py-2.5">
          <span className="micro-label text-brand-dark">Market price anchor (BDT)</span>
          <span className="font-display text-base font-bold text-ink">{research.priceHintBDT}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden /> Market insights
          </span>
          <ul className="mt-2 space-y-1.5">
            {insights.length ? (
              insights.map((insight, index) => (
                <li key={index} className="flex gap-2 text-xs leading-relaxed text-ink-soft">
                  <span className="text-brand" aria-hidden>•</span>
                  <span>{insight}</span>
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-soft">No insights captured.</li>
            )}
          </ul>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden /> Verified facts
          </span>
          <ul className="mt-2 space-y-1.5">
            {facts.length ? (
              facts.map((fact, index) => (
                <li key={index} className="flex gap-2 text-xs leading-relaxed text-ink-soft">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-success" aria-hidden />
                  <span>{fact}</span>
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-soft">No independently verified facts.</li>
            )}
          </ul>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Search className="h-3.5 w-3.5 text-brand" aria-hidden /> Search keywords
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {research.keywords.map((keyword, index) => (
              <span
                key={`${keyword.keyword}-${index}`}
                title={keyword.note || keyword.intent}
                className="border border-ink/30 bg-paper px-2 py-0.5 text-xs font-bold text-ink"
              >
                {keyword.keyword}
                <span className="ml-1.5 text-[9.5px] uppercase text-muted-soft">{keyword.intent}</span>
              </span>
            ))}
            {!research.keywords.length && <span className="text-xs text-muted-soft">No keywords.</span>}
          </div>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <AlertTriangle className="h-3.5 w-3.5 text-warn" aria-hidden /> Claims to avoid
          </span>
          <ul className="mt-2 space-y-1.5">
            {research.claimsToAvoid.length ? (
              research.claimsToAvoid.map((claim, index) => (
                <li key={index} className="border-l-2 border-warn pl-2 text-xs font-semibold text-ink-soft">
                  {claim}
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-soft">None flagged.</li>
            )}
          </ul>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Target className="h-3.5 w-3.5 text-brand" aria-hidden /> Competitor title patterns
          </span>
          <ul className="mt-2 space-y-1.5">
            {research.competitorTitles.length ? (
              research.competitorTitles.map((title, index) => (
                <li key={index} className="break-words font-mono text-xs text-ink-soft">
                  {title}
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-soft">No competitor titles captured.</li>
            )}
          </ul>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <ListChecks className="h-3.5 w-3.5 text-brand" aria-hidden /> Buyer questions found
          </span>
          <ul className="mt-2 space-y-1.5">
            {research.buyerQuestions.length ? (
              research.buyerQuestions.map((question, index) => (
                <li key={index} className="flex gap-2 text-xs leading-snug text-ink-soft">
                  <span className="font-bold text-brand" aria-hidden>?</span>
                  <span>{question}</span>
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-soft">No buyer questions captured.</li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-2 border-ink bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-2">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Search className="h-3.5 w-3.5 text-brand" aria-hidden /> Queries used
          </span>
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-soft">
            {research.groundingUsed ? "grounded" : "model knowledge"}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 px-3 py-2.5">
          {research.searchQueries.map((query, index) => (
            <a
              key={index}
              href={buildSearchUrl(query)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 border border-ink/40 bg-white px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-brand-soft"
            >
              <span>{query}</span>
              <ExternalLink className="h-3 w-3 flex-shrink-0 text-brand" aria-hidden />
            </a>
          ))}
          {!research.searchQueries.length && <span className="text-xs text-muted-soft">No queries recorded.</span>}
        </div>
      </div>

      <div className="border-2 border-ink bg-white">
        <div className="flex items-center justify-between border-b border-ink/15 bg-paper px-3 py-2">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Globe className="h-3.5 w-3.5 text-brand" aria-hidden /> Sources ({research.sources.length})
          </span>
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-soft">
            {research.sources.length ? "open original" : "none yet"}
          </span>
        </div>
        {research.sources.length ? (
          <ul className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
            {research.sources.map((source, index) => (
              <li key={`${source.url}-${index}`}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-start gap-2.5 border-2 border-ink/20 bg-white p-2.5 transition-colors hover:border-ink hover:bg-brand-soft/50"
                >
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center border border-ink bg-ink font-display text-xs font-bold uppercase text-brand-bright">
                    {(source.domain || safeDomain(source.url)).slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-xs font-bold leading-snug text-ink">
                      {source.title || source.url}
                    </span>
                    <span className="mt-0.5 block truncate text-[10.5px] font-bold uppercase tracking-wide text-muted">
                      {source.domain || safeDomain(source.url)}
                    </span>
                  </span>
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-brand" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-3 text-xs leading-relaxed text-muted">
            No citations were returned. Live grounding sources appear here after the research stage.
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Quality ──────────────────────────────────────────────────────────── */

export function QualityPanel({ result }: { result: GenerationResult }) {
  const quality = result.quality;
  const deterministic = quality.checks.filter((check) => !check.id.startsWith("ai-"));
  const aiChecks = quality.checks.filter((check) => check.id.startsWith("ai-"));
  const ratio = quality.languageRatio;

  const stageLabels: Record<string, string> = {
    analyze: "Vision analysis",
    research: "Google research",
    write: "Copywriting",
    qc: "AI quality review",
    refine: "Agent revision",
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-3 border-2 border-ink bg-white px-3.5 py-3">
          <ScoreRing score={quality.score} size={68} />
          <div>
            <p className="micro-label text-muted-soft">Quality score</p>
            <p className="font-display text-lg font-bold leading-none text-ink">{qualityLabel(quality.score)}</p>
            <p className="mt-1 text-xs font-semibold text-muted">
              {quality.checks.filter((check) => check.status === "pass").length}/{quality.checks.length} checks passed
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Words", value: String(quality.wordCount) },
            { label: "Read time", value: `${quality.readingTimeMinutes} min` },
            { label: "Checks", value: String(quality.checks.length) },
          ].map((metric) => (
            <div key={metric.label} className="border-2 border-ink bg-white px-2.5 py-2.5">
              <p className="micro-label text-muted-soft">{metric.label}</p>
              <p className="mt-1 font-display text-sm font-bold tabular-nums text-ink">{metric.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border-2 border-ink bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="micro-label text-ink">Language mix (measured)</span>
          <span className="text-xs font-black tabular-nums text-muted">
            {ratio.bangla}% বাংলা / {ratio.english}% English
          </span>
        </div>
        <div className="mt-2 flex h-3 overflow-hidden border-2 border-ink">
          <div className="bg-brand" style={{ width: `${ratio.bangla}%` }} title={`Bangla ${ratio.bangla}%`} />
          <div className="flex-1 bg-ink" title={`English ${ratio.english}%`} />
        </div>
      </div>

      <CheckGroup title={`Deterministic checks (${deterministic.length})`} checks={deterministic} />

      {aiChecks.length > 0 && <CheckGroup title={`AI review (${aiChecks.length})`} checks={aiChecks} />}

      {quality.notes.length > 0 && (
        <div className="border-2 border-ink bg-warn-soft p-3">
          <span className="micro-label flex items-center gap-1.5 text-warn">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Fix these before publishing
          </span>
          <ul className="mt-2 space-y-1.5">
            {quality.notes.map((note, index) => (
              <li key={index} className="flex gap-2 text-xs font-semibold leading-relaxed text-ink">
                <span className="text-warn" aria-hidden>→</span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {quality.modelReview && (
        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Info className="h-3.5 w-3.5 text-brand" aria-hidden /> Reviewer summary
          </span>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{quality.modelReview}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <Timer className="h-3.5 w-3.5 text-brand" aria-hidden /> Model routing
          </span>
          <ul className="mt-2 space-y-1.5">
            {Object.entries(result.meta.models).map(([task, model]) => (
              <li key={task} className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wide text-muted">{stageLabels[task] || task}</span>
                <span className="truncate font-mono text-[11px] text-ink">{model}</span>
              </li>
            ))}
            {!Object.keys(result.meta.models).length && <li className="text-xs text-muted-soft">Offline template</li>}
          </ul>
        </div>

        <div className="border-2 border-ink bg-white p-3">
          <span className="micro-label flex items-center gap-1.5 text-ink">
            <FileCode2 className="h-3.5 w-3.5 text-brand" aria-hidden /> Run details
          </span>
          <ul className="mt-2 space-y-1.5 text-xs">
            <li className="flex justify-between gap-2">
              <span className="font-bold uppercase tracking-wide text-muted">Mode</span>
              <Badge tone={result.meta.mode === "live" ? "success" : result.meta.mode === "demo" ? "warn" : "danger"}>
                {result.meta.mode}
              </Badge>
            </li>
            <li className="flex justify-between gap-2">
              <span className="font-bold uppercase tracking-wide text-muted">Total time</span>
              <span className="font-mono text-xs tabular-nums text-ink">{formatMs(result.meta.totalMs)}</span>
            </li>
            {Object.entries(result.meta.timings)
              .filter(([key]) => key !== "total")
              .map(([key, ms]) => (
                <li key={key} className="flex justify-between gap-2">
                  <span className="font-bold uppercase tracking-wide text-muted">{stageLabels[key] || key}</span>
                  <span className="font-mono text-xs tabular-nums text-ink">{formatMs(ms)}</span>
                </li>
              ))}
            {result.meta.usage && (
              <li className="flex justify-between gap-2">
                <span className="font-bold uppercase tracking-wide text-muted">Tokens</span>
                <span className="font-mono text-xs tabular-nums text-ink">
                  {result.meta.usage.totalTokens ??
                    (result.meta.usage.inputTokens || 0) + (result.meta.usage.outputTokens || 0)}
                </span>
              </li>
            )}
            {result.meta.cached && (
              <li className="flex justify-between gap-2">
                <span className="font-bold uppercase tracking-wide text-muted">Cache</span>
                <Badge tone="brand">served from cache</Badge>
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

function CheckGroup({
  title,
  checks,
}: {
  title: string;
  checks: GenerationResult["quality"]["checks"];
}) {
  return (
    <div className="border-2 border-ink bg-white">
      <div className="border-b border-ink/15 bg-paper px-3 py-1.5">
        <span className="micro-label text-ink">{title}</span>
      </div>
      <ul className="divide-y divide-ink/10">
        {checks.map((check) => (
          <li key={check.id} className="flex items-start gap-2.5 px-3 py-2.5">
            <span
              className={cx(
                "mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center border",
                statusToneClass(check.status)
              )}
            >
              {check.status === "pass" ? (
                <Check className="h-3 w-3" aria-hidden />
              ) : check.status === "warn" ? (
                <AlertTriangle className="h-3 w-3" aria-hidden />
              ) : (
                <XCircle className="h-3 w-3" aria-hidden />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wide text-ink">{check.label}</p>
              <p className="mt-0.5 text-xs font-semibold leading-snug text-muted">{check.detail}</p>
            </div>
          </li>
        ))}
        {!checks.length && <li className="px-3 py-3 text-xs text-muted-soft">No checks in this group.</li>}
      </ul>
    </div>
  );
}

/* ── JSON ─────────────────────────────────────────────────────────────── */

export function JsonPanel({ result }: { result: GenerationResult }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const json = JSON.stringify(result, null, 2);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="micro-label flex items-center gap-1.5 text-ink">
          <FileCode2 className="h-3.5 w-3.5 text-brand" aria-hidden /> Full result payload
        </span>
        <Button
          size="xs"
          variant="secondary"
          icon={<Copy className="h-3.5 w-3.5" aria-hidden />}
          onClick={async () => {
            const ok = await copyText(json);
            if (ok) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            } else {
              toast("Clipboard blocked by the browser.", "error");
            }
          }}
        >
          {copied ? "Copied" : "Copy JSON"}
        </Button>
      </div>
      <pre
        className="max-h-[560px] overflow-auto border-2 border-ink bg-ink p-3.5 font-mono text-[11px] leading-relaxed text-white/90"
        tabIndex={0}
        aria-label="Full JSON payload, scrollable"
      >
        {json}
      </pre>
    </div>
  );
}
