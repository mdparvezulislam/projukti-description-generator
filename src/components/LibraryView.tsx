"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookMarked,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Globe,
  ListChecks,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { LibraryItem } from "../types";
import {
  clearLibrary as apiClearLibrary,
  deleteLibraryItem,
  getLibraryItem,
  importLibrary,
  updateLibraryItem,
} from "../lib/api";
import { copyToClipboard, copyText } from "../lib/clipboard";
import { resultToJson } from "../lib/export";
import {
  cx,
  formatBytes,
  formatDate,
  formatRelative,
  qualityLabel,
  statusToneClass,
  truncate,
} from "../lib/format";
import { useStudio } from "./StudioProvider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Modal,
  PanelHeader,
  ScoreRing,
  Select,
  Tabs,
  TextInput,
  useToast,
} from "./ui";
import { DescriptionPanel, QualityPanel, ResearchPanel, SeoPanel } from "./panels";
import { BrandSelector } from "./BrandSelector";

type SortKey = "newest" | "oldest" | "quality" | "title";

export function LibraryView() {
  const { library: items, libraryLoading: loading, stats, config, refreshAll } = useStudio();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [detail, setDetail] = useState<LibraryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState("preview");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const brands = useMemo(() => Array.from(new Set(items.map((item) => item.brand))).sort(), [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesQuery =
        !needle ||
        item.title.toLowerCase().includes(needle) ||
        item.brand.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle);
      const matchesBrand = brandFilter === "all" || item.brand === brandFilter;
      return matchesQuery && matchesBrand;
    });
    return [...list].sort((a, b) => {
      if (sort === "quality") return b.qualityScore - a.qualityScore;
      if (sort === "title") return a.title.localeCompare(b.title);
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sort === "oldest" ? -diff : diff;
    });
  }, [brandFilter, items, query, sort]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const response = await getLibraryItem(id);
      setDetail(response.item);
      setDetailTab("preview");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not open that listing.", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCopy = async (id: string) => {
    try {
      const response = await getLibraryItem(id);
      const ok = await copyToClipboard(
        response.item.result.deliverables.formattedHtml,
        response.item.result.deliverables.plainText
      );
      toast(ok ? "Formatted listing copied." : "Clipboard blocked by the browser.", ok ? "success" : "error");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not copy that listing.", "error");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteLibraryItem(id);
      setConfirmDelete(null);
      if (detail?.id === id) setDetail(null);
      await refreshAll();
      toast("Listing deleted.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete that listing.", "error");
    }
  };

  const handleBrand = async (id: string, brand: string) => {
    try {
      const response = await updateLibraryItem(id, { brand });
      if (detail?.id === id) setDetail(response.item);
      await refreshAll();
      toast(`Brand switched to ${brand}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update the brand.", "error");
    }
  };

  const handleImport = async (file: File | undefined | null) => {
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: unknown[] } | unknown[];
      const list = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(list)) throw new Error("That file does not look like a library export.");
      const response = await importLibrary(list);
      await refreshAll();
      toast(
        `Imported ${response.added} listing${response.added === 1 ? "" : "s"}${response.skipped ? `, skipped ${response.skipped}` : ""}.`,
        "success"
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "Import failed.", "error");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleClearAll = async () => {
    try {
      const response = await apiClearLibrary();
      setConfirmClear(false);
      await refreshAll();
      toast(`Removed ${response.removed} saved listing${response.removed === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not clear the library.", "error");
    }
  };

  const dbLabel =
    config?.database?.driver === "hyperdrive"
      ? "Stored in MySQL via Cloudflare Hyperdrive"
      : config?.database?.driver === "mysql"
        ? "Stored in MySQL"
        : config?.database?.driver === "kv"
          ? "Stored durably in Cloudflare KV"
          : "Stored in this session only";

  return (
    <div className="space-y-4">
      <PanelHeader
        eyebrow="Saved"
        title="Your library"
        description="Every saved listing keeps its HTML, SEO pack, research citations and quality report together."
        icon={<BookMarked className="h-5 w-5 text-brand" aria-hidden />}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="ink">{items.length} saved</Badge>
            {stats && <Badge tone="neutral">{formatBytes(stats.bytes)}</Badge>}
            <Button
              size="xs"
              variant="secondary"
              icon={<Download className="h-3.5 w-3.5" aria-hidden />}
              onClick={() => window.open("/api/library/export", "_blank", "noopener")}
              disabled={!items.length}
            >
              Export all
            </Button>
            <Button
              size="xs"
              variant="secondary"
              icon={
                importing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden />
                )
              }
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
          </div>
        }
      />

      {/* Responsive Filter Bar — zero horizontal overflow on 320px */}
      <Card className="p-3.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <TextInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, brand or category…"
              aria-label="Search saved listings"
              className="pl-9 pr-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center text-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center">
            <div className="flex items-center gap-2">
              <label htmlFor="brand-filter" className="micro-label flex-shrink-0 text-muted">
                Brand
              </label>
              <Select
                id="brand-filter"
                value={brandFilter}
                onChange={(event) => setBrandFilter(event.target.value)}
                className="min-w-0 flex-1 lg:w-44"
              >
                <option value="all">All brands</option>
                {brands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-filter" className="micro-label flex-shrink-0 text-muted">
                Sort
              </label>
              <Select
                id="sort-filter"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                className="min-w-0 flex-1 lg:w-36"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="quality">Best score</option>
                <option value="title">Title</option>
              </Select>
            </div>

            {items.length > 0 &&
              (confirmClear ? (
                <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2 lg:col-span-1">
                  <Button size="xs" variant="danger" onClick={() => void handleClearAll()}>
                    Confirm clear
                  </Button>
                  <Button size="xs" variant="secondary" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setConfirmClear(true)}
                  icon={<Trash2 className="h-3.5 w-3.5" aria-hidden />}
                  className="sm:col-span-2 lg:col-span-1"
                >
                  Clear all
                </Button>
              ))}
          </div>
        </div>
      </Card>

      {loading && !items.length ? (
        <Card className="flex items-center justify-center gap-2 px-4 py-16 text-xs font-black uppercase tracking-wide text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden /> Loading library…
        </Card>
      ) : !items.length ? (
        <Card>
          <EmptyState
            icon={<BookMarked className="h-6 w-6" aria-hidden />}
            title="Library is empty"
            description="Generate a description in the Studio and press “Save to library”. HTML, SEO pack, research and the quality report stay together, ready to reopen or export."
            action={
              <Link
                href="/"
                className="inline-flex min-h-10 items-center justify-center border-2 border-ink bg-brand px-4 py-2 text-xs font-black uppercase tracking-wide text-white shadow-hard-xs hover:bg-brand-dark"
              >
                Open Studio
              </Link>
            }
          />
        </Card>
      ) : !filtered.length ? (
        <Card>
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden />}
            title="No matches"
            description="Try a different product keyword or clear the brand filter."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setBrandFilter("all");
                }}
              >
                Reset filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="animate-fade-in flex flex-col overflow-hidden" as="article">
              <button
                type="button"
                onClick={() => void openDetail(item.id)}
                className="flex flex-1 flex-col text-left transition-colors hover:bg-brand-soft/25"
              >
                <div className="flex items-start gap-3 p-3.5">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt=""
                      className="h-16 w-16 flex-shrink-0 border-2 border-ink object-cover"
                    />
                  ) : (
                    <span className="flex h-16 w-16 flex-shrink-0 items-center justify-center border-2 border-ink bg-ink font-display text-lg font-bold uppercase text-brand-bright">
                      {item.brand.slice(0, 2)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone="brand">{item.brand}</Badge>
                      <Badge tone={item.mode === "live" ? "success" : item.mode === "demo" ? "warn" : "danger"}>
                        {item.mode}
                      </Badge>
                    </div>
                    <h2 className="mt-1.5 line-clamp-2 text-[13px] font-black uppercase leading-snug tracking-tight text-ink">
                      {item.title}
                    </h2>
                    <p className="mt-1 truncate text-[10.5px] font-bold uppercase tracking-wide text-muted">
                      {item.category} · {formatRelative(item.createdAt)}
                    </p>
                  </div>
                  <ScoreRing score={item.qualityScore} size={42} />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 px-3.5 pb-3 text-[10.5px] font-bold uppercase tracking-wide text-muted">
                  <span className="border border-ink/25 bg-white px-1.5 py-0.5">{item.languageRatio.bangla}% বাংলা</span>
                  <span className="border border-ink/25 bg-white px-1.5 py-0.5">{item.languageRatio.english}% EN</span>
                  {item.hasSources && (
                    <span className="flex items-center gap-1 border border-ink/25 bg-white px-1.5 py-0.5">
                      <Globe className="h-3 w-3 text-brand" aria-hidden /> {item.sourceCount} sources
                    </span>
                  )}
                  <span className="ml-auto font-black text-ink">{qualityLabel(item.qualityScore)}</span>
                </div>
              </button>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t-2 border-ink bg-paper px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => void handleCopy(item.id)}
                    icon={<Copy className="h-3.5 w-3.5" aria-hidden />}
                  >
                    Copy
                  </Button>
                  <Link
                    href={`/library/${encodeURIComponent(item.id)}`}
                    className="inline-flex min-h-9 sm:min-h-8 items-center gap-1 border-2 border-ink bg-white px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-ink shadow-hard-xs transition-colors hover:bg-brand-soft"
                  >
                    Page <ArrowUpRight className="h-3 w-3 text-brand" aria-hidden />
                  </Link>
                </div>
                <div className="flex items-center gap-1.5">
                  {confirmDelete === item.id ? (
                    <>
                      <Button size="xs" variant="danger" onClick={() => void handleDelete(item.id)}>
                        Delete
                      </Button>
                      <Button size="xs" variant="secondary" onClick={() => setConfirmDelete(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <IconButton
                      label={`Delete ${item.title}`}
                      tone="danger"
                      onClick={() => setConfirmDelete(item.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </IconButton>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {detailLoading && (
        <div className="flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-wide text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden /> Opening listing…
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.title || "Saved listing"}
        subtitle={detail ? `${detail.brand} · saved ${formatDate(detail.createdAt)}` : undefined}
        wide
        footer={
          detail && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="brand"
                  icon={<Copy className="h-3.5 w-3.5" aria-hidden />}
                  onClick={() =>
                    void copyToClipboard(
                      detail.result.deliverables.formattedHtml,
                      detail.result.deliverables.plainText
                    ).then((ok) =>
                      toast(ok ? "Formatted listing copied." : "Clipboard blocked.", ok ? "success" : "error")
                    )
                  }
                >
                  Copy formatted
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FileJson className="h-3.5 w-3.5" aria-hidden />}
                  onClick={() => {
                    const blob = new Blob([resultToJson(detail.result)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const anchor = document.createElement("a");
                    anchor.href = url;
                    anchor.download = `${detail.result.deliverables.slug || "listing"}.json`;
                    anchor.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Export JSON
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ListChecks className="h-3.5 w-3.5" aria-hidden />}
                  onClick={() =>
                    void copyText(detail.result.deliverables.seoTitle).then((ok) =>
                      toast(ok ? "SEO title copied." : "Clipboard blocked.", ok ? "success" : "error")
                    )
                  }
                >
                  SEO title
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <Link
                  href={`/library/${encodeURIComponent(detail.id)}`}
                  className="inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 border-2 border-ink bg-white px-3 py-1.5 text-[11px] font-black uppercase tracking-wide text-ink hover:bg-paper"
                >
                  Full page <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Button size="sm" variant="ghost" onClick={() => setDetail(null)}>
                  Close
                </Button>
              </div>
            </div>
          )
        }
      >
        {detail && (
          <div className="space-y-3.5">
            <div className="border-2 border-ink bg-white p-3.5">
              <BrandSelector value={detail.brand} onChange={(brand) => void handleBrand(detail.id, brand)} compact />
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Badge tone={detail.mode === "live" ? "success" : "warn"}>{detail.mode}</Badge>
                <Badge tone="neutral">{detail.result.identity.category}</Badge>
                <Badge tone="neutral">{detail.result.quality.wordCount} words</Badge>
                <Badge tone="neutral">{detail.result.quality.languageRatio.bangla}% বাংলা</Badge>
                <Badge tone="neutral">score {detail.result.quality.score}/100</Badge>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(detail.result.identity.productName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1 border border-ink/40 bg-paper px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wide text-ink hover:bg-brand-soft sm:ml-auto"
                >
                  Verify on Google <ExternalLink className="h-3 w-3 text-brand" aria-hidden />
                </a>
              </div>
            </div>

            <Tabs
              ariaLabel="Saved listing sections"
              idPrefix="library-tabs"
              value={detailTab}
              onChange={setDetailTab}
              tabs={[
                { id: "preview", label: "Preview" },
                { id: "seo", label: "SEO pack" },
                { id: "research", label: "Research", count: detail.result.research.sources.length },
                { id: "quality", label: "Quality", count: detail.result.quality.checks.length },
              ]}
            />
            <div
              role="tabpanel"
              id={`library-tabs-panel-${detailTab}`}
              aria-labelledby={`library-tabs-tab-${detailTab}`}
            >
              {detailTab === "preview" && <DescriptionPanel result={detail.result} />}
              {detailTab === "seo" && <SeoPanel result={detail.result} />}
              {detailTab === "research" && <ResearchPanel result={detail.result} />}
              {detailTab === "quality" && <QualityPanel result={detail.result} />}
            </div>

            <div
              className={cx(
                "flex flex-wrap items-center justify-between gap-2 border-2 border-ink/20 bg-paper px-3 py-2",
                statusToneClass("pass")
              )}
            >
              <span className="text-[10.5px] font-black uppercase tracking-wide">{dbLabel}</span>
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted">
                {truncate(detail.result.meta.notice || "verified deliverable", 80)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
