"use client";

import React from "react";
import {
  AlertTriangle,
  Check,
  Circle,
  Clock,
  Globe,
  Loader2,
  Square,
  Terminal,
  Wand2,
  X,
} from "lucide-react";
import type { StageId, StreamEvent } from "../types";
import { cx, formatMs } from "../lib/format";
import { Badge, Button, Card, Collapsible, ProgressBar } from "./ui";

export type StageStatus = "pending" | "active" | "done" | "warn" | "error";

export interface StageView {
  id: StageId;
  label: string;
  hint: string;
  status: StageStatus;
  message: string;
  detail?: string;
  ms: number | null;
}

export type StageEvent = Extract<StreamEvent, { type: "stage" }>;

export const PIPELINE_STAGES: Array<{ id: StageId; label: string; hint: string }> = [
  { id: "intake", label: "Reading inputs", hint: "Photo, link and details" },
  { id: "analyze", label: "Vision analysis", hint: "Identify product + specs" },
  { id: "research", label: "Live Google research", hint: "Keywords, prices, competitors" },
  { id: "deepread", label: "Source deep read", hint: "Cross-check specs from pages" },
  { id: "write", label: "Copywriting", hint: "Bangla narrative + English specs" },
  { id: "review", label: "Quality review", hint: "Fact check + compliance" },
  { id: "validate", label: "SEO validation", hint: "Ratio, title, meta, FAQ" },
  { id: "done", label: "Done", hint: "Deliverables assembled" },
];

export function deriveStageViews(events: StageEvent[]): StageView[] {
  const views = new Map<StageId, StageView>();
  for (const stage of PIPELINE_STAGES) {
    views.set(stage.id, { ...stage, status: "pending", message: "", ms: null });
  }
  const starts = new Map<StageId, number>();

  for (const event of events) {
    const view = views.get(event.stage);
    if (!view) continue;
    if (event.status === "start") {
      starts.set(event.stage, event.at);
      view.status = "active";
    } else if (event.status === "progress") {
      if (view.status === "pending") view.status = "active";
    } else if (event.status === "done") {
      view.status = "done";
      const started = starts.get(event.stage);
      view.ms = started ? event.at - started : view.ms;
    } else if (event.status === "warn") {
      view.status = view.status === "done" ? "done" : "warn";
    } else if (event.status === "error") {
      view.status = "error";
    }
    view.message = event.message || view.message;
    view.detail = event.detail || view.detail;
  }
  return PIPELINE_STAGES.map((stage) => views.get(stage.id)!);
}

function StatusGlyph({ status }: { status: StageStatus }) {
  if (status === "done") {
    return (
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-ink bg-success text-white">
        <Check className="h-3.5 w-3.5" aria-hidden />
      </span>
    );
  }
  if (status === "active") {
    return (
      <span className="animate-pulse-ring flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-ink bg-brand text-white">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      </span>
    );
  }
  if (status === "warn") {
    return (
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-ink bg-warn text-white">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-ink bg-danger text-white">
        <X className="h-3.5 w-3.5" aria-hidden />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-ink/25 bg-white text-muted-soft">
      <Circle className="h-2.5 w-2.5" aria-hidden />
    </span>
  );
}

export function GenerationProgress({
  events,
  elapsedMs,
  onCancel,
  demo,
}: {
  events: StageEvent[];
  elapsedMs: number;
  onCancel: () => void;
  demo: boolean;
}) {
  const stages = deriveStageViews(events);
  const completed = stages.filter((stage) => stage.status === "done").length;
  const activeIndex = stages.findIndex((stage) => stage.status === "active");
  const current = activeIndex >= 0 ? stages[activeIndex] : stages[completed] || stages[0];
  const percent = Math.round((completed / (PIPELINE_STAGES.length - 1)) * 100);
  const seconds = Math.floor(elapsedMs / 1000);
  const elapsedLabel = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <Card className="animate-fade-up overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-ink px-4 py-3 text-white sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center border-2 border-white/25 bg-brand">
            <Wand2 className="h-4 w-4 text-white" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-brand-bright">Agent running</p>
            <h2 className="truncate font-display text-sm font-bold uppercase tracking-tight text-white sm:text-base">
              {current?.status === "done" ? "Assembling deliverables" : current?.label || "Starting"}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex min-h-9 items-center gap-1.5 border border-white/30 px-2.5 py-1 text-xs font-black tabular-nums tracking-wider text-white">
            <Clock className="h-3.5 w-3.5" aria-hidden /> {elapsedLabel}
          </span>
          <Button size="xs" variant="secondary" onClick={onCancel} icon={<Square className="h-3 w-3" aria-hidden />}>
            Cancel
          </Button>
        </div>
      </div>

      <div
        className="space-y-3.5 px-4 py-4 sm:px-5"
        role="status"
        aria-live="polite"
        aria-label="Generation progress"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs font-bold uppercase tracking-wide text-ink">
            {current?.message || (demo ? "Preparing offline demo pipeline…" : "Warming up Gemini…")}
          </p>
          <Badge tone="brand" className="flex-shrink-0 tabular-nums">
            {percent}%
          </Badge>
        </div>
        {current?.detail && <p className="-mt-1 truncate text-xs font-semibold text-muted">{current.detail}</p>}
        <ProgressBar value={percent} label="Generation progress" />

        <ol className="divide-y-2 divide-ink/10 border-2 border-ink/20 bg-white">
          {stages.map((stage, index) => {
            const isDeepRead = stage.id === "deepread";
            const skipped = isDeepRead && stage.status === "pending" && activeIndex > index;
            return (
              <li
                key={stage.id}
                className={cx(
                  "flex items-start gap-3 px-3 py-2.5 transition-colors",
                  stage.status === "active" && "bg-brand-soft/60",
                  skipped && "opacity-50"
                )}
              >
                <StatusGlyph status={stage.status} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={cx(
                        "truncate text-[11px] font-black uppercase tracking-[0.07em]",
                        stage.status === "pending" ? "text-muted-soft" : "text-ink"
                      )}
                    >
                      {stage.label}
                    </p>
                    {stage.ms !== null && stage.status === "done" && (
                      <span className="flex-shrink-0 text-[10.5px] font-bold tabular-nums text-muted-soft">
                        {formatMs(stage.ms)}
                      </span>
                    )}
                    {skipped && (
                      <span className="flex-shrink-0 text-[10.5px] font-bold uppercase tracking-wide text-muted-soft">
                        skipped
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold leading-snug text-muted">
                    {stage.status === "pending" || skipped
                      ? stage.hint
                      : stage.message || stage.detail || stage.hint}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <Collapsible
          summary={
            <span className="flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5" aria-hidden /> Live agent log ({events.length})
            </span>
          }
        >
          <div
            className="max-h-52 space-y-1.5 overflow-y-auto font-mono text-[11px] leading-relaxed text-ink-soft"
            tabIndex={0}
            aria-label="Live agent log, scrollable"
          >
            {events.length === 0 && <p className="text-muted">Waiting for the first event…</p>}
            {events.map((event, index) => (
              <p key={index} className="flex flex-wrap gap-x-2 gap-y-0.5">
                <span className="flex-shrink-0 tabular-nums text-muted-soft">
                  {new Date(event.at).toLocaleTimeString("en-GB", { hour12: false })}
                </span>
                <span
                  className={cx(
                    "flex-shrink-0 font-black uppercase",
                    event.status === "warn"
                      ? "text-warn"
                      : event.status === "error"
                        ? "text-danger"
                        : event.status === "done"
                          ? "text-success"
                          : "text-brand-dark"
                  )}
                >
                  {event.stage}
                </span>
                <span className="min-w-0 break-words">{event.message}</span>
              </p>
            ))}
          </div>
        </Collapsible>

        <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-muted">
          <Globe className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-brand" aria-hidden />
          The agent analyses your product, verifies real specifications, then writes and audits the listing. Typical
          live run: 10–18s.
        </p>
      </div>
    </Card>
  );
}
