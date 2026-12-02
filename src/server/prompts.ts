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
import { getLayoutMeta } from "../lib/layouts";
import { dedupePackageContents, dedupeSpecs } from "./lib/dedupe";

const MIX_INSTRUCTION: Record<LanguageMix, string> = {
  "60-40": `LANGUAGE MIX: 60% BANGLA (বাংলা লিপি) + 40% ENGLISH — STRICT FIELD CONTRACT:
- MUST BE WRITTEN IN FLUENT BANGLA SCRIPT (বাংলা অক্ষরে): tagline, overview, EVERY keyFeatures[].detail, EVERY item in bullets, EVERY item in whyChoose, EVERY item in howToUse, closingCta, EVERY faq question & answer, social.facebook, and social.whatsapp!
- Inside those Bangla sentences, weave in crisp English model codes, units (mAh, W, V, USB, inch), and natural English product terms (e.g., "reading mode", "touch control", "power bank", "Cash on Delivery").
- MUST BE IN CRISP ENGLISH: seoTitle, shortTitle, slug, metaTitle, metaDescription, highlights, EVERY keyFeatures[].title (2–5 word English title), EVERY specs[].label & specs[].value, packageContents ("1 x ..."), and imageAltText.
- FORBIDDEN: NEVER write full English sentences inside overview, keyFeatures[].detail, bullets, whyChoose, or howToUse!`,

  "70-30": `LANGUAGE MIX: 70% BANGLA (বাংলা লিপি) + 30% ENGLISH — STRICT FIELD CONTRACT:
- MUST BE WRITTEN IN RICH, NATURAL BANGLA SCRIPT (বাংলা অক্ষরে — যেমন: "আপনার পড়ার টেবিলকে গুছিয়ে রাখতে এবং চোখের আরামদায়ক আলোর জন্য এই ল্যাম্পটি অসাধারণ..."): tagline, overview, EVERY keyFeatures[].detail, EVERY item in bullets, EVERY item in whyChoose, EVERY item in howToUse, closingCta, EVERY faq question & answer, social.facebook, and social.whatsapp!
- Keep ONLY brand/model numbers, exact units (2400mAh, 2.4W, <36V, USB), and essential technical nouns in English inside those Bangla sentences so Bangla letters reach ~70%!
- MUST BE IN CRISP ENGLISH: seoTitle, shortTitle, slug, metaTitle, metaDescription, EVERY keyFeatures[].title (short 2–4 word English title), EVERY specs[].label & specs[].value, packageContents ("1 x ..."), and imageAltText.
- FORBIDDEN: NEVER write English sentences inside overview, keyFeatures[].detail, bullets, whyChoose, howToUse, or closingCta! Writing English prose in those fields is an immediate failure!`,

  "50-50": `LANGUAGE MIX: 50% BANGLA (বাংলা লিপি) + 50% ENGLISH — BALANCED BILINGUAL CONTRACT:
- seoTitle, shortTitle, slug, metaTitle, metaDescription, highlights, keyFeatures[].title, specs, packageContents, imageAltText: Write in crisp English.
- overview: Write Sentence 1 in crisp English, and Sentences 2–3 in fluent Bangla script (বাংলা অক্ষরে)!
- keyFeatures[].detail: Write Sentence 1 in crisp English, and Sentence 2 in fluent Bangla script (বাংলা অক্ষরে)!
- bullets, whyChoose, howToUse, closingCta, faq: Write in fluent Bangla script (বাংলা অক্ষরে) mixed naturally with English phrases so overall letters balance ~50% Bangla / ~50% English!`,

  bangla: `LANGUAGE MIX: 100% BANGLA (সম্পূর্ণ বাংলা লিপি) — STRICT MONOLINGUAL CONTRACT:
- EVERY text field (seoTitle, shortTitle, metaTitle, metaDescription, tagline, overview, highlights, keyFeatures[].title, keyFeatures[].detail, bullets, whyChoose, howToUse, closingCta, faq, social) MUST be written in fluent, natural Bangladeshi Bangla script (বাংলা অক্ষরে)!
- Only slug (Latin URL), imageAltText, model codes (e.g., YG-T031C), and standard measurement symbols (2400mAh, 3W, USB) stay in English characters.
- FORBIDDEN: Do NOT write English sentences anywhere in the description!`,

  english: `LANGUAGE MIX: 100% ENGLISH — STRICT MONOLINGUAL CONTRACT:
- EVERY single field (seoTitle, shortTitle, metaTitle, metaDescription, tagline, overview, highlights, keyFeatures, specs, bullets, whyChoose, packageContents, howToUse, closingCta, faq, imageAltText, social) MUST be written in 100% polished, fluent English!
- FORBIDDEN: ZERO Bangla script characters (ঀ–৿) anywhere in any field!`,
};

const LENGTH_INSTRUCTION: Record<LengthMode, string> = {
  concise:
    "LENGTH: CONCISE (~220–300 words total). Write a tight 2-sentence overview, 4–5 crisp keyFeatures (1–2 short sentences each), 4 bullets, 3 whyChoose items, and 3 howToUse steps. Zero fluff.",
  standard:
    "LENGTH: STANDARD (~380–520 words total). Write a vivid 2–3 sentence overview, 5–6 substantive keyFeatures (2 clear sentences each), 5 bullets, 4 whyChoose items, and 3–4 howToUse steps.",
  detailed:
    "LENGTH: DETAILED FLAGSHIP (~620–850 words total). Write a rich 3–4 sentence overview, 6–7 comprehensive keyFeatures (2–3 detailed, scenario-rich sentences each), 6 bullets, 5 whyChoose items, and 4–5 step-by-step howToUse instructions.",
};

const TONE_INSTRUCTION: Record<Tone, string> = {
  persuasive: `TONE: PERSUASIVE DIRECT-RESPONSE
- Voice: Lead overview with a relatable everyday buyer pain point (e.g., cluttered desk, sudden load-shedding, dull room) and immediately introduce how this product solves it.
- Feature style: Frame every keyFeatures[].detail around tangible buyer outcomes backed by exact specs.
- Closing CTA: Confident, benefit-driven call to order today with Cash on Delivery.`,

  professional: `TONE: PROFESSIONAL / OFFICIAL STOREFRONT
- Voice: Calm, authoritative, objective, specification-led executive copywriting (like an official brand or flagship electronics store).
- Punctuation & symbol rule: ZERO exclamation marks (!) and ZERO emojis in overview, keyFeatures, bullets, whyChoose, howToUse, and closingCta.
- Feature style: Precise engineering & functional clarity ("Equipped with...", "Engineered for..." / মানসম্মত, প্রাতিষ্ঠানিক ও তথ্যনির্ভর ভাষা).`,

  friendly: `TONE: FRIENDLY & CONVERSATIONAL
- Voice: Warm, helpful, second-person ("আপনি" / "you") style — like a trusted specialist explaining the product to a friend or neighbour.
- Feature style: Simple everyday words, relatable family/home/study/office moments, zero stiff corporate jargon.
- Closing CTA: Welcoming, reassuring invitation to order and check the product at the doorstep.`,

  luxury: `TONE: PREMIUM / LUXURY ATELIER
- Voice: Refined, sensory, design-conscious editorial prose highlighting materials, silhouette, finish, craftsmanship, and room ambiance (মার্জিত, প্রিমিয়াম ও নান্দনিক ভাষা).
- Punctuation & symbol rule: ZERO exclamation marks (!), ZERO discount/cheapness talk, ZERO emojis in body prose.
- Closing CTA: Poised, understated curation & doorstep delivery assurance.`,

  urgency: `TONE: HIGH-VELOCITY OFFER / ACTION-LED
- Voice: Energetic, punchy, fast-reading sentences emphasizing immediate daily utility, high shopper demand, and instant gift/home readiness (honest urgency only — never invent fake timers or fake discounts).
- Closing CTA: Direct, high-conversion prompt to lock in the order now with fast Cash on Delivery across Bangladesh.`,
};

const LAYOUT_COPY_INSTRUCTION: Record<DescriptionLayout, string> = {
  "editorial-pro":
    "LAYOUT VOICE (BD Marketplace Pro): Format seoTitle with 'Price in Bangladesh' (when English/bilingual and ≤68 chars). Write encyclopedic, marketplace-grade Key Features (feature headline + deep 2-sentence explanation), crisp 'Benefits & Usability' bullets, and distinct 'Why Choose This Product' value points.",
  "classic-bilingual":
    "LAYOUT VOICE (Classic Storefront): Write punchy storefront copy designed for callout headers — engaging hook overview, clear feature-to-benefit explanations, practical daily usability bullets, step-by-step usage, and reassuring Bangladeshi Cash-on-Delivery store trust.",
  "spec-datasheet":
    "LAYOUT VOICE (Technical Spec Matrix): Lead seoTitle with exact Brand + Model + core technical spec. Write an executive technical overview, exhaustive parameter-level specs, and architecture/performance-focused Key Features.",
  "story-landing":
    "LAYOUT VOICE (Conversion Story Funnel): Open overview with a vivid before-and-after everyday scenario, write outcome-first Standout Key Features, relatable lifestyle usability bullets, and a strong risk-free parcel-check Cash-on-Delivery closingCta.",
  "minimal-clean":
    "LAYOUT VOICE (Clean Boutique Editorial): Write calm, clutter-free, emoji-free editorial copy with crisp proportions, refined vocabulary, and zero promotional shouting.",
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

export function layoutCopyInstruction(layout?: DescriptionLayout): string {
  return LAYOUT_COPY_INSTRUCTION[layout || "editorial-pro"] || LAYOUT_COPY_INSTRUCTION["editorial-pro"];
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
  const system = `You are a senior e-commerce product data specialist. Inspect supplier text, product photos and page excerpts and return 100% real, consolidated, verifiable product identity and specification data.
CRITICAL MULTI-SOURCE CONSOLIDATION RULE:
- Merchants often paste 2–4 descriptions or spec tables from different supplier pages for ONE SINGLE PRODUCT (1 unit in stock — NOT 2 products or a bundle unless "Pack of 2 / Set of N / Combo" is explicitly stated).
- Merge duplicate or synonym specs (e.g., "Type" + "Product Type", "Battery" + "Battery Capacity" + "Battery Type", "Battery Backup" + "Working Time", "Control" + "Brightness Control", "Light Source: 23 LED Bulbs" + "Light Source: LED") into ONE clean, accurate row per attribute. If two sources give slightly different conditional ranges (e.g., "3–5 hours" and "up to 4–10 hours depending on brightness"), reconcile honestly (e.g., "Approx. 3–10 hours (depends on brightness level)").
- Strip copy-paste table headers glued to text (such as "Parameter Details", "Specification Value") and strip raw prefixes ("1*", "1×", "•") so every boxItems entry is formatted cleanly as "1 x [Item]" with ZERO duplicate lamp/product or cable entries.
- Never guess or invent unverified numbers: omit unconfirmed specs and list them in uncertainties.`;

  const user = `TASK: ANALYZE_PRODUCT

Store brand: ${input.brand}
Hint category: ${input.category || "unknown"}
Image attached: ${input.hasImage ? "yes — inspect visible shape, material, colour, labels, ports, controls and accessories" : "no"}
${input.pageTitle ? `Product page title: ${input.pageTitle}` : ""}
${input.pagePrice ? `Product page price hint: ${input.pagePrice}` : ""}

SUPPLIER / USER TEXT:
"""
${input.productContent || "(none provided — rely on image/page)"}
"""

${input.pageExcerpt ? `PRODUCT PAGE EXCERPT:\n"""\n${input.pageExcerpt.slice(0, 4000)}\n"""` : ""}

Return ONE JSON object:
1. productName (searchable English name), brand (only if confirmed), model, category, subcategory.
2. visualNotes: concrete visible attributes if image attached, else [].
3. specs: up to 16 confirmed {label, value} pairs (Material, Size / Dimensions, Weight, Power Output, Voltage, Power Source, Battery, Modes, Control Method, Range, Connectivity, Capacity, Colour) — ONLY confirmed facts.
4. boxItems: confirmed "1 x [Item]" box contents if stated/visible, else [].
5. uncertainties: 1–4 specs for Google Search to verify.
6. searchQueries: 4 targeted queries (exact model + "specifications", exact product + "package contents", exact product + "Price in Bangladesh", Bangla query).
7. confidence (0–1) and detectedFrom ("image" | "text" | "both" | "url").`;

  return { system, user };
}

export interface ResearchPromptInput {
  identity: ProductIdentity;
  brand: string;
  extraQueries?: string;
}

export function researchPrompt(input: ResearchPromptInput): { system: string; user: string } {
  const system = `You are a fast, meticulous e-commerce specification verification agent with live Google Search access. Cross-check manufacturer pages, global marketplaces and Bangladeshi online shops to return 100% real, published specifications and retail box contents. Never fabricate numbers or prices. Output ONLY valid JSON.`;

  const specs = input.identity.specs
    .map((spec) => `- ${spec.label}: ${spec.value}`)
    .join("\n");

  const uncertainties = input.identity.uncertainties.length
    ? input.identity.uncertainties.map((u) => `- ${u}`).join("\n")
    : "- Verify physical dimensions, material, power/battery ratings, modes, control method, and box contents";

  const user = `TASK: MARKET_RESEARCH

PRODUCT: ${input.identity.productName}
BRAND/MODEL: ${input.identity.brand || "unknown"} ${input.identity.model || ""}
CATEGORY: ${input.identity.category}${input.identity.subcategory ? ` / ${input.identity.subcategory}` : ""}
VISUAL NOTES: ${input.identity.visualNotes.join("; ") || "none"}
KNOWN SPECS:
${specs || "- none yet"}
KNOWN BOX ITEMS: ${(input.identity.boxItems || []).join(", ") || "none yet"}

VERIFY VIA GOOGLE SEARCH:
${uncertainties}

SEARCH QUERIES TO RUN:
${input.identity.searchQueries.map((query) => `- ${query}`).join("\n")}
${input.extraQueries ? `- ${input.extraQueries}` : ""}

Return ONLY ONE valid JSON object with these EXACT keys (no markdown fences, no prose before or after):
{
  "summary": "3 factual sentences covering verified specs, standout features and buyer use cases",
  "marketInsights": ["4-5 short insights on what buyers care about and ideal use cases"],
  "competitorTitles": ["3-5 real marketplace title patterns observed"],
  "keywords": [{"keyword": "search phrase", "intent": "primary"}],
  "priceHintBDT": "৳... – ৳... if verified on BD stores, else \"\"",
  "commonSpecs": [{"label": "Material", "value": "..."}, {"label": "Battery / Power", "value": "..."}],
  "verifiedBoxContents": ["1 x Main Product", "1 x Confirmed Cable/Accessory"],
  "buyerQuestions": ["4-6 genuine buyer questions about backup/power, size, controls, box contents, COD"],
  "claimsToAvoid": ["risky or unverified claims to avoid"],
  "verifiedFacts": ["8-12 short source-verified factual statements"]
}
Rules: Include up to 16 real published specs in commonSpecs. Never guess unverified numbers; use [] or "" when unknown.`;

  return { system, user };
}

export interface DeepReadInput {
  identity: ProductIdentity;
  pages: Array<{ url: string; title: string; text: string }>;
}

export function deepReadPrompt(input: DeepReadInput): { system: string; user: string } {
  const system = `You are a strict technical specification extractor. Extract ONLY facts, specifications and box contents explicitly written in the page excerpts. Never guess.`;

  const pages = input.pages
    .map(
      (page, index) =>
        `--- SOURCE ${index + 1}: ${page.title || page.url} (${page.url}) ---\n${page.text.slice(0, 5500)}`
    )
    .join("\n\n");

  const user = `TASK: DEEP_READ_SOURCES

PRODUCT: ${input.identity.productName} ${input.identity.model || ""}

EXCERPTS:
${pages}

Extract strictly from the excerpts:
- facts: up to 14 explicit factual statements.
- specs: up to 16 explicit {label, value} pairs.
- boxContents: explicit "1 x [Item]" package contents (max 8), or [].
- priceNotes: explicit price notes (max 4).
- buyerQuestions: questions answered on these pages (max 5).
- warnings: contradictions or exaggerated claims (max 4).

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

  const verifiedSpecs = dedupeSpecs([...identity.specs, ...research.commonSpecs], 16);

  const facts = [
    ...verifiedSpecs.map((spec) => `${spec.label}: ${spec.value}`),
    ...(input.deepFacts || []),
    ...research.verifiedFacts,
  ].filter(Boolean);
  const uniqueFacts = Array.from(new Set(facts)).slice(0, 26);

  const confirmedBox = dedupePackageContents(
    [...(identity.boxItems || []), ...(research.verifiedBoxContents || [])].filter(Boolean),
    identity.productName,
    identity.model,
    request.productContent
  );

  const requestedKeywords = (request.keywordsInclude || "")
    .split(/[,;]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  const keywords = Array.from(
    new Set([...research.keywords.map((keyword) => keyword.keyword), ...requestedKeywords])
  )
    .filter(Boolean)
    .slice(0, 16);

  const langRule = mixInstruction(request.languageMix);
  const toneRule = toneInstruction(request.tone);
  const lenRule = lengthInstruction(request.length);
  const layoutRule = layoutCopyInstruction(layout);

  const system = `You are the Principal E-Commerce Product Copywriter for "${request.brand}".
You MUST obey FOUR NON-NEGOTIABLE LAWS on every generation:
1. 100% REAL VERIFIED DATA (ZERO FAKE DATA): Only state numbers, dimensions, materials, wattages, voltages, battery capacities, modes, ranges, and box items confirmed in VERIFIED SPECIFICATIONS, VERIFIED FACTS, CONFIRMED PACKAGING, or USER INPUT. Never invent specs, prices, or warranties.
2. MULTI-SOURCE CONSOLIDATION & ZERO DUPLICATION: Even when USER INPUT pastes 2–4 descriptions/tables of the same item, it represents ONE single unit (stock = 1) unless a multi-pack is explicitly named. Never list the main product or USB cable twice in packageContents, never write "1 x 1* ...", never leak table headers like "Parameter Details", never emit duplicate/synonym spec rows, and never repeat the same sentences across keyFeatures, bullets, and whyChoose.
3. EXACT LANGUAGE SCRIPT OBEDIENCE: Target ratio is ${targets.bangla}% Bangla (বাংলা লিপি) / ${targets.english}% English. Follow the field-by-field script contract strictly — NEVER output English sentences in fields assigned to বাংলা লিপি, and NEVER output বাংলা in 100% English mode!
4. DISTINCT TONE & LAYOUT VOICE: Match the requested "${request.tone}" tone and "${layoutMeta.label}" layout voice unmistakably.`;

  const isBanglaProse = request.languageMix !== "english";
  const featureExample =
    request.languageMix === "english"
      ? `Example item: { "title": "Stepless Touch Dimming", "detail": "Adjust brightness smoothly via a long press on the touch-sensitive panel. Transition effortlessly from focused study lighting to a gentle bedside glow." }`
      : request.languageMix === "50-50"
        ? `Example item: { "title": "Stepless Touch Dimming", "detail": "Adjust brightness smoothly with a simple long press on the touch sensor. পড়ার টেবিলের উজ্জ্বল আলো থেকে শুরু করে রাতের মৃদু নাইট-লাইটে সহজেই পরিবর্তন করা যায়।" }`
        : request.languageMix === "bangla"
          ? `Example item: { "title": "টাচ কন্ট্রোল ডিমিং সুবিধা", "detail": "টাচ সেন্সরে আলতোভাবে চাপ দিয়ে আলোর উজ্জ্বলতা আপনার পছন্দমতো কমানো বা বাড়ানো যায়। রাতের পড়াশোনা কিংবা হালকা নাইট-লাইট হিসেবে এটি চোখের জন্য দারুণ আরামদায়ক।" }`
          : `Example item: { "title": "Stepless Touch Dimming", "detail": "টাচ-সেন্সিটিভ প্যানেলে লং-প্রেস করে আলোর brightness নিজের পছন্দমতো সহজেই কমবেশি করা যায়। রাতের পড়াশোনা, অফিসের কাজ কিংবা হালকা night light হিসেবে এটি চোখের জন্য দারুণ আরামদায়ক।" }`;

  const user = `TASK: WRITE_LISTING

STORE: ${request.brand} (Bangladesh e-commerce · Cash on Delivery & doorstep parcel inspection)
LAYOUT: ${layoutMeta.label} (${layout})
TONE: ${request.tone.toUpperCase()}
LENGTH: ${request.length.toUpperCase()}
LANGUAGE MIX: ${request.languageMix.toUpperCase()} (~${targets.bangla}% Bangla / ~${targets.english}% English)

PRODUCT: ${identity.productName}
BRAND / MODEL: ${identity.brand || "—"} ${identity.model || ""}
CATEGORY: ${identity.category}${identity.subcategory ? ` / ${identity.subcategory}` : ""}
VISUAL NOTES: ${identity.visualNotes.join("; ") || "none"}
USER INPUT: ${request.productContent.slice(0, 1800) || "none"}
SELLER NOTES / OFFERS: ${request.notes || "none"}

VERIFIED SPECIFICATIONS (include ALL confirmed ones in specs — never invent numbers):
${verifiedSpecs.length ? verifiedSpecs.map((s) => `- ${s.label}: ${s.value}`).join("\n") : "- None confirmed numerically — describe confirmed functional features only"}

VERIFIED FACTS:
${uniqueFacts.length ? uniqueFacts.map((fact) => `- ${fact}`).join("\n") : "- Rely strictly on user input"}

CONFIRMED PACKAGING / BOX CONTENTS:
${confirmedBox.length ? confirmedBox.map((item) => `- ${item}`).join("\n") : `- 1 x ${identity.productName}`}

RESEARCH & SEO CONTEXT:
Summary: ${research.summary || "Use verified facts"}
Keywords: ${keywords.join(", ") || identity.productName}
Buyer insights: ${research.marketInsights.join(" | ") || "—"}
Buyer questions for FAQ: ${research.buyerQuestions.join(" | ") || "—"}
Claims to avoid: ${research.claimsToAvoid.join(" | ") || "unverified 100% original claims, invented warranties, medical claims"}

MANDATORY LANGUAGE, TONE & LAYOUT RULES:
${langRule}

${toneRule}

${lenRule}

${layoutRule}

FIELD-BY-FIELD DELIVERABLE REQUIREMENTS:
- seoTitle: 30–68 chars, human, keyword-led (${request.languageMix === "bangla" ? "বাংলায়" : "in English"}).
- shortTitle: 18–42 chars (${request.languageMix === "bangla" ? "বাংলায়" : "in English"}).
- slug: lowercase hyphenated Latin URL slug.
- metaTitle: ≤60 chars.
- metaDescription: 130–158 chars with core benefit + verified spec + Cash on Delivery CTA (${request.languageMix === "bangla" ? "বাংলায়" : "in English"}).
- tagline: 1 crisp hook line (${isBanglaProse ? "বাংলা লিপিতে লিখুন" : "in English"}).
- overview: Opening product summary (${isBanglaProse && request.languageMix !== "50-50" ? "অবশ্যই সাবলীল বাংলা লিপিতে লিখুন — ইংরেজি বাক্য নয়!" : request.languageMix === "50-50" ? "1st sentence English + 2nd-3rd sentences বাংলা লিপিতে" : "in polished English"}).
- keyFeatures: Array of { title, detail } grounded 100% in real product specs. ${featureExample}
- specs: 8–15 consolidated, non-overlapping { label, value } rows — merge synonyms (e.g., one Battery row, one Working/Backup Time row, one Control row) with zero duplicate attributes (${request.languageMix === "bangla" ? "label ও value বাংলায়/ইংরেজি ইউনিটে" : "clean English labels & verified values"}).
- bullets: "Benefits & Usability" — distinct real-world use cases & daily scenarios not repeating keyFeatures (${isBanglaProse ? "প্রতিটি পয়েন্ট অবশ্যই সাবলীল বাংলা লিপিতে লিখুন!" : "in crisp English"}).
- whyChoose: "Why Choose This Product" — distinct build, value, giftability, or store-trust differentiators not repeating bullets (${isBanglaProse ? "প্রতিটি পয়েন্ট অবশ্যই সাবলীল বাংলা লিপিতে লিখুন!" : "in crisp English"}).
- packageContents: Unique confirmed box items formatted strictly as "1 x [Clean Item Name]" — list the main product ONCE and each distinct confirmed accessory ONCE, with zero "1*" or duplicate items (${request.languageMix === "bangla" ? "যেমন: 1 x রিচার্জেবল ডেস্ক ল্যাম্প" : "e.g., 1 x Rechargeable Desk Lamp"}).
- howToUse: Clear step-by-step usage instructions (${isBanglaProse ? "অবশ্যই বাংলা লিপিতে লিখুন!" : "in crisp English"}).
- closingCta: 1–2 sentences mentioning "${request.brand}" (keep "${request.brand}" in its exact original spelling, never transliterate the store name!), nationwide Cash on Delivery, and parcel inspection, written in the exact ${request.tone.toUpperCase()} tone (${isBanglaProse ? "অবশ্যই বাংলা লিপিতে লিখুন, শুধু স্টোরের নাম " + request.brand + " ইংরেজিতেই রাখুন!" : "in English"}).
- highlights: 4–6 short 2–5 word chips (${request.languageMix === "bangla" ? "বাংলায়" : "in English"}).
- focusKeywords: 4–6 search phrases.
- tags: 7–12 commerce tags.
- faq: 4–6 Q&A pairs answering real buyer questions (${isBanglaProse ? "প্রশ্ন ও উত্তর অবশ্যই বাংলা লিপিতে লিখুন!" : "in English"}).
- imageAltText: 75–120 char descriptive English alt text.
- social: Ready-to-post captions for facebook, instagram (with hashtags), and whatsapp (${isBanglaProse ? "বাংলা ও ইংরেজি মিশিয়ে ন্যাচারাল ক্যাপশন" : "in English"}).

FINAL CHECK BEFORE RESPONDING:
- Did you obey ${request.languageMix.toUpperCase()} (${targets.bangla}% বাংলা / ${targets.english}% English)? ${isBanglaProse ? "Check that overview, keyFeatures[].detail, bullets, whyChoose, howToUse, closingCta, and faq are genuinely written in বাংলা লিপি!" : "Check there are ZERO Bangla characters!"}
- Did you obey ${request.tone.toUpperCase()} tone${request.tone === "professional" || request.tone === "luxury" ? " (ZERO exclamation marks and ZERO emojis)" : ""}?
- Are 100% of numbers/specs from the verified list above, with zero placeholders?

Return ONE valid JSON object matching the schema. No markdown fences.`;

  return { system, user };
}

export interface LanguageRepairPromptInput {
  deliverables: Partial<Deliverables>;
  request: GenerationRequestInputs;
  productName: string;
}

export function languageRepairPrompt(input: LanguageRepairPromptInput): { system: string; user: string } {
  const targets = ratioTargets(input.request.languageMix);
  const system = `You are a bilingual Bangladeshi e-commerce editor. Rewrite the narrative fields of the JSON listing below so it strictly satisfies the requested language mix (${targets.bangla}% Bangla script / ${targets.english}% English) and "${input.request.tone}" tone while keeping 100% of product facts, numbers, specs, and brand "${input.request.brand}" identical.`;

  const user = `TASK: FIX_LANGUAGE_AND_TONE

PRODUCT: ${input.productName}
STORE: ${input.request.brand}
REQUIRED TONE: ${input.request.tone}
${mixInstruction(input.request.languageMix)}

${toneInstruction(input.request.tone)}

CURRENT JSON DRAFT (rewrite the narrative fields into the required script while preserving all verified specs/facts):
${JSON.stringify(input.deliverables).slice(0, 14000)}

Return the COMPLETE updated deliverables JSON object matching the schema. No markdown fences.`;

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

  const system = `You are a strict e-commerce product quality auditor. Verify 100% factual accuracy, language mix obedience, tone alignment, SEO precision and marketplace compliance.`;

  const user = `TASK: QUALITY_REVIEW

TARGET RATIO: ${targets.bangla}% Bangla / ${targets.english}% English
REQUESTED LAYOUT: ${layoutMeta.label} (${input.request.layoutStyle || "editorial-pro"})
REQUESTED TONE: ${input.request.tone}
STORE: ${input.request.brand}
PRODUCT: ${input.identity.productName}
VERIFIED SPECS & FACTS: ${allSpecs || "none"}; ${input.research.verifiedFacts.slice(0, 10).join("; ")}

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
    faq: input.deliverables.faq,
  },
  null,
  1
).slice(0, 12000)}

AUDIT CHECKS: language-ratio, factual-accuracy, seo-title, meta-description, html-inline-styles, structure, compliance, bangla-fluency, completeness, conversion.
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
  const layoutMeta = getLayoutMeta(layout);
  const targets = ratioTargets(input.request.languageMix);

  const system = `You are the Principal E-Commerce Copywriter for "${input.request.brand}". Revise the structured product listing JSON according to the merchant's instruction while preserving 100% factual accuracy, "${input.request.tone}" tone, and ${targets.bangla}% Bangla / ${targets.english}% English language rules.`;

  const user = `TASK: REFINE_LISTING

INSTRUCTION FROM THE MERCHANT:
"${input.instruction}"

ACTIVE LAYOUT: ${layoutMeta.label} (${layout})
${mixInstruction(input.request.languageMix)}
${toneInstruction(input.request.tone)}
${lengthInstruction(input.request.length)}

FACTUAL CONSTRAINTS (never invent specs/numbers outside these):
${[
  ...input.identity.specs.map((spec) => `${spec.label}: ${spec.value}`),
  ...input.research.commonSpecs.map((spec) => `${spec.label}: ${spec.value}`),
  ...input.research.verifiedFacts,
].join("; ") || "keep existing verified facts only"}

CURRENT LISTING (JSON):
${JSON.stringify({
  seoTitle: input.deliverables.seoTitle,
  shortTitle: input.deliverables.shortTitle,
  slug: input.deliverables.slug,
  metaTitle: input.deliverables.metaTitle,
  metaDescription: input.deliverables.metaDescription,
  tagline: input.deliverables.tagline,
  overview: input.deliverables.overview,
  focusKeywords: input.deliverables.focusKeywords,
  tags: input.deliverables.tags,
  highlights: input.deliverables.highlights,
  keyFeatures: input.deliverables.keyFeatures,
  bullets: input.deliverables.bullets,
  whyChoose: input.deliverables.whyChoose,
  closingCta: input.deliverables.closingCta,
  specs: input.deliverables.specs,
  packageContents: input.deliverables.packageContents,
  howToUse: input.deliverables.howToUse,
  faq: input.deliverables.faq,
  imageAltText: input.deliverables.imageAltText,
  social: input.deliverables.social,
}).slice(0, 14000)}

Apply the instruction across overview, keyFeatures, bullets, whyChoose, closingCta, and any affected SEO/FAQ fields so the entire listing updates cohesively.
Return the COMPLETE updated deliverables JSON object matching the schema. No commentary.`;

  return { system, user };
}
