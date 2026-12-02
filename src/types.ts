/**
 * Shared contract between the vinext/Cloudflare Workers backend and React client.
 * Keep this file framework-free: it is imported by both server and client modules.
 */

export type Tone = "persuasive" | "professional" | "friendly" | "luxury" | "urgency";
export type LengthMode = "concise" | "standard" | "detailed";
export type LanguageMix = "60-40" | "70-30" | "50-50" | "bangla" | "english";
export type DescriptionLayout =
  | "editorial-pro"
  | "classic-bilingual"
  | "spec-datasheet"
  | "story-landing"
  | "minimal-clean";
export type GenerationMode = "live" | "demo" | "fallback";
export type StageId =
  | "intake"
  | "analyze"
  | "research"
  | "deepread"
  | "write"
  | "review"
  | "validate"
  | "done";

export type TaskKind = "analyze" | "research" | "write" | "qc" | "refine";

export interface SpecItem {
  label: string;
  value: string;
}

export interface FeatureItem {
  title: string;
  detail: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface SourceItem {
  title: string;
  url: string;
  domain?: string;
  snippet?: string;
  /** true when the URL is an illustrative example produced by demo mode. */
  demo?: boolean;
}

export interface KeywordIdea {
  keyword: string;
  intent: "primary" | "secondary" | "long-tail" | "local" | "comparison";
  note?: string;
}

export interface ProductIdentity {
  productName: string;
  brand: string | null;
  model: string | null;
  category: string;
  subcategory: string | null;
  confidence: number;
  detectedFrom: "image" | "text" | "both" | "url";
  visualNotes: string[];
  specs: SpecItem[];
  boxItems?: string[];
  uncertainties: string[];
  searchQueries: string[];
}

export interface ResearchBrief {
  summary: string;
  searchQueries: string[];
  engine: string;
  sources: SourceItem[];
  deepReadCount: number;
  marketInsights: string[];
  competitorTitles: string[];
  keywords: KeywordIdea[];
  priceHintBDT: string | null;
  commonSpecs: SpecItem[];
  verifiedBoxContents?: string[];
  buyerQuestions: string[];
  claimsToAvoid: string[];
  verifiedFacts: string[];
  groundingUsed: boolean;
  researchedAt: string;
}

export interface Deliverables {
  seoTitle: string;
  shortTitle: string;
  slug: string;
  metaTitle: string;
  metaDescription: string;
  tagline: string;
  overview?: string;
  focusKeywords: string[];
  tags: string[];
  highlights: string[];
  keyFeatures?: FeatureItem[];
  bullets: string[];
  whyChoose?: string[];
  closingCta?: string;
  formattedHtml: string;
  plainText: string;
  specs: SpecItem[];
  packageContents: string[];
  howToUse: string[];
  faq: FaqItem[];
  imageAltText: string;
  social: {
    facebook: string;
    instagram: string;
    whatsapp: string;
  };
}

export type QualityStatus = "pass" | "warn" | "fail";

export interface QualityCheck {
  id: string;
  label: string;
  status: QualityStatus;
  detail: string;
}

export interface QualityReport {
  score: number;
  checks: QualityCheck[];
  languageRatio: { bangla: number; english: number };
  wordCount: number;
  readingTimeMinutes: number;
  notes: string[];
  modelReview: string | null;
}

export interface GenerationUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface GenerationMeta {
  mode: GenerationMode;
  models: Partial<Record<TaskKind, string>>;
  timings: Record<string, number>;
  totalMs: number;
  cached: boolean;
  notice?: string;
  generatedAt: string;
  usage?: GenerationUsage | null;
}

export interface GenerationRequestInputs {
  productContent: string;
  productUrl?: string;
  category?: string;
  brand: string;
  tone: Tone;
  length: LengthMode;
  languageMix: LanguageMix;
  layoutStyle?: DescriptionLayout;
  keywordsInclude?: string;
  notes?: string;
  deepResearch: boolean;
}

export interface GenerationResult {
  id: string;
  input: GenerationRequestInputs;
  identity: ProductIdentity;
  research: ResearchBrief;
  deliverables: Deliverables;
  quality: QualityReport;
  meta: GenerationMeta;
}

/** Payload accepted by POST /api/generate and /api/generate/stream. */
export interface GenerationRequest {
  productContent?: string;
  productUrl?: string;
  image?: { mimeType: string; data: string };
  category?: string;
  brand?: string;
  tone?: Tone;
  length?: LengthMode;
  languageMix?: LanguageMix;
  layoutStyle?: DescriptionLayout;
  keywordsInclude?: string;
  notes?: string;
  deepResearch?: boolean;
  refresh?: boolean;
}

export type StreamEvent =
  | {
      type: "stage";
      stage: StageId;
      status: "start" | "progress" | "done" | "warn" | "error";
      message: string;
      detail?: string;
      at: number;
    }
  | { type: "result"; result: GenerationResult }
  | { type: "error"; message: string; code?: string; at: number };

/* ── Library ─────────────────────────────────────────────────────────── */

export interface LibrarySummary {
  id: string;
  title: string;
  brand: string;
  thumbnailUrl?: string;
  createdAt: string;
  qualityScore: number;
  mode: GenerationMode;
  category: string;
  languageRatio: { bangla: number; english: number };
  hasSources: boolean;
  sourceCount: number;
}

export interface LibraryItem extends LibrarySummary {
  result: GenerationResult;
}

/* ── Config & introspection ──────────────────────────────────────────── */

export interface ModelBinding {
  task: TaskKind;
  model: string;
  source: "auto" | "env";
}

export type DatabaseDriverMode = "hyperdrive" | "mysql" | "kv" | "memory-fallback";

export interface DatabaseStatus {
  driver: DatabaseDriverMode;
  connected: boolean;
  configured: boolean;
  latencyMs: number | null;
  hostHint: string | null;
  message: string;
}

export interface AppConfig {
  version: string;
  runtime: "cloudflare-workers" | "node";
  hasApiKey: boolean;
  hasEnvKey?: boolean;
  envKeyDisabled?: boolean;
  keySource: "env" | "database" | "file" | "none";
  keyHint: string | null;
  demoMode: boolean;
  catalogAvailable: boolean;
  catalogCount: number;
  models: ModelBinding[];
  defaults: {
    brand: string;
    tone: Tone;
    length: LengthMode;
    languageMix: LanguageMix;
    layoutStyle: DescriptionLayout;
    deepResearch: boolean;
  };
  features: {
    grounding: boolean;
    deepRead: boolean;
    qc: boolean;
    cache: boolean;
  };
  libraryCount: number;
  database: DatabaseStatus;
}

export interface KeyTestResult {
  ok: boolean;
  model?: string;
  latencyMs?: number;
  message: string;
}

export interface RefineRequest {
  result: GenerationResult;
  instruction: string;
}

export interface RefineResponse {
  ok: boolean;
  deliverables: Deliverables;
  meta: GenerationMeta;
  quality: QualityReport;
  message: string;
}

/* ── Legacy migration ────────────────────────────────────────────────── */

/** Shape used by the previous saved_descriptions.json file (read-only migration). */
export interface SavedDescription {
  id: string;
  productName: string;
  thumbnailUrl?: string;
  descriptionHtml: string;
  descriptionText?: string;
  keyHighlights?: string[];
  groundingSources?: SourceItem[];
  storeBrand?: string;
  createdAt?: string;
}

/* ── URL import ──────────────────────────────────────────────────────── */

export interface ImportedProduct {
  url: string;
  title: string;
  description: string;
  price: string | null;
  image?: { mimeType: string; data: string; previewUrl: string };
  siteName: string | null;
  notice?: string;
}
