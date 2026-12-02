"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardPaste, ImageIcon, RefreshCw, Upload, X } from "lucide-react";
import { cx } from "../lib/format";
import { Badge, SectionLabel } from "./ui";

export interface StudioImage {
  mimeType: string;
  data: string;
  previewUrl: string;
  name?: string;
  sizeKb?: number;
}

const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const ACCEPTED = /^image\/(png|jpe?g|webp|gif)$/i;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That image could not be decoded."));
    image.src = source;
  });
}

async function compress(file: File): Promise<StudioImage> {
  const dataUrl = await readAsDataUrl(file);
  const image = await loadImage(dataUrl);
  const maxDim = 1200;
  let width = image.width;
  let height = image.height;
  if (Math.max(width, height) > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable in this browser.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const compressed = canvas.toDataURL("image/jpeg", 0.86);
  const match = compressed.match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
  if (!match) throw new Error("The image could not be processed.");
  return {
    mimeType: "image/jpeg",
    data: match[2],
    previewUrl: compressed,
    name: file.name,
    sizeKb: Math.round((match[2].length * 0.75) / 1024),
  };
}

export function ImageUploader({
  image,
  onChange,
  disabled,
}: {
  image: StudioImage | null;
  onChange: (image: StudioImage | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      setError(null);
      if (!ACCEPTED.test(file.type)) {
        setError("Use a PNG, JPG, WEBP or GIF image.");
        return;
      }
      if (file.size > MAX_SOURCE_BYTES) {
        setError("That image is larger than 12 MB. Please use a smaller photo.");
        return;
      }
      setBusy(true);
      try {
        const processed = await compress(file);
        onChange(processed);
      } catch (err) {
        setError(err instanceof Error ? err.message : "The image could not be processed.");
      } finally {
        setBusy(false);
      }
    },
    [onChange]
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (disabled) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const items = Array.from(event.clipboardData?.items || []);
      const imageItem = items.find((item) => item.type.startsWith("image/"));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (file) {
        event.preventDefault();
        void handleFile(file);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [disabled, handleFile]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel icon={<ImageIcon className="h-3.5 w-3.5" aria-hidden />}>Product photo</SectionLabel>
        <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-soft">optional · vision input</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="Upload a product photo for vision analysis"
        className="hidden"
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {error && (
        <p role="alert" className="border-2 border-danger/50 bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      {image ? (
        <div className="relative border-2 border-ink bg-white">
          <div className="flex min-h-[168px] items-center justify-center bg-paper-deep/40 p-2.5">
            <img
              src={image.previewUrl}
              alt="Product photo preview ready for Gemini vision analysis"
              className="max-h-52 w-auto border border-ink/20 object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink bg-ink px-3 py-2 text-white">
            <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.09em] text-brand-bright">
              <span className="h-2 w-2 flex-shrink-0 animate-pulse rounded-full bg-brand" aria-hidden />
              <span className="truncate">Vision ready{image.sizeKb ? ` · ${image.sizeKb} KB` : ""}</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex min-h-9 items-center gap-1 border border-white/50 px-2.5 py-1 text-[10.5px] font-black uppercase tracking-wide text-white transition-colors hover:bg-white hover:text-ink"
                aria-label="Replace product photo"
              >
                <RefreshCw className="h-3 w-3" aria-hidden /> Replace
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex min-h-9 items-center gap-1 border border-white/50 px-2.5 py-1 text-[10.5px] font-black uppercase tracking-wide text-white transition-colors hover:bg-danger"
                aria-label="Remove product photo"
              >
                <X className="h-3 w-3" aria-hidden /> Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFile(event.dataTransfer.files?.[0]);
          }}
          className={cx(
            "group flex w-full flex-col items-center justify-center gap-2 border-2 border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2",
            dragging ? "border-brand bg-brand-soft" : "border-ink bg-white hover:bg-brand-soft/50",
            (disabled || busy) && "opacity-60"
          )}
        >
          <span className="flex h-10 w-10 items-center justify-center border-2 border-ink bg-ink text-white transition-colors group-hover:bg-brand">
            <Upload className="h-4 w-4" aria-hidden />
          </span>
          <span className="text-xs font-black uppercase tracking-[0.09em] text-ink">
            {busy ? "Optimising image…" : dragging ? "Drop it here" : "Drop a product photo"}
          </span>
          <span className="flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted">
            <span>browse files</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1">
              <ClipboardPaste className="h-3 w-3" aria-hidden /> paste
            </span>
            <span aria-hidden>·</span>
            <span>PNG / JPG / WEBP</span>
          </span>
        </button>
      )}

      <div className="flex items-start gap-2 border-2 border-ink/15 bg-paper px-2.5 py-2">
        <Badge tone="brand" className="mt-0.5 flex-shrink-0">
          Tip
        </Badge>
        <p className="text-[11px] font-semibold leading-snug text-muted">
          Photo optional. Gemini reads packaging, ports and labels from the image, then combines that with live Google
          research before writing.
        </p>
      </div>
    </div>
  );
}
