"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Sparkles, Trash2 } from "lucide-react";
import type { LibraryItem } from "../types";
import { deleteLibraryItem, refineListing, saveLibraryItem, updateLibraryItem } from "../lib/api";
import { formatDate } from "../lib/format";
import { BrandSelector } from "./BrandSelector";
import { ResultWorkspace } from "./ResultWorkspace";
import { useStudio } from "./StudioProvider";
import { Badge, Button, Card, useToast } from "./ui";

export function LibraryDetailView({ initialItem }: { initialItem: LibraryItem }) {
  const router = useRouter();
  const { config, setResult, patchDraft, refreshAll } = useStudio();
  const toast = useToast();
  const [item, setItem] = useState<LibraryItem>(initialItem);
  const [refining, setRefining] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleBrandChange = async (brand: string) => {
    try {
      const updated = await updateLibraryItem(item.id, { brand });
      setItem(updated.item);
      await refreshAll();
      toast(`Brand updated to ${brand}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update brand.", "error");
    }
  };

  const handleRefine = async (instruction: string) => {
    setRefining(true);
    try {
      const revised = await refineListing(item.result, instruction);
      const saved = await saveLibraryItem(revised.result, item.thumbnailUrl);
      setItem(saved.item);
      await refreshAll();
      toast("Saved listing revised and updated in database.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Revision failed.", "error");
    } finally {
      setRefining(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteLibraryItem(item.id);
      await refreshAll();
      toast("Listing deleted from library.", "success");
      router.push("/library");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete listing.", "error");
    }
  };

  const openInStudio = () => {
    setResult(item.result);
    patchDraft({
      productContent: item.result.input.productContent,
      productUrl: item.result.input.productUrl || "",
      category: item.result.input.category || "Gadgets & Electronics",
      brand: item.brand,
      tone: item.result.input.tone,
      length: item.result.input.length,
      languageMix: item.result.input.languageMix,
      layoutStyle: item.result.input.layoutStyle || "editorial-pro",
      keywordsInclude: item.result.input.keywordsInclude || "",
      notes: item.result.input.notes || "",
      deepResearch: item.result.input.deepResearch,
    });
    router.push("/");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/library"
          className="inline-flex min-h-11 items-center gap-1.5 border-2 border-ink bg-white px-3 py-1.5 text-xs font-black uppercase tracking-wide text-ink shadow-hard-xs transition-colors hover:bg-paper sm:min-h-10"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to library
        </Link>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="brand"
            onClick={openInStudio}
            icon={<Sparkles className="h-3.5 w-3.5" aria-hidden />}
          >
            Open in Studio
          </Button>
          {confirmDelete ? (
            <>
              <Button size="sm" variant="danger" onClick={() => void handleDelete()}>
                Confirm delete
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmDelete(true)}
              icon={<Trash2 className="h-3.5 w-3.5" aria-hidden />}
            >
              Delete
            </Button>
          )}
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <BrandSelector value={item.brand} onChange={(brand) => void handleBrandChange(brand)} compact />
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">Saved {formatDate(item.createdAt)}</Badge>
            <a
              href={`https://www.google.com/search?q=${encodeURIComponent(item.result.identity.productName)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 border-2 border-ink/40 bg-paper px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-ink hover:border-ink hover:bg-brand-soft sm:min-h-9"
            >
              Verify on Google <ExternalLink className="h-3 w-3 text-brand" aria-hidden />
            </a>
          </div>
        </div>
      </Card>

      <ResultWorkspace
        result={item.result}
        isSaved={true}
        saving={false}
        onSave={() => undefined}
        onRegenerate={() => undefined}
        onRefine={handleRefine}
        refining={refining}
        refineDisabled={config?.demoMode ?? false}
      />
    </div>
  );
}
