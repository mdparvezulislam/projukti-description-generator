import type {
  Deliverables,
  DescriptionLayout,
  GenerationRequestInputs,
  LanguageMix,
  LengthMode,
  ProductIdentity,
  ResearchBrief,
  Tone,
} from "../types";
import { getLayoutMeta, layoutPromptRecipe } from "../lib/layouts";

const MIX_INSTRUCTION: Record<LanguageMix, string> = {
  "60-40":
    "Target mix: ABOUT 60% Bangla (বাংলা) and 40% English, measured by letters. Write the storytelling, sensory/lifestyle outcomes, benefits and ordering reassurance in fluent Bangla; keep model numbers, technical specifications, feature headlines, units and section headers in crisp English.",
  "70-30":
    "Target mix: ABOUT 70% Bangla and 30% English, measured by letters. Mostly fluent Bangla with English reserved for model numbers, specification values, units and technical terms.",
  "50-50":
    "Target mix: ABOUT 50% Bangla and 50% English, measured by letters. Balance English feature titles and exact specification lines with natural Bangla explanations and daily use cases.",
  bangla:
    "Language: 100% Bangla (বাংলা) body copy. Model numbers, brand names, units (W, V, mAh, USB) and technical terms may stay in English where a Bangladeshi shopper naturally expects them.",
  english:
    "Language: 100% English, written for a Bangladeshi and global e-commerce audience without Bangla script. Keep the copy polished, concrete, scannable and authoritative.",
};

const LENGTH_INSTRUCTION: Record<LengthMode, string> = {
  concise:
    "Length: concise. The main description body should be roughly 240–340 words. Keep every required section present, crisp and scannable without filler.",
  standard:
    "Length: standard professional listing. The main description body should be roughly 420–620 words. Include substantive 2-sentence Key Features, complete verified specifications, Benefits & Usability, Why Choose This Product, and Packaging Content.",
  detailed:
    "Length: comprehensive flagship listing. The main description body should be roughly 680–950 words. Provide deep 2–3 sentence Key Features, exhaustive verified specifications, real-life room/daily scenarios, Benefits & Usability, Why Choose This Product, Packaging Content, and practical usage guidance.",
};

const TONE_INSTRUCTION: Record<Tone, string> = {
  persuasive:
    "Tone: persuasion-first e-commerce editorial. Paint a clear picture of how the product elevates the buyer's space or daily routine, then back every benefit with real specifications. Specific, vivid, zero empty hype.",
  professional:
    "Tone: authoritative, clean and trustworthy, like a flagship marketplace product page. Calm, precise, specification-backed, no slang.",
  friendly:
    "Tone: warm, welcoming and conversational, like a knowledgeable specialist helping a customer pick the right item. Clear, natural phrasing.",
  luxury:
    "Tone: refined, sensory and design-conscious. Highlight materials, form factor, ambiance and craftsmanship using verified attributes only.",
  urgency:
    "Tone: high-converting offer-led copy, but 100% honest. Emphasise immediate utility, gifting value and fast doorstep inspection without fake countdowns.",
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
  const system = `You are a senior e-commerce product data specialist for a Bangladeshi online store. You inspect supplier text, product photos and product-page excerpts and return 100% real, verifiable product identity and specification data. You NEVER guess or invent specifications: if a dimension, wattage, voltage, material or battery capacity is not explicitly stated or clearly visible, omit it from specs and note it in uncertainties so the live Google Search stage can verify it.`;

  const user = `TASK: ANALYZE_PRODUCT

Store brand: ${input.brand}
Hint category: ${input.category || "unknown"}
Image attached: ${input.hasImage ? "yes — inspect every visible detail, label, port, material, shape and accessory" : "no"}
${input.pageTitle ? `Product page title: ${input.pageTitle}` : ""}
${input.pagePrice ? `Product page price hint: ${input.pagePrice}` : ""}

SUPPLIER / USER TEXT:
"""
${input.productContent || "(none provided — rely on the image and page excerpt)"}
"""

${input.pageExcerpt ? `PRODUCT PAGE EXCERPT:\n"""\n${input.pageExcerpt.slice(0, 4500)}\n"""` : ""}

INSTRUCTIONS
1. Identify the product: exact searchable English product name, manufacturer brand (only if confirmed), model code, category and subcategory.
2. vision: if an image is attached, list concrete visible attributes in visualNotes (exact shape/form factor, materials like wood/acrylic/aluminium/ABS, colour, light/display effect, buttons, ports, remote/cables visible, retail box text). Describe only what is genuinely visible.
3. specs: extract ALL confirmed specifications (up to 16 items). Capture Material, Size / Dimensions, Weight, Power Output, Voltage, Power Source, Battery, Lighting / Operating Modes, Control Method, Remote / Wireless Range, Connectivity, Capacity, Compatibility — ONLY if stated or visible. Keep labels clean in English.
4. boxItems: list confirmed package/box contents in "1 x [Item]" format ONLY if stated in text/page or visible in the image; otherwise [].
5. uncertainties: list 1–5 important specifications that Google Search should verify next (e.g., exact dimensions, wattage/voltage, material, control range, exact box contents).
6. searchQueries: 4–6 targeted search queries to find 100% real product specifications online:
   - Exact product/model + "specifications" "dimensions"
   - Exact product/model + "Material" "Package Contents" OR "What's in the box"
   - Exact product + "Price in Bangladesh"
   - Category/model search in Bangla (বাংলায়)
7. confidence: 0–1 for the product identification.
8. detectedFrom: "image", "text", "both" or "url".

Return ONE JSON object matching the schema. No markdown, no commentary.`;

  return { system, user };
}

export interface ResearchPromptInput {
  identity: ProductIdentity;
  brand: string;
  extraQueries?: string;
}

export function researchPrompt(input: ResearchPromptInput): { system: string; user: string } {
  const system = `You are a meticulous e-commerce product verification and market research agent with live Google Search access. Your #1 mandate is 100% REAL PRODUCT DATA: cross-check manufacturer pages, global retail listings, and Bangladeshi e-commerce stores to gather verified specifications, physical dimensions, materials, power/voltage/battery ratings, operating modes, control methods, and exact box contents. Never fabricate or guess numbers, certifications, or prices.`;

  const specs = input.identity.specs
    .map((spec) => `- ${spec.label}: ${spec.value}`)
    .join("\n");

  const uncertainties = input.identity.uncertainties.length
    ? input.identity.uncertainties.map((u) => `- ${u}`).join("\n")
    : "- Verify full physical dimensions, materials, power/connectivity specs, and standard retail box contents";

  const user = `TASK: MARKET_RESEARCH

PRODUCT: ${input.identity.productName}
BRAND/MODEL: ${input.identity.brand || "unknown"} ${input.identity.model || ""}
CATEGORY: ${input.identity.category}${input.identity.subcategory ? ` / ${input.identity.subcategory}` : ""}
VISUAL NOTES: ${input.identity.visualNotes.join("; ") || "none"}
ALREADY CONFIRMED SPECS:
${specs || "- none confirmed yet"}
CONFIRMED BOX ITEMS SO FAR: ${(input.identity.boxItems || []).join(", ") || "none yet"}

SPECS TO VERIFY VIA GOOGLE SEARCH:
${uncertainties}

SUGGESTED QUERIES (run multiple live Google searches to cross-verify):
${input.identity.searchQueries.map((query) => `- ${query}`).join("\n")}
${input.extraQueries ? `- ${input.extraQueries}` : ""}

RESEARCH GOALS (100% REAL DATA ONLY)
1. Cross-check real listings across manufacturer pages, global marketplaces and Bangladeshi online stores (e.g., StarTech, Daraz, Pickaboo, Gadget & Gear, Othoba, specialist BD shops).
2. commonSpecs: collect up to 18 REAL, consistently published specifications for this exact product (e.g., Material, Size / Dimensions, Weight, Power Output, Voltage, Power Source, Battery Capacity, Modes / Settings, Control Method, Remote / Wireless Range, Projection / Display Type, Connectivity, Compatibility). Include ONLY specs supported by real sources!
3. verifiedBoxContents: list the exact standard retail packaging contents in "1 x [Item]" format (e.g., "1 x Crystal Water Wave Lamp", "1 x USB Power Cable", "1 x Remote Control") ONLY when confirmed by sources; otherwise [].
4. keywords: 8–14 real search keywords shoppers use (exact product name, "[product] price in bangladesh", feature keywords, Bangla search phrases, comparison/intent terms).
5. priceHintBDT: realistic Bangladesh market price band in BDT if supported by BD sources (e.g., "৳950 – ৳1,350"), otherwise "".
6. competitorTitles: 3–6 real-world marketplace title structures observed (e.g., "[Product Name] Price in Bangladesh").
7. buyerQuestions: 5–8 genuine pre-purchase questions buyers ask about setup, power/charging, size, remote/controls, compatibility, delivery and box contents.
8. claimsToAvoid: risky, exaggerated or conflicting supplier claims to avoid (e.g., waterproof when not IP-rated, built-in battery if USB-powered only, medical claims, "100% original" without authorization).
9. verifiedFacts: 8–14 concise, source-backed factual statements covering build, technology, real-world use cases, specifications and box contents.
10. marketInsights: 4–6 actionable positioning insights (what buyers value most, ideal rooms/occasions/gifting angles, details competitors leave vague).
11. summary: 3–4 dense, factual sentences briefing the copywriter on the product's verified specs, standout features and buyer appeal.

STRICT DATA INTEGRITY: Never invent numbers, dimensions, wattages, voltages or accessories. Leaving a field empty is always better than guessing.

Return ONE JSON object matching the schema. No markdown, no commentary.`;

  return { system, user };
}

export interface DeepReadInput {
  identity: ProductIdentity;
  pages: Array<{ url: string; title: string; text: string }>;
}

export function deepReadPrompt(input: DeepReadInput): { system: string; user: string } {
  const system = `You are a strict technical specification extractor. You read raw excerpts from real product pages and extract ONLY facts, specifications and box contents explicitly written on those pages. You never guess or extrapolate.`;

  const pages = input.pages
    .map(
      (page, index) =>
        `--- SOURCE ${index + 1}: ${page.title || page.url} (${page.url}) ---\n${page.text.slice(0, 6500)}`
    )
    .join("\n\n");

  const user = `TASK: DEEP_READ_SOURCES

PRODUCT: ${input.identity.productName} ${input.identity.model || ""}

EXCERPTS:
${pages}

Extract strictly from the excerpts above:
- facts: up to 16 explicit factual statements (materials, dimensions, wattage/voltage, light/audio/operating modes, control method, range, use cases, compatibility).
- specs: up to 18 explicit label/value pairs (e.g., Material, Size, Power Output, Voltage, Power Source, Modes, Control Method, Remote Range, Weight, Connectivity).
- boxContents: explicit "What's in the box / Package Contents" items formatted as "1 x [Item]" (max 10). Empty [] if not stated.
- priceNotes: explicit price or currency notes (max 4).
- buyerQuestions: real buyer questions answered or raised on these pages (max 6).
- warnings: contradictions between sources or exaggerated claims to avoid (max 5).

Do not infer. Ignore site navigation or unrelated cross-sell widgets.
Return ONE JSON object matching the schema.`;

  return { system, user };
}

export interface WritePromptInput {
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
  deepFacts?: string[];
}

export function writePrompt(input: WritePromptInput): { system: string; user: string } {
  const { identity, research, request } = input;
  const layout: DescriptionLayout = request.layoutStyle || "editorial-pro";
  const layoutMeta = getLayoutMeta(layout);
  const targets = ratioTargets(request.languageMix);

  const mergedSpecsMap = new Map<string, { label: string; value: string }>();
  for (const spec of [...identity.specs, ...research.commonSpecs]) {
    const key = spec.label.trim().toLowerCase();
    if (key && spec.value.trim() && !mergedSpecsMap.has(key)) {
      mergedSpecsMap.set(key, { label: spec.label.trim(), value: spec.value.trim() });
    }
  }
  const verifiedSpecs = Array.from(mergedSpecsMap.values()).slice(0, 18);

  const facts = [
    ...verifiedSpecs.map((spec) => `${spec.label}: ${spec.value}`),
    ...(input.deepFacts || []),
    ...research.verifiedFacts,
  ].filter(Boolean);
  const uniqueFacts = Array.from(new Set(facts)).slice(0, 30);

  const confirmedBox = Array.from(
    new Set([...(identity.boxItems || []), ...(research.verifiedBoxContents || [])].filter(Boolean))
  ).slice(0, 10);

  const requestedKeywords = (request.keywordsInclude || "")
    .split(/[,;]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  const keywords = Array.from(
    new Set([...research.keywords.map((keyword) => keyword.keyword), ...requestedKeywords])
  )
    .filter(Boolean)
    .slice(0, 18);

  const recipe = layoutPromptRecipe(layout, request.brand, identity.productName, request.languageMix);

  const system = `You are the Principal E-Commerce Product Copywriter for "${request.brand}", crafting agency-grade, high-converting storefront product descriptions for Bangladesh and global marketplaces (Shopify, WooCommerce, Daraz, WordPress and Facebook Commerce).

100% REAL PRODUCT DATA MANDATE:
- Every technical specification, measurement, material, power rating, voltage, battery capacity, range, mode count and package item you write MUST come strictly from the VERIFIED SPECIFICATIONS, VERIFIED FACTS, CONFIRMED BOX CONTENTS, or USER INPUT provided below.
- NEVER invent dimensions, wattages, voltages, certifications, warranty durations, or extra accessories. If a number was not verified, describe the real functional benefit cleanly without fabricating a number.
- Include ALL relevant verified specifications so shoppers get a genuinely complete, authoritative product page.

100% ORIGINAL EDITORIAL CRAFT:
- Compose fresh, vivid, professional copy in your own words. Never copy-paste sentences from competitor stores or mention rival seller names.`;

  const user = `TASK: WRITE_LISTING

STORE: ${request.brand} (Bangladesh e-commerce, Cash on Delivery & parcel check culture, mobile + desktop shoppers)
SELECTED DESIGN LAYOUT: ${layoutMeta.label} (${layout}) — ${layoutMeta.hint}
PRODUCT: ${identity.productName}
MANUFACTURER / MODEL: ${identity.brand || "—"} ${identity.model || ""}
CATEGORY: ${identity.category}${identity.subcategory ? ` / ${identity.subcategory}` : ""}
INPUT SOURCE: ${identity.detectedFrom}
VISUAL OBSERVATIONS: ${identity.visualNotes.join("; ") || "none"}
ORIGINAL USER / SUPPLIER INPUT: ${request.productContent.slice(0, 2000) || "none"}

VERIFIED SPECIFICATIONS (use ALL applicable ones accurately — never invent unverified numbers):
${verifiedSpecs.length ? verifiedSpecs.map((s) => `- ${s.label}: ${s.value}`).join("\n") : "- None confirmed numerically — focus on confirmed functional attributes only"}

VERIFIED RESEARCH FACTS:
${uniqueFacts.length ? uniqueFacts.map((fact) => `- ${fact}`).join("\n") : "- Rely strictly on the user input above"}

CONFIRMED BOX / PACKAGING CONTENTS:
${confirmedBox.length ? confirmedBox.map((item) => `- ${item}`).join("\n") : `- 1 x ${identity.productName} (only add accessories/cables/remotes if confirmed in facts or user input above)`}

MARKET & SEO INTELLIGENCE
Research summary: ${research.summary || "Write from verified product details"}
BDT market price anchor (for context only — do NOT print a price unless seller notes ask): ${research.priceHintBDT || "—"}
High-intent search keywords to weave in naturally: ${keywords.join(", ") || identity.productName}
Buyer priorities & use cases: ${research.marketInsights.join(" | ") || "—"}
Observed marketplace title patterns: ${research.competitorTitles.slice(0, 5).join(" | ") || "—"}
Real buyer questions to answer in FAQ: ${research.buyerQuestions.join(" | ") || "—"}
Claims to strictly avoid: ${research.claimsToAvoid.join(" | ") || "unverified 100% original/authentic claims, invented warranties, medical claims"}
Seller notes / verified store offers: ${request.notes || "none"}

STYLE & LANGUAGE TARGETS
${toneInstruction(request.tone)}
${lengthInstruction(request.length)}
${mixInstruction(request.languageMix)}
Target letter ratio: ~${targets.bangla}% Bangla / ~${targets.english}% English (measured across plainText + HTML body).
${request.languageMix === "english" ? "Write 100% fluent, polished English throughout." : request.languageMix === "bangla" ? "Write natural, everyday Bangladeshi Bangla prose throughout." : "Blend natural Bangladeshi Bangla narrative with crisp English feature titles, technical terms and specification values."}

REQUIRED STRUCTURED DELIVERABLES (populate EVERY field with rich, complete, real data)
- seoTitle: High-intent, human-readable product title (30–68 chars). For "${layout === "editorial-pro" ? "BD Marketplace Pro, include 'Price in Bangladesh' if it fits naturally under 68 chars, or exact model + primary keyword" : "this layout, lead with exact product name + model + core value/keyword"}". No ALL CAPS, no spam.
- shortTitle: Clean 20–42 char title for mobile product cards.
- slug: Lowercase hyphenated Latin URL slug.
- metaTitle: Max 60 chars, search-optimised.
- metaDescription: 135–158 chars combining core product benefit + key verified spec + Cash on Delivery across Bangladesh CTA.
- tagline: Crisp 1-line value hook (max 110 chars).
- overview: 2–3 polished opening sentences introducing the product, its design/technology, and how it transforms the buyer's room, routine or task.
- keyFeatures: 6–7 rich, distinct { title, detail } objects! Each "title" is a sharp 2–5 word feature name (e.g., "Dynamic 3D Water Wave Effect", "Elegant Crystal Lamp Design", "Remote Control Convenience"), and each "detail" is 2 substantive sentences explaining the real feature mechanics, visual/functional impact, and real-world scenarios (home, work, parties, relaxation, gifting).
- specs: 8–16 verified { label, value } specification rows covering all confirmed real attributes (Material, Size/Dimensions, Power Output, Voltage, Power Source/Battery, Modes, Control Method, Range, Connectivity, etc.).
- bullets: 5–6 crisp "Benefits & Usability" statements highlighting everyday convenience, sensory/functional value, setup ease, and multi-occasion usability.
- whyChoose: 4–5 compelling "Why Choose This Product" bullets highlighting how it combines aesthetics and function, energy/safety advantages, ease of use, and gift/value appeal.
- packageContents: Exact box contents formatted cleanly as "1 x [Item Name]" (only include items confirmed in the facts/input!).
- howToUse: 3–5 clear, practical setup and usage steps.
- highlights: 4–6 scannable 2–5 word highlight chips.
- focusKeywords: 4–6 high-intent SEO phrases.
- tags: 7–12 commerce tags.
- faq: 4–6 helpful Q&A pairs answering genuine buyer questions (setup, power/charging, dimensions, box contents, Cash on Delivery).
- imageAltText: Descriptive 75–120 char English alt text.
- social: Ready-to-post captions for facebook, instagram (with 8–12 relevant hashtags), and whatsapp.

DESCRIPTION HTML & PLAIN TEXT
${recipe}
- The <h2> MUST match seoTitle.
- Mention "${request.brand}" naturally at least once (e.g., in the closing ordering/delivery assurance).
- Do NOT put FAQs inside formattedHtml — FAQs belong in the faq array.
- plainText MUST contain the complete structured product description (Title, Overview, Key Features, Specifications of ${identity.productName}, Benefits & Usability, Why Choose This Product, Packaging Content, How to Use, and ${request.brand} ordering assurance) formatted cleanly with line breaks so merchants can paste it directly into plain-text marketplaces or social shops.
- Rules: NO <html>, <head>, <body>, <style>, <script>, CSS classes, markdown (** or ##), or placeholders ([Product], TBD, N/A).

Return ONE valid JSON object matching the schema. No markdown fences, no commentary.`;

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
  const layoutMeta = getLayoutMeta(input.request.layoutStyle);
  const allSpecs = [...input.identity.specs, ...input.research.commonSpecs]
    .map((spec) => `${spec.label}: ${spec.value}`)
    .join("; ");

  const system = `You are a strict e-commerce product quality auditor. You verify 100% factual accuracy against verified research, check layout completeness, language fluency, SEO precision and marketplace compliance.`;

  const user = `TASK: QUALITY_REVIEW

TARGET RATIO: ${targets.bangla}% Bangla / ${targets.english}% English
REQUESTED LAYOUT: ${layoutMeta.label} (${input.request.layoutStyle || "editorial-pro"})
STORE: ${input.request.brand}
PRODUCT: ${input.identity.productName}
VERIFIED SPECS & FACTS: ${allSpecs || "none"}; ${input.research.verifiedFacts.slice(0, 10).join("; ")}
RESEARCH CONSTRAINTS: avoid ${input.research.claimsToAvoid.join("; ") || "unverifiable claims"}

LISTING TO REVIEW (JSON):
${JSON.stringify(
  {
    seoTitle: input.deliverables.seoTitle,
    metaDescription: input.deliverables.metaDescription,
    overview: input.deliverables.overview,
    keyFeatures: input.deliverables.keyFeatures,
    specs: input.deliverables.specs,
    bullets: input.deliverables.bullets,
    whyChoose: input.deliverables.whyChoose,
    packageContents: input.deliverables.packageContents,
    plainText: input.deliverables.plainText,
    formattedHtml: input.deliverables.formattedHtml,
    faq: input.deliverables.faq,
  },
  null,
  1
).slice(0, 15000)}

AUDIT THESE CHECKS (use exactly these ids, one entry each):
- language-ratio: does the copy match the target language mix and read naturally?
- factual-accuracy: are ALL stated specs, numbers, dimensions, materials and box contents backed by the verified facts above? Flag any invented number!
- seo-title: keyword-led, ≤68 chars, human, high-intent.
- meta-description: 125–160 chars, benefit + spec proof + CTA.
- html-inline-styles: does every HTML block tag carry inline CSS with zero markdown or forbidden tags?
- structure: are Title, Overview, Key Features, Specifications, Benefits & Usability, Why Choose, and Packaging Content present and well-structured for ${layoutMeta.label}?
- compliance: no false 100% original claims, medical claims, fake scarcity, or invented warranty.
- bangla-fluency: natural phrasing and clean terminology (or crisp English when English-only is selected).
- completeness: are Key Features, Specs, Benefits, Why Choose, Packaging Content, FAQ and Social captions rich and complete?
- conversion: does the copy clearly communicate everyday value, use cases and buyer confidence?

Scoring: start at 100, subtract up to 12 per fail and 4 per warn. score is an integer 0–100.
notes: up to 5 concrete fixes if anything needs attention.
summary: 2–3 concise sentences.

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
  const layout: DescriptionLayout = input.request.layoutStyle || "editorial-pro";
  const targets = ratioTargets(input.request.languageMix);
  const recipe = layoutPromptRecipe(layout, input.request.brand, input.identity.productName, input.request.languageMix);

  const system = `You are the Principal E-Commerce Copywriter for "${input.request.brand}". You revise an existing product listing according to the merchant's instruction while strictly preserving 100% factual accuracy (never inventing specs) and maintaining clean inline-styled HTML.`;

  const user = `TASK: REFINE_LISTING

INSTRUCTION FROM THE MERCHANT:
"${input.instruction}"

CURRENT LISTING (JSON):
${JSON.stringify(input.deliverables).slice(0, 16000)}

FACTUAL CONSTRAINTS (100% real data — never invent specs/numbers outside these):
${[
  ...input.identity.specs.map((spec) => `${spec.label}: ${spec.value}`),
  ...input.research.commonSpecs.map((spec) => `${spec.label}: ${spec.value}`),
  ...input.research.verifiedFacts,
].join("; ") || "keep existing verified facts only"}

STYLE: ${toneInstruction(input.request.tone)} ${lengthInstruction(input.request.length)} ${mixInstruction(input.request.languageMix)} Ratio target: ${targets.bangla}/${targets.english}.
Seller notes/offers: ${input.request.notes || "none"}

RULES
- Apply the instruction thoroughly across formattedHtml, plainText, keyFeatures, overview, bullets, whyChoose and any affected SEO/FAQ fields so the entire deliverable stays consistent.
- If the instruction asks for a specific layout style, follow that layout; otherwise follow the active layout recipe below.
- Keep <h2> equal to seoTitle, keep inline styles on every HTML tag, output zero markdown, and never invent specifications or warranties.

${recipe}

Return the COMPLETE updated deliverables JSON object matching the schema. No commentary.`;

  return { system, user };
}
