"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  ChevronDown,
  Globe,
  LayoutTemplate,
  Link2,
  RotateCcw,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import type { GenerationRequest } from "../types";
import { importProductUrl } from "../lib/api";
import { getLayoutMeta } from "../lib/layouts";
import { cx } from "../lib/format";
import { CATEGORIES, LANGUAGE_MIXES, LAYOUT_STYLES, LENGTHS, TONES } from "../lib/storage";
import { useStudio } from "./StudioProvider";
import { ImageUploader, type StudioImage } from "./ImageUploader";
import { Badge, Button, Field, Select, TextArea, TextInput, Toggle, useToast } from "./ui";

const EXAMPLES = [
  {
    label: "Water wave lamp",
    content:
      '16 in 1 USB Dynamic Water Pattern Light — Crystal Ocean Wave Projector Lamp. Material: Wood, Acrylic. Size: 5.12"D x 5.12"W x 5.31"H. Power Output: 3W, Voltage: <36V, Power Source: USB. 16 LED light modes with adjustable brightness, Remote control (5 meters range), Ocean wave 3D water ripple projection.\n1 x Dynamic Water Pattern Projector Light\n1 x USB Power Cable\n1 x Remote Control',
  },
  {
    label: "Smartwatch",
    content:
      "T800 Ultra Smartwatch with Bluetooth Call, 1.99 inch HD display, wireless charging, zinc alloy body, 500mAh battery, IP67 water resistance, multiple sports modes, black strap",
  },
  {
    label: "Earbuds",
    content:
      "Wireless Earbuds Pro, Bluetooth 5.3, ANC noise cancellation, 30 hours playtime with case, touch control, Type-C fast charging, IPX5, white",
  },
  {
    label: "Rice cooker",
    content:
      "Rice Cooker 2.8L with non-stick inner pot, 900W, automatic keep-warm, stainless steel body, 220V, steam tray included",
  },
];

export function ProductInputPanel({
  onGenerate,
  onCancel,
  isGenerating,
}: {
  onGenerate: () => void;
  onCancel: () => void;
  isGenerating: boolean;
}) {
  const {
    config,
    draft,
    patchDraft,
    resetDraft,
    image,
    setImage,
    savedDefaults,
    saveAsDefaults,
  } = useStudio();
  const toast = useToast();
  const [importing, setImporting] = useState(false);

  const canGenerate = Boolean(draft.productContent.trim() || draft.productUrl.trim() || image);

  const handleUrlImport = async () => {
    const url = draft.productUrl.trim();
    if (!url) {
      toast("Paste a product page link first.", "error");
      return;
    }
    setImporting(true);
    try {
      const response = await importProductUrl(url);
      const data = response.data;
      const combined = [data.title, data.price ? `Price on page: ${data.price}` : "", data.description]
        .filter(Boolean)
        .join("\n")
        .slice(0, 4000);
      patchDraft({
        productUrl: data.url,
        productContent: draft.productContent.trim() ? draft.productContent : combined || draft.productContent,
      });
      if (data.image) {
        setImage({
          mimeType: data.image.mimeType,
          data: data.image.data,
          previewUrl: data.image.previewUrl,
          name: data.siteName || undefined,
        });
      }
      toast(data.notice ? `Page imported. ${data.notice}` : "Product page imported — details and photo filled in.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not import that product page.", "error");
    } finally {
      setImporting(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isGenerating) return;
    onGenerate();
  };

  const saveDefaults = () => {
    saveAsDefaults();
    toast("Saved as your defaults. New sessions will start with this style.", "success");
  };

  return (
    <form onSubmit={submit} className="surface-card flex flex-col">
      <div className="flex items-start justify-between gap-2 border-b-2 border-ink bg-white px-3.5 py-2.5">
        <div>
          <p className="micro-label text-brand-dark">Step 1 · Add product</p>
          <h2 className="mt-0.5 font-display text-[15px] font-bold uppercase leading-none tracking-tight text-ink">
            What are we listing?
          </h2>
        </div>
        <Badge tone={config?.demoMode ? "warn" : "success"} className="flex-shrink-0">
          {config?.demoMode ? "demo" : "agent ready"}
        </Badge>
      </div>

      <div className="space-y-3.5 px-3.5 py-3.5">
        {config?.demoMode && (
          <div className="flex items-start gap-2 border-2 border-warn/40 bg-warn-soft px-2.5 py-2">
            <Settings2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-warn" aria-hidden />
            <p className="text-[10.5px] font-semibold leading-snug text-warn">
              No Gemini key yet — output uses the offline bilingual template.{" "}
              <Link href="/settings" className="font-black underline">
                Connect Gemini
              </Link>{" "}
              for live vision + Google research.
            </p>
          </div>
        )}

        <ImageUploader image={image} onChange={setImage} disabled={isGenerating} />

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="product-details" className="micro-label text-ink">
              Product name &amp; details
            </label>
            <span className="text-[10px] font-bold tabular-nums text-muted-soft">
              {draft.productContent.length}/8000
            </span>
          </div>
          <TextArea
            id="product-details"
            rows={5}
            value={draft.productContent}
            onChange={(event) => patchDraft({ productContent: event.target.value.slice(0, 8000) })}
            placeholder="Name, model and key specs. Example: T800 Ultra Smartwatch with Bluetooth call, 1.99 inch HD display, 500mAh battery, IP67…"
            className="min-h-[116px] resize-y"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-muted-soft">Try</span>
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => patchDraft({ productContent: example.content })}
                className="inline-flex min-h-8 items-center border border-ink/40 bg-white px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-ink transition-colors hover:border-ink hover:bg-brand-soft"
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-url" className="micro-label flex items-center gap-1.5 text-ink">
            <Link2 className="h-3.5 w-3.5" aria-hidden /> Or paste a product link
          </label>
          <div className="flex gap-1.5">
            <TextInput
              id="product-url"
              type="url"
              value={draft.productUrl}
              onChange={(event) => patchDraft({ productUrl: event.target.value })}
              placeholder="https://supplier.com/product"
              className="min-w-0 flex-1"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={handleUrlImport}
              loading={importing}
              icon={importing ? undefined : <Globe className="h-3.5 w-3.5" aria-hidden />}
              className="flex-shrink-0"
            >
              {importing ? "Reading" : "Import"}
            </Button>
          </div>
        </div>

        <fieldset className="space-y-2 border-t-2 border-ink/10 pt-3.5">
          <legend className="micro-label flex items-center gap-1.5 text-ink">
            <LayoutTemplate className="h-3.5 w-3.5 text-brand" aria-hidden /> Description design layout
          </legend>
          <div className="grid grid-cols-1 gap-1.5 min-[400px]:grid-cols-2">
            {LAYOUT_STYLES.map((layout, idx) => {
              const active = draft.layoutStyle === layout.value;
              const spanFull = idx === LAYOUT_STYLES.length - 1 && LAYOUT_STYLES.length % 2 === 1;
              const radioId = `layout-style-${layout.value}`;
              return (
                <div key={layout.value} className={cx(spanFull && "min-[400px]:col-span-2")}>
                  <input
                    id={radioId}
                    type="radio"
                    name="layoutStyle"
                    value={layout.value}
                    checked={active}
                    onChange={() => patchDraft({ layoutStyle: layout.value })}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={radioId}
                    className={cx(
                      "flex min-h-[52px] cursor-pointer flex-col justify-between gap-1 border-2 px-2.5 py-2 transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-1",
                      active
                        ? "border-ink bg-ink text-white shadow-[2px_2px_0_0_#c2410c]"
                        : "border-ink/40 bg-white text-ink hover:border-ink hover:bg-brand-soft/40"
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-1.5">
                      <span
                        className={cx(
                          "border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider leading-none",
                          active ? "border-brand-bright/60 bg-brand text-white" : "border-ink/25 bg-paper text-muted"
                        )}
                      >
                        {layout.badge}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 flex-shrink-0 text-brand-bright" aria-hidden />}
                    </span>
                    <span className="text-[11px] font-black uppercase leading-snug tracking-[0.04em]">
                      {layout.shortLabel}
                    </span>
                  </label>
                </div>
              );
            })}
          </div>
          <p className="border-l-2 border-brand bg-paper px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-ink-soft">
            <strong className="font-black text-ink">{getLayoutMeta(draft.layoutStyle).label}:</strong>{" "}
            {getLayoutMeta(draft.layoutStyle).sections.join(" → ")}
          </p>
        </fieldset>

        <div className="grid grid-cols-2 gap-2.5 border-t-2 border-ink/10 pt-3.5">
          <Field label="Tone" htmlFor="tone-select">
            <Select id="tone-select" value={draft.tone} onChange={(event) => patchDraft({ tone: event.target.value as typeof draft.tone })}>
              {TONES.map((tone) => (
                <option key={tone.value} value={tone.value}>
                  {tone.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Length" htmlFor="length-select">
            <Select id="length-select" value={draft.length} onChange={(event) => patchDraft({ length: event.target.value as typeof draft.length })}>
              {LENGTHS.map((length) => (
                <option key={length.value} value={length.value}>
                  {length.label} · {length.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language" htmlFor="language-select" className="col-span-2">
            <Select
              id="language-select"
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
        </div>

        <div className="space-y-1.5">
          <label htmlFor="brand-input" className="micro-label text-ink">
            Your store / brand name
          </label>
          <div className="flex gap-1.5">
            <TextInput
              id="brand-input"
              value={draft.brand}
              onChange={(event) => patchDraft({ brand: event.target.value.slice(0, 80) })}
              placeholder="Projukti"
              className="min-w-0 flex-1"
            />
            <button
              type="button"
              onClick={saveDefaults}
              title="Remember this brand, tone, length and language for next time"
              className="inline-flex min-h-11 flex-shrink-0 items-center gap-1.5 border-2 border-ink bg-white px-2.5 text-[10.5px] font-black uppercase tracking-wide text-ink shadow-hard-xs transition-colors hover:bg-brand-soft sm:min-h-10"
            >
              <BookmarkCheck className="h-3.5 w-3.5 text-brand" aria-hidden />
              {savedDefaults ? "Update default" : "Save default"}
            </button>
          </div>
          {savedDefaults && (
            <p className="text-[10.5px] font-semibold text-muted">
              Default style saved: {savedDefaults.brand} · {getLayoutMeta(savedDefaults.layoutStyle).shortLabel} ·{" "}
              {savedDefaults.tone} · {savedDefaults.length} · {savedDefaults.languageMix}
            </p>
          )}
        </div>

        <details className="group border-t-2 border-ink/10 pt-2">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-[10.5px] font-black uppercase tracking-[0.09em] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            <span>More options</span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-3 pt-2.5">
            <Field label="Category" optional htmlFor="category-select" hint="Leave on Auto — the agent detects it from your text or photo.">
              <Select id="category-select" value={draft.category} onChange={(event) => patchDraft({ category: event.target.value })}>
                <option value="">Auto-detect</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Keywords to include" optional htmlFor="keywords-input" hint="Comma separated. Woven in naturally, never stuffed.">
              <TextInput
                id="keywords-input"
                value={draft.keywordsInclude}
                onChange={(event) => patchDraft({ keywordsInclude: event.target.value })}
                placeholder="t800 ultra, smartwatch bd, bluetooth call watch"
              />
            </Field>
            <Field
              label="Seller notes / offers"
              optional
              htmlFor="notes-input"
              hint="Only promises written here are treated as verified facts (e.g. 7-day replacement)."
            >
              <TextArea
                id="notes-input"
                rows={2}
                value={draft.notes}
                onChange={(event) => patchDraft({ notes: event.target.value })}
                placeholder="7 days replacement guarantee. Free charging cable inside the box."
                className="resize-y"
              />
            </Field>
            <Toggle
              checked={draft.deepResearch}
              onChange={(deepResearch) => patchDraft({ deepResearch })}
              label="Deep-read source pages"
              description="Opens 2–3 top Google results and cross-checks specs before writing. Slower, more accurate."
            />
          </div>
        </details>
      </div>

      <div className="space-y-2 border-t-2 border-ink bg-white px-3.5 py-3">
        <Button
          type="submit"
          variant="brand"
          size="lg"
          fullWidth
          disabled={!canGenerate || isGenerating}
          icon={<Sparkles className="h-4 w-4" aria-hidden />}
          iconRight={<ArrowRight className="h-4 w-4" aria-hidden />}
        >
          {isGenerating ? "Writing your description…" : "Generate description"}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">
            Photo, text or link — any one is enough
          </span>
          {isGenerating ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-8 items-center gap-1 border border-ink/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-danger hover:bg-danger hover:text-white"
            >
              <X className="h-3 w-3" aria-hidden /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                resetDraft();
                toast("Form reset to your saved defaults.", "info");
              }}
              className="inline-flex min-h-8 items-center gap-1 px-1 text-[10px] font-black uppercase tracking-wide text-muted hover:text-brand-dark"
            >
              <RotateCcw className="h-3 w-3" aria-hidden /> Reset
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export function buildGenerationRequest(
  draft: ReturnType<typeof useStudio>["draft"],
  image: StudioImage | null,
  refresh = false
): GenerationRequest {
  return {
    productContent: draft.productContent.trim(),
    productUrl: draft.productUrl.trim() || undefined,
    image: image ? { mimeType: image.mimeType, data: image.data } : undefined,
    category: draft.category.trim() || undefined,
    brand: draft.brand.trim() || undefined,
    tone: draft.tone,
    length: draft.length,
    languageMix: draft.languageMix,
    layoutStyle: draft.layoutStyle,
    keywordsInclude: draft.keywordsInclude.trim() || undefined,
    notes: draft.notes.trim() || undefined,
    deepResearch: draft.deepResearch,
    refresh,
  };
}
