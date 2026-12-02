import type { DescriptionLayout, LanguageMix, LengthMode, Tone } from "../types";
import { isDescriptionLayout, LAYOUT_OPTIONS } from "./layouts";

export interface StudioDraft {
  productContent: string;
  productUrl: string;
  category: string;
  brand: string;
  tone: Tone;
  length: LengthMode;
  languageMix: LanguageMix;
  layoutStyle: DescriptionLayout;
  keywordsInclude: string;
  notes: string;
  deepResearch: boolean;
}

export const DEFAULT_DRAFT: StudioDraft = {
  productContent: "",
  productUrl: "",
  category: "",
  brand: "Projukti",
  tone: "persuasive",
  length: "standard",
  languageMix: "60-40",
  layoutStyle: "editorial-pro",
  keywordsInclude: "",
  notes: "",
  deepResearch: true,
};

export const CATEGORIES = [
  "Gadgets & Electronics",
  "Home & Kitchen Appliances",
  "Beauty & Personal Care",
  "Fashion & Apparel",
  "Mobile & Computer Accessories",
  "Toys & Baby Products",
  "Sports & Fitness",
  "Automotive & Tools",
  "General E-Commerce",
];

export const TONES: Array<{ value: Tone; label: string; hint: string }> = [
  { value: "persuasive", label: "Persuasive", hint: "Benefit first, direct response" },
  { value: "professional", label: "Professional", hint: "Calm, precise, brand-safe" },
  { value: "friendly", label: "Friendly", hint: "Warm shopkeeper tone" },
  { value: "luxury", label: "Premium", hint: "Refined and understated" },
  { value: "urgency", label: "Offer-led", hint: "Honest urgency, no fake deadlines" },
];

export const LENGTHS: Array<{ value: LengthMode; label: string; hint: string }> = [
  { value: "concise", label: "Short", hint: "180–260 words" },
  { value: "standard", label: "Standard", hint: "320–450 words" },
  { value: "detailed", label: "Detailed", hint: "600–800 words" },
];

export const LANGUAGE_MIXES: Array<{ value: LanguageMix; label: string; hint: string }> = [
  { value: "60-40", label: "বাংলা + English", hint: "60% Bangla + 40% English (recommended)" },
  { value: "70-30", label: "বাংলা 70", hint: "70% Bangla + 30% English" },
  { value: "50-50", label: "50 / 50", hint: "Equal Bangla and English" },
  { value: "bangla", label: "বাংলা", hint: "Bangla only" },
  { value: "english", label: "English", hint: "English only" },
];

export const LAYOUT_STYLES = LAYOUT_OPTIONS;

const DRAFT_KEY = "projukti.draft.v2";
const DEFAULTS_KEY = "projukti.defaults.v2";

/** The subset of a draft that can be remembered as a house default. */
export const STYLE_KEYS = [
  "brand",
  "tone",
  "length",
  "languageMix",
  "layoutStyle",
  "category",
  "deepResearch",
] as const satisfies ReadonlyArray<keyof StudioDraft>;

export type StudioDefaults = Pick<StudioDraft, (typeof STYLE_KEYS)[number]>;

function isTone(value: unknown): value is Tone {
  return TONES.some((tone) => tone.value === value);
}

function isLength(value: unknown): value is LengthMode {
  return LENGTHS.some((length) => length.value === value);
}

function isMix(value: unknown): value is LanguageMix {
  return LANGUAGE_MIXES.some((mix) => mix.value === value);
}

function isLayout(value: unknown): value is DescriptionLayout {
  return isDescriptionLayout(value);
}

function safeParse(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function str(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** Normalises anything stored in the browser into a safe draft. */
export function coerceDraft(parsed: Record<string, unknown> | null): StudioDraft {
  return {
    ...DEFAULT_DRAFT,
    productContent: str(parsed?.productContent, DEFAULT_DRAFT.productContent),
    productUrl: str(parsed?.productUrl, DEFAULT_DRAFT.productUrl),
    category: str(parsed?.category, DEFAULT_DRAFT.category),
    brand: str(parsed?.brand, DEFAULT_DRAFT.brand).trim() || DEFAULT_DRAFT.brand,
    tone: isTone(parsed?.tone) ? (parsed.tone as Tone) : DEFAULT_DRAFT.tone,
    length: isLength(parsed?.length) ? (parsed.length as LengthMode) : DEFAULT_DRAFT.length,
    languageMix: isMix(parsed?.languageMix) ? (parsed.languageMix as LanguageMix) : DEFAULT_DRAFT.languageMix,
    layoutStyle: isLayout(parsed?.layoutStyle) ? (parsed.layoutStyle as DescriptionLayout) : DEFAULT_DRAFT.layoutStyle,
    keywordsInclude: str(parsed?.keywordsInclude, DEFAULT_DRAFT.keywordsInclude),
    notes: str(parsed?.notes, DEFAULT_DRAFT.notes),
    deepResearch: parsed?.deepResearch !== false,
  };
}

export function loadSavedDefaults(): StudioDefaults | null {
  const parsed = safeParse(typeof localStorage === "undefined" ? null : localStorage.getItem(DEFAULTS_KEY));
  if (!parsed) return null;
  const draft = coerceDraft(parsed);
  const defaults = {} as StudioDefaults;
  for (const key of STYLE_KEYS) {
    (defaults as Record<string, unknown>)[key] = draft[key];
  }
  return defaults;
}

export function saveSavedDefaults(draft: StudioDraft): StudioDefaults {
  const defaults = {} as StudioDefaults;
  for (const key of STYLE_KEYS) {
    (defaults as Record<string, unknown>)[key] = draft[key];
  }
  try {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify(defaults));
  } catch {
    /* private mode — defaults are a convenience */
  }
  return defaults;
}

export function clearSavedDefaults(): void {
  try {
    localStorage.removeItem(DEFAULTS_KEY);
  } catch {
    /* ignore */
  }
}

export function loadDraft(): StudioDraft {
  const stored = safeParse(typeof localStorage === "undefined" ? null : localStorage.getItem(DRAFT_KEY));
  if (stored) return coerceDraft(stored);
  const defaults = loadSavedDefaults();
  return { ...DEFAULT_DRAFT, ...(defaults || {}) };
}

export function saveDraft(draft: StudioDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* quota or private mode — drafts are a convenience, not critical */
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
