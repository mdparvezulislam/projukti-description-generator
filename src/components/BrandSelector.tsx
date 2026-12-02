"use client";

import React, { useEffect, useState } from "react";
import { Check, Edit3, Plus, Store } from "lucide-react";
import { cx } from "../lib/format";
import { SectionLabel } from "./ui";

export const PRESET_BRANDS = ["Projukti", "NN Enterprise", "Unique Store BD"];

export function BrandSelector({
  value,
  onChange,
  compact,
}: {
  value: string;
  onChange: (brand: string) => void;
  compact?: boolean;
}) {
  const isPreset = PRESET_BRANDS.includes(value);
  const [customMode, setCustomMode] = useState(!isPreset);
  const [customValue, setCustomValue] = useState(isPreset ? "" : value);

  useEffect(() => {
    if (PRESET_BRANDS.includes(value)) {
      setCustomMode(false);
      setCustomValue("");
    } else {
      setCustomMode(true);
      setCustomValue(value);
    }
  }, [value]);

  const applyCustom = () => {
    const trimmed = customValue.trim();
    if (trimmed) onChange(trimmed.slice(0, 80));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel icon={<Store className="h-3.5 w-3.5" aria-hidden />}>Store branding</SectionLabel>
        {!compact && (
          <span className="max-w-[50%] truncate text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted">
            {value}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESET_BRANDS.map((brand) => {
          const active = value === brand && !customMode;
          return (
            <button
              key={brand}
              type="button"
              onClick={() => {
                setCustomMode(false);
                onChange(brand);
              }}
              aria-pressed={active}
              className={cx(
                "inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 border-2 border-ink px-2.5 py-1.5 text-[11px] font-black uppercase tracking-[0.05em] transition-all",
                active ? "bg-ink text-white shadow-hard-xs" : "bg-white text-ink hover:bg-paper"
              )}
            >
              {active && <Check className="h-3.5 w-3.5 text-brand-bright" aria-hidden />}
              <span>{brand}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setCustomMode(true);
            if (!customValue && !PRESET_BRANDS.includes(value)) setCustomValue(value);
          }}
          aria-pressed={customMode}
          className={cx(
            "inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 border-2 border-ink px-2.5 py-1.5 text-[11px] font-black uppercase tracking-[0.05em] transition-all",
            customMode ? "bg-ink text-white shadow-hard-xs" : "bg-white text-ink hover:bg-paper"
          )}
        >
          {customMode ? <Edit3 className="h-3.5 w-3.5 text-brand-bright" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
          <span>Custom</span>
        </button>
      </div>

      {customMode && (
        <div className="flex flex-col gap-1.5 min-[380px]:flex-row">
          <input
            type="text"
            value={customValue}
            onChange={(event) => setCustomValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyCustom();
              }
            }}
            placeholder="Store name (e.g. Royal Mall BD)"
            aria-label="Custom store brand name"
            className="min-h-10 min-w-0 flex-1 border-2 border-ink bg-white px-3 text-xs font-bold text-ink placeholder:text-muted-soft focus:bg-brand-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
          <button
            type="button"
            onClick={applyCustom}
            className="min-h-10 border-2 border-ink bg-brand px-3.5 text-[11px] font-black uppercase tracking-wide text-white transition-colors hover:bg-brand-dark"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}
