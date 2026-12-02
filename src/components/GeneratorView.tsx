"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Check,
  Globe,
  ImageIcon,
  KeyRound,
  Languages,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import type { LibrarySummary } from "../types";
import { refineListing, saveLibraryItem, streamGeneration } from "../lib/api";
import { renderDescriptionLayoutHtml, renderDescriptionLayoutPlainText } from "../lib/layouts";
import { formatRelative, qualityLabel, truncate } from "../lib/format";
import { makeThumbnail } from "../lib/thumbnail";
import { useStudio } from "./StudioProvider";
import { Badge, Button, Card, ScoreRing, useToast } from "./ui";
import { buildGenerationRequest, ProductInputPanel } from "./ProductInputPanel";
import { GenerationProgress, type StageEvent } from "./GenerationProgress";
import { ResultWorkspace } from "./ResultWorkspace";

const SAMPLE_CONTENT =
  '16 in 1 USB Dynamic Water Pattern Light — Crystal Ocean Wave Projector Lamp. Material: Wood, Acrylic. Size: 5.12"D x 5.12"W x 5.31"H. Power Output: 3W, Voltage: <36V, Power Source: USB. 16 LED light modes with adjustable brightness, Remote control (5 meters range), Ocean wave 3D water ripple projection.\n1 x Dynamic Water Pattern Projector Light\n1 x USB Power Cable\n1 x Remote Control';

export function GeneratorView() {
  const { config, draft, patchDraft, image, setImage, result, setResult, library, savedIds, refreshAll } = useStudio();
  const toast = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [events, setEvents] = useState<StageEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [refining, setRefining] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const startRef = useRef(0);

  const canGenerate = Boolean(draft.productContent.trim() || draft.productUrl.trim() || image);
  const isSaved = Boolean(result && savedIds.has(result.id));

  useEffect(() => {
    if (!isGenerating) {
      setElapsed(0);
      return;
    }
    startRef.current = Date.now();
    const timer = window.setInterval(() => setElapsed(Date.now() - startRef.current), 200);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const startGeneration = useCallback(
    async (refresh: boolean) => {
      if (isGenerating) return;
      if (!canGenerate) {
        setError("Add a product photo, a product link, or a few product details first.");
        return;
      }
      setError(null);
      setEvents([]);
      setIsGenerating(true);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const response = await streamGeneration(
          buildGenerationRequest(draft, image, refresh),
          { onStage: (event) => setEvents((current) => [...current, event]) },
          controller.signal
        );
        setResult(response);
        toast(
          response.meta.mode === "demo"
            ? "Demo listing ready — connect a Gemini key for live research."
            : `Description ready — quality ${response.quality.score}/100.`,
          response.meta.mode === "demo" ? "info" : "success"
        );
      } catch (caught) {
        if ((caught as Error).name === "AbortError") {
          toast("Generation stopped.", "info");
        } else {
          const message = caught instanceof Error ? caught.message : "Generation failed.";
          setError(message);
          toast(message, "error");
        }
      } finally {
        setIsGenerating(false);
        abortRef.current = null;
      }
    },
    [canGenerate, draft, image, isGenerating, setResult, toast]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (!isGenerating) void startGeneration(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isGenerating, startGeneration]);

  const handleSave = async () => {
    if (!result || saving || isSaved) return;
    setSaving(true);
    try {
      const thumbnail = image ? await makeThumbnail(image.previewUrl) : undefined;
      const activeLayout = draft.layoutStyle;
      const toSave =
        activeLayout !== (result.input.layoutStyle || "editorial-pro") && result.deliverables.keyFeatures?.length
          ? {
              ...result,
              input: { ...result.input, layoutStyle: activeLayout },
              deliverables: {
                ...result.deliverables,
                formattedHtml: renderDescriptionLayoutHtml(
                  result.deliverables,
                  result.identity,
                  { brand: result.input.brand, languageMix: result.input.languageMix, tone: result.input.tone },
                  activeLayout
                ),
                plainText: renderDescriptionLayoutPlainText(
                  result.deliverables,
                  result.identity,
                  { brand: result.input.brand, languageMix: result.input.languageMix, tone: result.input.tone },
                  activeLayout
                ),
              },
            }
          : result;
      await saveLibraryItem(toSave, thumbnail);
      await refreshAll();
      toast("Saved to your library.", "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not save this description.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRefine = async (instruction: string) => {
    if (!result || refining) return;
    setRefining(true);
    try {
      const response = await refineListing(result, instruction);
      setResult(response.result);
      toast("Description revised.", "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "The revision failed.", "error");
    } finally {
      setRefining(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,392px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="min-w-0 lg:sticky lg:top-[64px]">
        <ProductInputPanel
          onGenerate={() => void startGeneration(false)}
          onCancel={() => abortRef.current?.abort()}
          isGenerating={isGenerating}
        />
      </div>

      <div className="min-w-0 space-y-4">
        {error && (
          <Card className="border-danger/60">
            <div className="flex items-start gap-2.5 p-3">
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center border-2 border-ink bg-danger text-white">
                <AlertTriangle className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-black uppercase tracking-wide text-danger">Generation failed</p>
                <p className="mt-0.5 text-xs font-semibold leading-relaxed text-ink">{error}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="xs" variant="secondary" onClick={() => void startGeneration(false)} icon={<RefreshCw className="h-3 w-3" aria-hidden />}>
                    Retry
                  </Button>
                  <Link
                    href="/settings"
                    className="inline-flex min-h-8 items-center gap-1 border-2 border-ink bg-white px-2.5 py-1 text-[10.5px] font-black uppercase tracking-wide text-ink hover:bg-paper"
                  >
                    <KeyRound className="h-3 w-3" aria-hidden /> API key
                  </Link>
                  <Button size="xs" variant="ghost" onClick={() => setError(null)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {isGenerating ? (
          <GenerationProgress
            events={events}
            elapsedMs={elapsed}
            demo={config?.demoMode ?? false}
            onCancel={() => abortRef.current?.abort()}
          />
        ) : result ? (
          <ResultWorkspace
            result={result}
            isSaved={isSaved}
            saving={saving}
            onSave={() => void handleSave()}
            onRegenerate={() => void startGeneration(true)}
            onRefine={handleRefine}
            refining={refining}
            refineDisabled={config?.demoMode ?? false}
            activeLayout={draft.layoutStyle}
            onLayoutChange={(layoutStyle) => patchDraft({ layoutStyle })}
            pendingStyle={{
              brand: draft.brand,
              tone: draft.tone,
              length: draft.length,
              languageMix: draft.languageMix,
            }}
          />
        ) : (
          <IdleStudio
            demo={config?.demoMode ?? true}
            library={library}
            onExample={() => patchDraft({ productContent: SAMPLE_CONTENT })}
            onGenerate={() => void startGeneration(false)}
            canGenerate={canGenerate}
          />
        )}
      </div>
    </div>
  );
}

function IdleStudio({
  demo,
  library,
  onExample,
  onGenerate,
  canGenerate,
}: {
  demo: boolean;
  library: LibrarySummary[];
  onExample: () => void;
  onGenerate: () => void;
  canGenerate: boolean;
}) {
  const steps = [
    {
      icon: <ImageIcon className="h-4 w-4" aria-hidden />,
      title: "Photo, text or link",
      body: "Gemini vision reads the photo. Import a product page or paste specs — any one works.",
    },
    {
      icon: <Globe className="h-4 w-4" aria-hidden />,
      title: "Google research",
      body: "Searches Google and other sites, then verifies specs on real pages before writing.",
    },
    {
      icon: <Languages className="h-4 w-4" aria-hidden />,
      title: "Original copy",
      body: "Bangla + English listing written from verified facts — never copied from competitors.",
    },
    {
      icon: <Sparkles className="h-4 w-4" aria-hidden />,
      title: "Ready to paste",
      body: "Description, SEO title, meta, tags, FAQs, alt text and social captions in one click.",
    },
  ];

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="ink">Projukti agent</Badge>
            <Badge tone={demo ? "warn" : "success"}>{demo ? "demo mode" : "Gemini live"}</Badge>
            <Badge tone="neutral">Google grounded</Badge>
          </div>
          <h1 className="mt-3 font-display text-[clamp(1.55rem,3vw,2.3rem)] font-bold leading-[1.02] tracking-tight text-ink">
            Product in.
            <br />
            <span className="mt-1 inline-block bg-ink px-2 pb-0.5 text-paper">Original description</span> out.
          </h1>
          <p className="mt-3 max-w-xl text-[13px] font-semibold leading-relaxed text-muted">
            Add a product photo, product details or a store link. The agent identifies the product, researches it
            across Google, verifies the specs, then writes a complete listing you can paste into Shopify, WooCommerce
            or Facebook — in one click.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="brand"
              size="md"
              onClick={canGenerate ? onGenerate : onExample}
              icon={<Sparkles className="h-4 w-4" aria-hidden />}
              iconRight={<ArrowRight className="h-4 w-4" aria-hidden />}
            >
              {canGenerate ? "Generate description" : "Load a sample product"}
            </Button>
            <Link
              href="/library"
              className="inline-flex min-h-10 items-center justify-center gap-2 border-2 border-ink bg-white px-3.5 py-2 text-[11px] font-black uppercase tracking-[0.06em] text-ink shadow-hard-xs transition-all hover:bg-paper hover:shadow-hard-sm"
            >
              <BookMarked className="h-4 w-4" aria-hidden />
              Library {library.length ? `(${library.length})` : ""}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-px border-t-2 border-ink bg-ink sm:grid-cols-2">
          {steps.map((step) => (
            <div key={step.title} className="bg-white p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-ink">
                <span className="text-brand">{step.icon}</span>
                {step.title}
              </p>
              <p className="mt-1 text-[11.5px] font-semibold leading-snug text-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.1em] text-brand-dark">
            <Search className="h-3.5 w-3.5" aria-hidden /> What you get
          </p>
          <span className="text-[10px] font-bold uppercase tracking-wide text-muted">typical run 10–20s</span>
        </div>
        <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {[
            "5 description layouts (BD Marketplace Pro, Classic, Tech Matrix, Landing, Boutique)",
            "100% Google-verified specifications, dimensions, materials & box contents",
            "Deep Key Features, Benefits & Usability, Why Choose & Packaging Content",
            "SEO title, meta description, URL slug, focus keywords & commerce tags",
            "Buyer FAQs, image alt text, Facebook / Instagram / WhatsApp captions",
            "Live layout switcher + deterministic & AI fact-safety quality report",
          ].map((item) => (
            <li key={item} className="flex items-start gap-1.5 text-[11.5px] font-semibold leading-snug text-ink">
              <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-success" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </Card>

      {library.length > 0 && (
        <Card className="p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.1em] text-brand-dark">
              <Star className="h-3.5 w-3.5" aria-hidden /> Recent descriptions
            </p>
            <Link href="/library" className="inline-flex items-center gap-1 text-[10.5px] font-black uppercase tracking-wide text-brand-dark hover:underline">
              Open library <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {library.slice(0, 3).map((item) => (
              <Link
                key={item.id}
                href={`/library/${encodeURIComponent(item.id)}`}
                className="flex min-h-14 items-center gap-2 border-2 border-ink/20 bg-white p-2 transition-colors hover:border-ink hover:bg-brand-soft/40"
              >
                {item.thumbnailUrl ? (
                  <img src={item.thumbnailUrl} alt="" className="h-10 w-10 flex-shrink-0 border border-ink/20 object-cover" />
                ) : (
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center border border-ink/20 bg-ink font-display text-[10px] font-bold uppercase text-brand-bright">
                    {item.brand.slice(0, 2)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] font-black uppercase tracking-wide text-ink">
                    {truncate(item.title, 44)}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] font-bold uppercase tracking-wide text-muted">
                    {qualityLabel(item.qualityScore)} · {formatRelative(item.createdAt)}
                  </span>
                </span>
                <ScoreRing score={item.qualityScore} size={34} />
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
