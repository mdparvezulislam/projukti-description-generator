import type {
  Deliverables,
  GenerationRequestInputs,
  LanguageMix,
  LengthMode,
  ProductIdentity,
  ResearchBrief,
  Tone,
} from "../types";
import { STYLE } from "./lib/html";

const MIX_INSTRUCTION: Record<LanguageMix, string> = {
  "60-40":
    "Target mix: ABOUT 60% Bangla (বাংলা) and 40% English, measured by letters. Write the storytelling, benefits, urgency and reassurance in fluent Bangla; keep model numbers, technical specs, section headers and technical adjectives in clean English.",
  "70-30":
    "Target mix: ABOUT 70% Bangla and 30% English, measured by letters. Mostly fluent Bangla with English reserved for model numbers, specs and section headers.",
  "50-50":
    "Target mix: ABOUT 50% Bangla and 50% English, measured by letters. Alternate naturally between Bangla explanation and English specification lines.",
  bangla:
    "Language: 100% Bangla (বাংলা) body copy. Model numbers, brand names and technical terms may stay in English where a Bangladeshi shopper would naturally say them in English.",
  english:
    "Language: 100% English, written for a Bangladeshi audience but without Bangla script. Keep the tone local and practical.",
};

const LENGTH_INSTRUCTION: Record<LengthMode, string> = {
  concise:
    "Length: concise. The main description body (between the h2 and the final paragraph) should be roughly 180–260 words. Short paragraphs, no filler.",
  standard:
    "Length: standard. The main description body (between the h2 and the final paragraph) should be roughly 320–450 words. Every section present but tight.",
  detailed:
    "Length: detailed. The main description body (between the h2 and the final paragraph) should be roughly 600–800 words. Add buying guidance, use cases and objection handling, still scannable with lists.",
};

const TONE_INSTRUCTION: Record<Tone, string> = {
  persuasive:
    "Tone: persuasion-first direct-response. Lead with the buyer's problem, then the outcome, then proof. Confident, specific, no hype adjectives without evidence.",
  professional:
    "Tone: professional and trustworthy, like a careful brand's product page. Calm, precise, benefit-led, no slang.",
  friendly:
    "Tone: warm, friendly and conversational, like a helpful shopkeeper explaining the product to a neighbour. Short sentences.",
  luxury:
    "Tone: premium and refined. Understated confidence, sensory detail, craftsmanship language. Avoid discount/urgency language.",
  urgency:
    "Tone: urgency and offer-led, but honest. Highlight stock scarcity and limited-time value only in ways the store can keep, never fake countdowns.",
};

export function mixInstruction(mix: LanguageMix): string {
  return MIX_INSTRUCTION[mix] || MIX_INSTRUCTION["60-40"];
}

export function lengthInstruction(length: LengthMode): string {
  return LENGTH_INSTRUCTION[length] || LENGTH_INSTRUCTION.standard;
}

export function toneInstruction(tone: Tone): string {
  return TONE_INSTRUCTION[tone] || TONE_INSTRUCTION.persuasive;
}

export function ratioTargets(mix: LanguageMix): { bangla: number; english: number } {
  switch (mix) {
    case "70-30":
      return { bangla: 70, english: 30 };
    case "50-50":
      return { bangla: 50, english: 50 };
    case "bangla":
      return { bangla: 100, english: 0 };
    case "english":
      return { bangla: 0, english: 100 };
    default:
      return { bangla: 60, english: 40 };
  }
}

export interface AnalyzePromptInput {
  productContent: string;
  category?: string;
  brand: string;
  hasImage: boolean;
  pageExcerpt?: string;
  pageTitle?: string;
  pagePrice?: string | null;
}

export function analyzePrompt(input: AnalyzePromptInput): { system: string; user: string } {
  const system = `You are a senior product analyst for a Bangladeshi e-commerce (dropshipping) store. You read supplier text, product photos and product-page excerpts and return precise, factual product identity data. You never invent specifications: if a number, material or capacity is not visible or stated, you leave it out and add an uncertainty note instead.`;

  const user = `TASK: ANALYZE_PRODUCT

Store brand: ${input.brand}
Hint category: ${input.category || "unknown"}
Image attached: ${input.hasImage ? "yes — analyse it carefully" : "no"}
${input.pageTitle ? `Product page title: ${input.pageTitle}` : ""}
${input.pagePrice ? `Product page price hint: ${input.pagePrice}` : ""}

SUPPLIER / USER TEXT:
"""
${input.productContent || "(none provided — rely on the image and page excerpt)"}
"""

${input.pageExcerpt ? `PRODUCT PAGE EXCERPT:\n"""\n${input.pageExcerpt.slice(0, 3500)}\n"""` : ""}

INSTRUCTIONS
1. Identify the product: exact name, brand (only if confident), model code, category and subcategory. Use the most searchable, natural English product name.
2. vision: if an image is attached, list concrete visible attributes in visualNotes (colour, material, form factor, ports, buttons, screen size cues, what is in the box, packaging text). Describe only what is visible.
3. specs: include only confirmed facts (max 10). Keep labels short and in English.
4. uncertainties: list any important spec you could not confirm (battery mAh, capacity, warranty, dimensions...). Keep to 0–4 items.
5. searchQueries: 3–5 queries a researcher would run to find this exact product online. Mix: English exact-model query, English generic keyword query, a Bangladesh market query (e.g. "price in Bangladesh"), and one Bangla query (বাংলায়).
6. confidence: 0–1 for the product identification.
7. detectedFrom: "image", "text", "both" or "url".

Return ONE JSON object matching the provided schema. No markdown, no commentary.`;

  return { system, user };
}

export interface ResearchPromptInput {
  identity: ProductIdentity;
  brand: string;
  extraQueries?: string;
}

export function researchPrompt(input: ResearchPromptInput): { system: string; user: string } {
  const system = `You are an elite e-commerce market research agent with live Google Search access. You research a product the way a category manager would before writing a listing: exact specs, competing listings, price anchors in BDT, high-intent search keywords used in Bangladesh, and buyer objections. You report only what sources support; you flag uncertainty instead of guessing.`;

  const specs = input.identity.specs
    .map((spec) => `- ${spec.label}: ${spec.value}`)
    .join("\n");

  const user = `TASK: MARKET_RESEARCH

PRODUCT: ${input.identity.productName}
BRAND/MODEL: ${input.identity.brand || "unknown"} ${input.identity.model || ""}
CATEGORY: ${input.identity.category}${input.identity.subcategory ? ` / ${input.identity.subcategory}` : ""}
VISUAL NOTES: ${input.identity.visualNotes.join("; ") || "none"}
KNOWN SPECS:
${specs || "- none confirmed"}

SUGGESTED QUERIES (adapt them, run several, use Google Search):
${input.identity.searchQueries.map((query) => `- ${query}`).join("\n")}
${input.extraQueries ? `- ${input.extraQueries}` : ""}

RESEARCH GOALS
1. Find the real product across marketplaces, brand sites and Bangladeshi shops. Note the positionings used by top listings.
2. Collect the specs that are consistently published for this model (only ones you actually saw).
3. Collect SEO keywords real shoppers use: exact model terms, category terms, Bangla search terms, long-tail and comparison terms ("vs", "price in bd", "review", "original").
4. Estimate a realistic price band for Bangladesh in BDT if sources support it (string like "৳1,450 – ৳1,890"). Otherwise "".
5. competitorTitles: 3–6 real-world style listing titles (you may normalise, but keep the keyword structure you observed).
6. buyerQuestions: 4–8 questions buyers actually ask (delivery, warranty, compatibility, size, authenticity...).
7. claimsToAvoid: claims that would be risky or unverifiable for this product (e.g. "100% original", medical benefits, "waterproof" if not rated).
8. verifiedFacts: 4–10 short factual statements supported by sources.
9. marketInsights: 3–6 sharp observations (what buyers care about, what competitors miss, what to emphasise).
10. summary: 2–3 sentences a copywriter can use as the research brief.

RULES: never fabricate specs, prices or citations. Empty string/array is better than a guess. Mention Bangladesh context when relevant.

Return ONE JSON object matching the schema. No markdown, no commentary.`;

  return { system, user };
}

export interface DeepReadInput {
  identity: ProductIdentity;
  pages: Array<{ url: string; title: string; text: string }>;
}

export function deepReadPrompt(input: DeepReadInput): { system: string; user: string } {
  const system = `You are a meticulous fact extractor. You receive raw text excerpts from product pages and return only facts that are explicitly written in the excerpts. You never fill gaps with general knowledge.`;

  const pages = input.pages
    .map(
      (page, index) =>
        `--- SOURCE ${index + 1}: ${page.title || page.url} (${page.url}) ---\n${page.text.slice(0, 4500)}`
    )
    .join("\n\n");

  const user = `TASK: DEEP_READ_SOURCES

PRODUCT: ${input.identity.productName} ${input.identity.model || ""}

EXCERPTS:
${pages}

Extract:
- facts: up to 10 short factual statements explicitly supported by these excerpts (specs, materials, box contents, compatibility).
- specs: label/value pairs explicitly stated (max 12).
- priceNotes: any price, discount or currency info explicitly stated (max 4).
- buyerQuestions: questions these pages answer or raise (max 5).
- warnings: contradictions between sources, or claims that look wrong/marketing-only (max 4).

Do not infer. If an excerpt is mostly navigation/promo noise, ignore it.
Return ONE JSON object matching the schema.`;

  return { system, user };
}

export interface WritePromptInput {
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
  deepFacts?: string[];
}

const htmlRecipe = `HTML RECIPE — copy these inline styles EXACTLY, on EVERY tag (Shopify / WooCommerce / WordPress rich-text safe):
- <h2 style="${STYLE.h2}">[SEO product title]</h2>
- <p style="${STYLE.p}">[opening hook paragraph]</p>
- <h3 style="${STYLE.h3}">🔥 কেন এই প্রোডাক্টটি নেবেন? (Why Buy This Product?)</h3>
- <ul style="${STYLE.ul}"> <li style="${STYLE.li}"><strong>[Benefit name]:</strong> [benefit detail]</li> ... </ul>
- <h3 style="${STYLE.h3}">⚙️ স্পেসিফিকেশন (Specifications)</h3>
- <table style="${STYLE.table}"><tbody><tr><th style="${STYLE.th}">Feature</th><th style="${STYLE.th}">Details</th></tr><tr><td style="${STYLE.td}">...</td><td style="${STYLE.td}">...</td></tr></tbody></table>
- <h3 style="${STYLE.h3}">📦 প্যাকেজে যা যা পাবেন (What's in the Box)</h3>
- <ul style="${STYLE.ul}"> ... </ul>
- <h3 style="${STYLE.h3}">📖 যেভাবে ব্যবহার করবেন (How to Use)</h3>
- <ol style="${STYLE.ol}"> <li style="${STYLE.li}">...</li> ... </ol>
- <h3 style="${STYLE.h3}">✅ কেন ${"{BRAND}"} থেকে নেবেন? (Why Buy From Us)</h3>
- <p style="${STYLE.p}">[closing reassurance + call to action]</p>
Rules: no <html>, <head>, <body>, <style>, <script>, no CSS classes, no external images, no inline event handlers, no markdown. Only semantic HTML with inline styles.`;

export function writePrompt(input: WritePromptInput): { system: string; user: string } {
  const { identity, research, request } = input;
  const targets = ratioTargets(request.languageMix);
  const facts = [
    ...identity.specs.map((spec) => `${spec.label}: ${spec.value}`),
    ...research.commonSpecs.map((spec) => `${spec.label}: ${spec.value}`),
    ...(input.deepFacts || []),
  ].filter(Boolean);

  const uniqueFacts = Array.from(new Set(facts)).slice(0, 24);
  const requestedKeywords = (request.keywordsInclude || "")
    .split(/[,;]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  const keywords = Array.from(
    new Set([...research.keywords.map((keyword) => keyword.keyword), ...requestedKeywords])
  )
    .filter(Boolean)
    .slice(0, 18);

  const system = `You are the lead e-commerce copywriter for "${request.brand}", a Bangladeshi online store that sells through a Shopify/WooCommerce store and Facebook. You write bilingual listings that read naturally to a Bangladeshi buyer, rank for real search terms, and convert. You are ruthless about factual accuracy: you only state specs that appear in the research facts you are given. You never invent guarantees, certifications or numbers.

ORIGINALITY IS NON-NEGOTIABLE. Every sentence you write must be fresh, first-draft copy composed by you from the verified facts. Never copy, paraphrase-closely, or paste phrasing from competitor listings, supplier pages, search snippets, or the research brief. Never mention a competitor store, marketplace seller or rival brand name. Never reuse marketing slogans you did not write. If the same product is described elsewhere, your angle, structure and wording must still be your own.`;

  const user = `TASK: WRITE_LISTING

STORE: ${request.brand} (Bangladesh, mobile-first traffic, cash-on-delivery culture, price-sensitive but quality-conscious buyers)
PRODUCT: ${identity.productName}
BRAND/MODEL: ${identity.brand || "—"} ${identity.model || ""}
CATEGORY: ${identity.category}${identity.subcategory ? ` / ${input.identity.subcategory}` : ""}
SOURCE: ${identity.detectedFrom}
VISUAL DETAIL: ${identity.visualNotes.join("; ") || "none"}

VERIFIED FACTS (the ONLY specs you may state):
${uniqueFacts.length ? uniqueFacts.map((fact) => `- ${fact}`).join("\n") : "- none confirmed — keep specs generic and do not invent numbers"}

MARKET RESEARCH
Brief: ${research.summary || "no external research available"}
Price anchor (BDT, may be empty): ${research.priceHintBDT || "—"}
High-intent keywords to weave in naturally: ${keywords.join(", ") || "—"}
What buyers care about: ${research.marketInsights.join(" | ") || "—"}
Competitor title patterns: ${research.competitorTitles.slice(0, 5).join(" | ") || "—"}
Buyer questions to answer in the copy/FAQ: ${research.buyerQuestions.join(" | ") || "—"}
Claims to avoid: ${research.claimsToAvoid.join(" | ") || "compound medical/absolute guarantees"}
Seller notes / offers: ${request.notes || "none"}

STYLE
${toneInstruction(request.tone)}
${lengthInstruction(request.length)}
${mixInstruction(request.languageMix)}
Ratio target: about ${targets.bangla}% Bangla letters / ${targets.english}% English letters (a validator measures this, so keep English specs lean).
Reading level: clear, everyday Bangla; short sentences; no machine-translation feel, no unnecessary Sanskritised words.

SEO DELIVERABLES
- seoTitle: keyword-led, human, max ~65 chars, includes model if known. No ALL CAPS, no "best" spam.
- shortTitle: max ~40 chars for mobile cards.
- slug: lowercase, hyphenated, latin only.
- metaTitle: max 60 chars (may equal seoTitle).
- metaDescription: 140–160 chars, benefit + proof + CTA, no clickbait.
- focusKeywords: 3–6 primary search phrases (include Bangla ones where natural).
- tags: 6–10 short e-commerce tags.
- highlights: 4–6 chips of max 6 words each.
- bullets: 4–6 benefit-first bullets (outcome, not features only).
- faq: 4–6 Q&A pairs answering the buyer questions above, in Bangla with English technical terms.
- imageAltText: descriptive, 80–120 chars, English.
- social: facebook (2–4 lines, emoji, CTA, no links), instagram (caption + 8–12 hashtags), whatsapp (short, line breaks, price/order CTA placeholder "দাম জানতে মেসেজ করুন").
- plainText: the full listing as readable text with emojis and line breaks (this is what the validator measures for language ratio).

DESCRIPTION HTML
${htmlRecipe.replace("{BRAND}", request.brand)}
The h2 must equal the seoTitle. Aim for the description body word target in the requested length mode. Do not add a FAQ section to the HTML — FAQs live in the faq field only.

COMPLIANCE
- ORIGINALITY: write 100% original sentences. Do not reproduce text from the research brief, sources or any competitor listing; extract facts only. Do not name competitor stores, sellers or rival brands.
- No false "100% original/authentic" claims unless seller notes say so. No warranty/guarantee duration unless in notes. No medical, safety or certification claims. No competitor brand bashing. No fake scarcity. No contact numbers or links in the copy unless notes provide them.
- If a spec is unknown, write around it (e.g. describe usage) instead of inventing a number. Never output placeholders such as "Lorem ipsum", "[product name]", "TBD", "N/A" or "{brand}" — fill every field with real, usable copy.
- Never leave a required field empty: every string field must contain finished, publishable text (or [] for a genuinely empty list).

Return ONE JSON object matching the provided schema exactly. All string fields must be present; use "" or [] when genuinely empty. No markdown fences, no commentary.`;

  return { system, user };
}

export interface QcPromptInput {
  deliverables: Deliverables;
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
}

export function qcPrompt(input: QcPromptInput): { system: string; user: string } {
  const targets = ratioTargets(input.request.languageMix);
  const system = `You are a strict bilingual e-commerce quality reviewer for a Bangladeshi store. You audit a finished product listing and score it. You are specific and evidence-based, never vague.`;

  const user = `TASK: QUALITY_REVIEW

TARGET RATIO: ${targets.bangla}% Bangla / ${targets.english}% English
STORE: ${input.request.brand}
PRODUCT: ${input.identity.productName}
VERIFIED FACTS: ${input.identity.specs.map((spec) => `${spec.label}: ${spec.value}`).join("; ") || "none"}
RESEARCH CONSTRAINTS: avoid ${input.research.claimsToAvoid.join("; ") || "unverifiable claims"}

LISTING TO REVIEW (JSON):
${JSON.stringify(
  {
    seoTitle: input.deliverables.seoTitle,
    metaDescription: input.deliverables.metaDescription,
    focusKeywords: input.deliverables.focusKeywords,
    tags: input.deliverables.tags,
    plainText: input.deliverables.plainText,
    formattedHtml: input.deliverables.formattedHtml,
    faq: input.deliverables.faq,
  },
  null,
  1
).slice(0, 14000)}

AUDIT THESE CHECKS (use exactly these ids, one entry each):
- language-ratio: does the copy match the target mix, and does Bangla read naturally (not machine translated)?
- factual-accuracy: are all stated specs/claims supported by the verified facts above? Flag invented numbers.
- seo-title: keyword-led, ≤65 chars, human, no spam.
- meta-description: 140–160 chars, benefit + proof + CTA.
- html-inline-styles: does every block tag carry an inline style? Any forbidden tags or markdown?
- structure: h2 + hook + benefits + specs + box + how-to + trust + CTA present and ordered.
- compliance: no false guarantees, medical claims, fake scarcity, competitor bashing, or invented warranty.
- bangla-fluency: spelling, particles, natural phrasing; flag awkward translations.
- completeness: are FAQ, tags, highlights, social fields fleshed out and usable?
- conversion: does the copy lead with buyer outcomes and handle objections?

Scoring: start at 100, subtract up to 12 per fail and 4 per warn. score is an integer 0–100.
notes: up to 6 concrete, actionable fixes (quote the offending phrase briefly).
summary: 2–3 sentences.

Return ONE JSON object matching the schema.`;

  return { system, user };
}

export interface RefinePromptInput {
  deliverables: Deliverables;
  request: GenerationRequestInputs;
  identity: ProductIdentity;
  research: ResearchBrief;
  instruction: string;
}

export function refinePrompt(input: RefinePromptInput): { system: string; user: string } {
  const targets = ratioTargets(input.request.languageMix);
  const system = `You are the lead e-commerce copywriter for "${input.request.brand}". You revise an existing bilingual product listing according to a specific instruction while preserving every factual constraint and the exact HTML inline-style recipe.`;

  const user = `TASK: REFINE_LISTING

INSTRUCTION FROM THE STORE OWNER:
"${input.instruction}"

CURRENT LISTING (JSON):
${JSON.stringify(input.deliverables).slice(0, 16000)}

FACTUAL CONSTRAINTS (never add specs/claims outside these):
${[
  ...input.identity.specs.map((spec) => `${spec.label}: ${spec.value}`),
  ...input.research.commonSpecs.map((spec) => `${spec.label}: ${spec.value}`),
].join("; ") || "none — keep existing facts only"}

STYLE: ${toneInstruction(input.request.tone)} ${lengthInstruction(input.request.length)} ${mixInstruction(input.request.languageMix)} Ratio target: ${targets.bangla}/${targets.english}.
Seller notes/offers: ${input.request.notes || "none"}

RULES
- Apply the instruction intelligently: if it asks for a shorter description, shorten the HTML and plainText; if it asks for more urgency, adjust tone across all fields; if it asks about a specific field, keep everything else unchanged.
- Keep the h2 equal to seoTitle, keep every block tag's inline style, keep valid HTML only (no markdown), keep the same overall section structure.
- Update dependent fields so the listing stays internally consistent (title, meta, slug, plainText, highlights).
- Never invent specs or guarantees.

${htmlRecipe.replace("{BRAND}", input.request.brand)}

Return the COMPLETE updated deliverables JSON object matching the schema. No commentary.`;

  return { system, user };
}
