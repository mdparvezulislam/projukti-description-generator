"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2 } from "lucide-react";
import type { LibraryItem } from "@/src/types";
import { getLibraryItem } from "@/src/lib/api";
import { LibraryDetailView } from "@/src/components/LibraryDetailView";
import { Card } from "@/src/components/ui";

export default function LibraryItemPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const [item, setItem] = useState<LibraryItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    getLibraryItem(id)
      .then((response) => {
        if (!cancelled) setItem(response.item);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "That saved listing could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <Card className="flex items-center justify-center gap-2 px-4 py-20 text-xs font-black uppercase tracking-wide text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden /> Loading listing...
      </Card>
    );
  }

  if (error || !item) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
          <span className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-danger text-white">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </span>
          <p className="text-xs font-bold text-ink">{error || "That listing is no longer in the library."}</p>
          <Link
            href="/library"
            className="inline-flex min-h-10 items-center gap-1.5 border-2 border-ink bg-white px-3 py-2 text-[11px] font-black uppercase tracking-wide text-ink shadow-hard-xs hover:bg-paper"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to library
          </Link>
        </div>
      </Card>
    );
  }

  return <LibraryDetailView initialItem={item} />;
}
