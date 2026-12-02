"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { copyToClipboard, copyText } from "../lib/clipboard";
import { cx } from "../lib/format";

/* ── Button ───────────────────────────────────────────────────────────── */

type ButtonVariant = "primary" | "secondary" | "brand" | "ghost" | "danger" | "success";
type ButtonSize = "xs" | "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-white border-ink hover:bg-ink-soft shadow-hard-xs hover:shadow-hard-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  secondary:
    "bg-white text-ink border-ink hover:bg-paper shadow-hard-xs hover:shadow-hard-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  brand:
    "bg-brand text-white border-ink hover:bg-brand-dark shadow-hard-xs hover:shadow-hard-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  ghost: "bg-transparent text-ink border-transparent hover:border-ink hover:bg-white",
  danger:
    "bg-danger text-white border-ink hover:brightness-95 shadow-hard-xs active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  success:
    "bg-success text-white border-ink hover:brightness-95 shadow-hard-xs active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "min-h-9 sm:min-h-8 px-2.5 py-1.5 text-[11px] gap-1.5",
  sm: "min-h-10 sm:min-h-9 px-3 py-1.5 text-[11px] gap-1.5",
  md: "min-h-11 sm:min-h-10 px-4 py-2 text-xs gap-2",
  lg: "min-h-12 px-5 py-3 text-xs sm:text-[13px] gap-2",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  iconRight,
  fullWidth,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center border-2 font-black uppercase tracking-[0.07em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  tone = "default",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  tone?: "default" | "danger" | "brand";
}) {
  const toneClass =
    tone === "danger"
      ? "hover:bg-danger hover:text-white"
      : tone === "brand"
        ? "hover:bg-brand hover:text-white"
        : "hover:bg-ink hover:text-white";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 items-center justify-center border-2 border-ink bg-white text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 disabled:opacity-40",
        toneClass,
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── Badges & labels ──────────────────────────────────────────────────── */

type BadgeTone = "neutral" | "brand" | "ink" | "success" | "warn" | "danger" | "outline";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-paper text-ink border-ink/70",
  brand: "bg-brand-soft text-brand-dark border-brand/50",
  ink: "bg-ink text-white border-ink",
  success: "bg-success-soft text-success border-success/50",
  warn: "bg-warn-soft text-warn border-warn/50",
  danger: "bg-danger-soft text-danger border-danger/50",
  outline: "bg-white text-ink border-ink",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  icon,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 border px-2 py-0.5 text-[10.5px] font-black uppercase tracking-[0.09em] leading-tight",
        BADGE_TONES[tone],
        className
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function SectionLabel({
  children,
  icon,
  className,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cx("micro-label flex items-center gap-1.5 text-brand-dark", className)}>
      {icon}
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  brandShadow,
  as: Tag = "section",
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  brandShadow?: boolean;
  as?: "section" | "div" | "article" | "aside";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cx(brandShadow ? "surface-card-brand" : "surface-card", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function PanelHeader({
  eyebrow,
  title,
  description,
  actions,
  icon,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <SectionLabel className="mb-1">{eyebrow}</SectionLabel>}
        <h1 className="flex items-center gap-2 font-display text-xl font-bold uppercase leading-tight tracking-tight text-ink sm:text-2xl">
          {icon}
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-xs font-semibold leading-relaxed text-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ── Form fields ──────────────────────────────────────────────────────── */

export function Field({
  label,
  htmlFor,
  hint,
  optional,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="micro-label text-ink">
          {label}
        </label>
        {optional && <span className="text-[10px] font-bold uppercase tracking-wider text-muted-soft">optional</span>}
      </div>
      {children}
      {hint && <p className="text-[11px] font-semibold leading-snug text-muted">{hint}</p>}
    </div>
  );
}

const INPUT_BASE =
  "w-full border-2 border-ink bg-white px-3 py-2 text-[13px] font-semibold text-ink placeholder:text-muted-soft transition-colors focus:bg-brand-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 disabled:bg-paper-deep";

export function TextInput({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(INPUT_BASE, "min-h-11 sm:min-h-10", className)} {...rest} />;
}

export function TextArea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(INPUT_BASE, "leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cx("relative inline-flex w-full items-center", className)}>
      <select
        className="min-h-11 sm:min-h-10 w-full cursor-pointer appearance-none border-2 border-ink bg-white pl-3 pr-8 text-[12.5px] font-bold text-ink transition-colors focus:bg-brand-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 h-4 w-4 text-ink"
        aria-hidden
      />
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  columns,
  className,
}: {
  options: Array<{ value: T; label: string; hint?: string; disabled?: boolean }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx(
        columns === 3
          ? "grid grid-cols-1 gap-1 border-2 border-ink bg-white p-1 min-[360px]:grid-cols-3"
          : "flex flex-wrap gap-1 border-2 border-ink bg-white p-1",
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cx(
              "flex min-h-10 flex-1 flex-col items-center justify-center border px-2.5 py-1.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40",
              active
                ? "border-ink bg-ink text-white shadow-[2px_2px_0_0_#c2410c]"
                : "border-transparent text-ink hover:border-ink hover:bg-paper"
            )}
          >
            <span className="whitespace-nowrap text-[11px] font-black uppercase leading-tight tracking-[0.05em]">
              {option.label}
            </span>
            {option.hint && (
              <span
                className={cx(
                  "mt-0.5 text-[10px] font-semibold normal-case leading-tight tracking-normal",
                  active ? "text-white/75" : "text-muted"
                )}
              >
                {option.hint}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}) {
  const generatedId = useId();
  const switchId = id || generatedId;
  return (
    <div className="flex items-start gap-3 py-0.5">
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-7 w-12 flex-shrink-0 items-center border-2 border-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 disabled:opacity-40",
          checked ? "bg-brand" : "bg-paper-deep"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-5 w-5 border-2 border-ink bg-white transition-all",
            checked ? "left-[22px]" : "left-0.5"
          )}
        />
      </button>
      <div className="min-w-0">
        <label htmlFor={switchId} className="block cursor-pointer text-xs font-black uppercase tracking-[0.07em] text-ink">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[11px] font-semibold leading-snug text-muted">{description}</p>}
      </div>
    </div>
  );
}

/* ── Tabs (Single-row horizontal scroll rail per Modern Web Guidance) ── */

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

export function Tabs({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
  idPrefix,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
  idPrefix?: string;
}) {
  const generatedId = useId();
  const baseId = idPrefix || generatedId;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const activeIndex = tabs.findIndex((tab) => tab.id === value);
    if (activeIndex >= 0) {
      refs.current[activeIndex]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [tabs, value]);

  const focusTab = (index: number) => {
    const bounded = (index + tabs.length) % tabs.length;
    const button = refs.current[bounded];
    button?.focus();
    onChange(tabs[bounded].id);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = tabs.findIndex((tab) => tab.id === value);
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      focusTab(currentIndex + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      focusTab(currentIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(tabs.length - 1);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cx(
        "no-scrollbar flex max-w-full snap-x snap-proximity gap-1 overflow-x-auto border-2 border-ink bg-white p-1 shadow-hard-xs",
        className
      )}
    >
      {tabs.map((tab, index) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            ref={(node) => {
              refs.current[index] = node;
            }}
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cx(
              "relative flex min-h-11 sm:min-h-9 flex-none snap-start items-center gap-1.5 border px-3.5 py-2 text-[11px] font-black uppercase tracking-[0.07em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              active
                ? "border-ink bg-ink text-white after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-brand-bright"
                : "border-transparent text-ink hover:border-ink hover:bg-paper"
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cx(
                  "border px-1.5 text-[10px] font-black leading-4",
                  active ? "border-white/40 bg-white/15 text-white" : "border-ink/30 bg-paper text-ink"
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Feedback ─────────────────────────────────────────────────────────── */

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  label?: string;
}) {
  const bounded = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(bounded)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || "Progress"}
      className={cx("h-3 w-full overflow-hidden border-2 border-ink bg-paper-deep", className)}
    >
      <div
        className="h-full bg-brand transition-[width] duration-500 ease-out"
        style={{ width: `${bounded}%` }}
      />
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-4 w-4 animate-spin", className)} aria-hidden />;
}

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const bounded = Math.max(0, Math.min(100, score));
  const dash = (bounded / 100) * circumference;
  const color = bounded >= 90 ? "#047857" : bounded >= 75 ? "#c2410c" : bounded >= 55 ? "#92400e" : "#be123c";
  return (
    <div
      className="relative flex flex-shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      title={`Quality score ${score}/100`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#ece7de" strokeWidth={6} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeDasharray={`${dash} ${circumference - dash}`}
          strokeLinecap="butt"
        />
      </svg>
      <span className="absolute font-display text-sm font-bold tabular-nums" style={{ color }}>
        {Math.round(bounded)}
      </span>
    </div>
  );
}

export function CopyButton({
  text,
  html,
  label = "Copy",
  copiedLabel = "Copied",
  size = "sm",
  variant = "secondary",
  className,
}: {
  text: string;
  html?: string;
  label?: string;
  copiedLabel?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const toast = useToast();

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );

  const handleCopy = async () => {
    const ok = html ? await copyToClipboard(html, text) : await copyText(text);
    if (ok) {
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast("Clipboard permission was blocked by the browser.", "error");
    }
  };

  return (
    <Button
      variant={copied ? "success" : variant}
      size={size}
      onClick={handleCopy}
      className={className}
      icon={copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      aria-label={copied ? copiedLabel : label}
    >
      {copied ? copiedLabel : label}
    </Button>
  );
}

/* ── Native Top-Layer Modal Dialog with Light-Dismiss ─────────────────── */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={handleBackdropClick}
      className={cx(
        "m-auto mt-auto sm:my-auto flex max-h-[92dvh] w-full max-w-full flex-col border-2 border-ink bg-paper p-0 text-ink shadow-[6px_6px_0_0_#0b0b0f]",
        wide ? "sm:max-w-5xl" : "sm:max-w-2xl"
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b-2 border-ink bg-ink px-4 py-3 text-white">
        <div className="min-w-0">
          <h2 id={titleId} className="line-clamp-2 font-display text-base font-bold uppercase tracking-tight sm:text-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-wider text-white/65">{subtitle}</p>
          )}
        </div>
        <IconButton
          label="Close dialog"
          onClick={onClose}
          className="border-white bg-transparent text-white hover:bg-brand"
        >
          <X className="h-4 w-4" aria-hidden />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      {footer && <div className="border-t-2 border-ink bg-white px-4 py-3">{footer}</div>}
    </dialog>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center border-2 border-ink bg-ink text-brand-bright">
        {icon}
      </div>
      <h3 className="font-display text-base font-bold uppercase tracking-tight text-ink">{title}</h3>
      <p className="max-w-md text-xs font-semibold leading-relaxed text-muted">{description}</p>
      {action}
    </div>
  );
}

export function Collapsible({
  summary,
  children,
  defaultOpen,
  className,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <details className={cx("group border-2 border-ink bg-white", className)} open={defaultOpen}>
      <summary className="flex min-h-11 sm:min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[11px] font-black uppercase tracking-[0.09em] text-ink hover:bg-paper [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <ChevronDown className="h-4 w-4 flex-shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t-2 border-ink px-3 py-3">{children}</div>
    </details>
  );
}

/* ── Toasts ───────────────────────────────────────────────────────────── */

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(() => undefined);

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const remove = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = "info") => {
      counter.current += 1;
      const id = counter.current;
      setToasts((current) => [...current.slice(-3), { id, message: String(message), tone }]);
      window.setTimeout(() => remove(id), tone === "error" ? 7000 : 4500);
    },
    [remove]
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-[60] flex sm:w-[380px] flex-col gap-2"
        role="status"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cx(
              "animate-slide-in pointer-events-auto flex items-start gap-2.5 border-2 border-ink px-3 py-2.5 shadow-hard-sm",
              toast.tone === "success" ? "bg-success-soft" : toast.tone === "error" ? "bg-danger-soft" : "bg-white"
            )}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" aria-hidden />
            ) : toast.tone === "error" ? (
              <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-danger" aria-hidden />
            ) : (
              <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-ink" aria-hidden />
            )}
            <p className="min-w-0 flex-1 text-xs font-bold leading-snug text-ink">{toast.message}</p>
            <button
              type="button"
              onClick={() => remove(toast.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 flex-shrink-0 items-center justify-center text-ink/70 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
