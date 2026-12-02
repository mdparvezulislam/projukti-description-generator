import type {
  Deliverables,
  FaqItem,
  FeatureItem,
  GenerationRequestInputs,
  ProductIdentity,
  QualityCheck,
  QualityReport,
  ResearchBrief,
  SpecItem,
} from "../../types";
import { renderDescriptionLayoutHtml, renderDescriptionLayoutPlainText } from "../../lib/layouts";
import {
  canonicalSpecGroup,
  dedupeBullets,
  dedupeKeyFeatures,
  dedupePackageContents,
  dedupeSpecs,
} from "../lib/dedupe";
import { containsInlineStyles, normalizeDescriptionHtml } from "../lib/html";
import { languageRatio, sanitizeText, slugify, stripHtml, truncate } from "../lib/text";
import { ratioTargets } from "../prompts";

export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const output: T[] = [];
  for (const item of items) {
    const id = key(item).trim().toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    output.push(item);
  }
  return output;
}

function clean(value: unknown, max = 5000): string {
  return typeof value === "string" ? sanitizeText(value, max) : "";
}

function cleanList(values: unknown, maxItems: number, maxLength = 300): string[] {
  if (!Array.isArray(values)) return [];
  return uniqueBy(
    values
      .map((value) => clean(value, maxLength))
      .filter(Boolean)
      .slice(0, maxItems),
    (value) => value
  );
}

function cleanSpecs(values: unknown, maxItems = 16): SpecItem[] {
  if (!Array.isArray(values)) return [];
  const items: SpecItem[] = [];
  for (const raw of values) {
    if (!raw || typeof raw !== "object") continue;
    const label = clean((raw as SpecItem).label, 65);
    const value = clean((raw as SpecItem).value, 240);
    if (!label || !value) continue;
    items.push({ label, value });
  }
  return dedupeSpecs(items, maxItems);
}

function cleanKeyFeatures(values: unknown, maxItems = 7): FeatureItem[] {
  if (!Array.isArray(values)) return [];
  const items: FeatureItem[] = [];
  for (const raw of values) {
    if (!raw || typeof raw !== "object") continue;
    const title = clean((raw as FeatureItem).title, 90);
    const detail = clean((raw as FeatureItem).detail, 600);
    if (!title || !detail) continue;
    items.push({ title, detail });
  }
  return dedupeKeyFeatures(items, maxItems);
}

function buildFallbackHtml(
  deliverables: Deliverables,
  identity: ProductIdentity,
  request: GenerationRequestInputs
): string {
  return normalizeDescriptionHtml(
    renderDescriptionLayoutHtml(
      deliverables,
      identity,
      { brand: request.brand, languageMix: request.languageMix, tone: request.tone },
      request.layoutStyle || "editorial-pro"
    )
  );
}

const META_CTA = "Cash on delivery available across Bangladesh.";

export function normalizeDeliverables(
  raw: Partial<Deliverables>,
  identity: ProductIdentity,
  request: GenerationRequestInputs,
  research: ResearchBrief
): Deliverables {
  const brand = request.brand;
  const seoTitle = truncate(
    clean(raw.seoTitle, 200) ||
      `${identity.productName}${identity.model ? ` ${identity.model}` : ""} — ${brand}`,
    68
  );
  const shortTitle = truncate(clean(raw.shortTitle, 120) || seoTitle, 44);
  const slug = slugify(clean(raw.slug, 120) || seoTitle, slugify(identity.productName, "product"));
  const metaTitle = truncate(clean(raw.metaTitle, 160) || seoTitle, 60);

  let metaDescription = clean(raw.metaDescription, 300);
  const tagline = clean(raw.tagline, 160) || `Premium ${identity.category} from ${brand}`;
  if (!metaDescription) {
    metaDescription = `${seoTitle}. ${tagline}.`;
  }
  metaDescription = truncate(metaDescription.replace(/\s+/g, " ").trim(), 158);
  if (metaDescription.length < 120) {
    const addition = ` ${META_CTA}`;
    if (metaDescription.length + addition.length <= 160) metaDescription = `${metaDescription}${addition}`;
  }

  const researchKeywords = research.keywords.map((keyword) => keyword.keyword);
  let focusKeywords = cleanList(
    [...(Array.isArray(raw.focusKeywords) ? raw.focusKeywords : []), ...researchKeywords],
    8,
    80
  );
  if (focusKeywords.length < 3) {
    focusKeywords = cleanList(
      [
        ...focusKeywords,
        identity.productName,
        `${identity.productName} price in bangladesh`,
        identity.category,
        `${identity.category} bangladesh`,
      ],
      8,
      80
    );
  }
  let tags = cleanList(
    [
      ...(Array.isArray(raw.tags) ? raw.tags : []),
      identity.category,
      brand,
      ...(identity.brand ? [identity.brand] : []),
      ...(identity.model ? [identity.model] : []),
    ],
    14,
    60
  );
  if (tags.length < 5) {
    tags = cleanList(
      [
        ...tags,
        ...focusKeywords,
        identity.productName,
        `${identity.category} bangladesh`,
        "cash on delivery",
        "online shopping bd",
      ],
      14,
      60
    );
  }

  const overview = clean(raw.overview, 1000);
  const closingCta = clean(raw.closingCta, 600);
  const highlights = cleanList(raw.highlights, 6, 80);
  const keyFeatures = cleanKeyFeatures(raw.keyFeatures, 7);
  const featureDetails = keyFeatures.map((item) => item.detail);
  const bullets = dedupeBullets(cleanList(raw.bullets, 10, 400), 7, featureDetails);
  const whyChoose = dedupeBullets(cleanList(raw.whyChoose, 9, 320), 6, [...featureDetails, ...bullets]);

  const rawWriterPackages = cleanList(raw.packageContents, 12, 180);
  const writerPackages = dedupePackageContents(
    rawWriterPackages,
    identity.productName,
    identity.model,
    request.productContent
  );
  const fallbackPackages = dedupePackageContents(
    cleanList([...(identity.boxItems || []), ...(research.verifiedBoxContents || [])], 12, 180),
    identity.productName,
    identity.model,
    request.productContent
  );
  const packageContents = writerPackages.length ? writerPackages : fallbackPackages;

  const howToUse = dedupeBullets(cleanList(raw.howToUse, 10, 300), 8);

  const primarySpecs = cleanSpecs(raw.specs, 16);
  const seenSpecGroups = new Set(primarySpecs.map((spec) => canonicalSpecGroup(spec.label)));
  if (seenSpecGroups.has("battery")) seenSpecGroups.add("battery_type");
  const backfillSpecs =
    request.languageMix === "bangla" && primarySpecs.length >= 4
      ? []
      : dedupeSpecs([...identity.specs, ...research.commonSpecs], 16).filter(
          (spec) => !seenSpecGroups.has(canonicalSpecGroup(spec.label))
        );
  const specs = [...primarySpecs, ...backfillSpecs].slice(0, 16);

  const faqSource = Array.isArray(raw.faq) ? raw.faq : [];
  const faq: FaqItem[] = [];
  for (const item of faqSource) {
    const question = clean((item as FaqItem)?.question, 300);
    const answer = clean((item as FaqItem)?.answer, 1200);
    if (question && answer) faq.push({ question, answer });
  }

  const socialRaw = (raw.social || {}) as Deliverables["social"];
  const social = {
    facebook:
      clean(socialRaw.facebook, 2000) ||
      `✨ ${seoTitle}\n${tagline}\n${highlights.slice(0, 3).join(" • ")}\n\nঅর্ডার করতে ইনবক্স করুন অথবা কমেন্টে "দাম" লিখুন।`,
    instagram:
      clean(socialRaw.instagram, 2200) ||
      `${seoTitle} ✨\n${tagline}\n${bullets.slice(0, 3).join("\n")}\n\n#bangladesh #onlineshopping #${slug.replace(/-/g, "")} #${brand.replace(/\s+/g, "").toLowerCase()}`,
    whatsapp:
      clean(socialRaw.whatsapp, 1200) ||
      `আসসালামু আলাইকুম! 🙌\n${identity.productName} সম্পর্কে জানতে চাচ্ছেন?\n✅ ${highlights.slice(0, 3).join("\n✅ ")}\n\nদাম জানতে ও অর্ডার করতে মেসেজ করুন।`,
  };

  const hasStructuredLayoutCopy = Boolean(keyFeatures.length && overview);
  let plainText = clean(raw.plainText, 24000);
  let formattedHtml = normalizeDescriptionHtml(clean(raw.formattedHtml, 48000));

  const imageAltText =
    truncate(clean(raw.imageAltText, 200), 125) ||
    `${identity.productName} — ${identity.category} available at ${brand}`;

  if (!plainText && formattedHtml) plainText = stripHtml(formattedHtml);

  const deliverables: Deliverables = {
    seoTitle,
    shortTitle,
    slug,
    metaTitle,
    metaDescription,
    tagline,
    overview: overview || undefined,
    focusKeywords: focusKeywords.length ? focusKeywords : [identity.productName, identity.category, brand],
    tags: tags.length ? tags.slice(0, 12) : [identity.category, brand, identity.productName],
    highlights,
    keyFeatures: keyFeatures.length ? keyFeatures : undefined,
    bullets,
    whyChoose: whyChoose.length ? whyChoose : undefined,
    closingCta: closingCta || undefined,
    formattedHtml,
    plainText,
    specs,
    packageContents,
    howToUse,
    faq: faq.slice(0, 8),
    imageAltText,
    social,
  };

  if (!deliverables.highlights.length) {
    deliverables.highlights = (
      deliverables.bullets.length
        ? deliverables.bullets
        : deliverables.specs.map((spec) => `${spec.label}: ${spec.value}`)
    )
      .slice(0, 5)
      .map((item) => truncate(item.replace(/<[^>]+>/g, ""), 60));
  }
  if (!deliverables.bullets.length) {
    deliverables.bullets = deliverables.highlights.map((highlight) => highlight);
  }
  if (!deliverables.keyFeatures || !deliverables.keyFeatures.length) {
    deliverables.keyFeatures = deliverables.bullets.slice(0, 5).map((bullet, idx) => {
      const colon = bullet.indexOf(":");
      if (colon > 1 && colon < 50) {
        return { title: bullet.slice(0, colon).trim(), detail: bullet.slice(colon + 1).trim() };
      }
      return {
        title: deliverables.specs[idx]?.label || `Feature ${idx + 1}`,
        detail: bullet,
      };
    });
  }
  if (!deliverables.whyChoose || !deliverables.whyChoose.length) {
    deliverables.whyChoose =
      request.languageMix === "english"
        ? [
            "Combines practical functionality and modern design for reliable everyday use",
            "Simple, user-friendly setup suitable for home, workspace, or gifting",
            `Checked before dispatch by ${brand} with nationwide cash on delivery`,
          ]
        : [
            "কার্যকারিতা ও আধুনিক ডিজাইনের দারুণ সমন্বয়, প্রতিদিনের ব্যবহারে নির্ভরযোগ্য",
            "সহজ সেটআপ ও আরামদায়ক ব্যবহার — বাসা, অফিস কিংবা উপহারের জন্য চমৎকার",
            `${brand} থেকে কোয়ালিটি যাচাইকৃত ডেলিভারি এবং সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা`,
          ];
  }
  if (!deliverables.packageContents.length) {
    deliverables.packageContents = [
      `1 x ${identity.productName}`,
      request.languageMix === "english" ? "1 x User Manual / Quick Guide" : "1 x ইউজার ম্যানুয়াল / গাইড",
    ];
  }
  if (!deliverables.howToUse.length) {
    deliverables.howToUse =
      request.languageMix === "english"
        ? [
            "Unbox carefully and verify the product and included accessories.",
            "Connect or charge according to the user guide before first operation.",
            "Adjust settings as needed and store in a clean, dry place after use.",
          ]
        : [
            "প্যাকেজ খুলে প্রোডাক্ট ও অ্যাকসেসরিজগুলো ঠিকভাবে আছে কি না চেক করুন।",
            "ম্যানুয়াল অনুযায়ী প্রয়োজনীয় সেটআপ বা পাওয়ার সংযোগ সম্পন্ন করুন।",
            "পছন্দমতো মোড বা সেটিং অ্যাডজাস্ট করে নিয়মিত ব্যবহার করুন।",
          ];
  }
  if (!deliverables.overview) {
    const firstPara = deliverables.plainText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .find((p) => p.length > 40);
    deliverables.overview = firstPara || `${seoTitle} — ${tagline}.`;
  }
  if (hasStructuredLayoutCopy || !deliverables.formattedHtml || (deliverables.formattedHtml.match(/<h3[\s>]/gi) || []).length < 2) {
    deliverables.formattedHtml = buildFallbackHtml(deliverables, identity, request);
  }
  if (hasStructuredLayoutCopy || !deliverables.plainText) {
    deliverables.plainText = renderDescriptionLayoutPlainText(
      deliverables,
      identity,
      { brand: request.brand, languageMix: request.languageMix, tone: request.tone },
      request.layoutStyle || "editorial-pro"
    );
  }

  return deliverables;
}

const ABSOLUTE_CLAIM_RE =
  /(100%\s*(original|authentic|genuine)|১০০%\s*(অরিজিনাল|অথেনটিক|জেনুইন)|cures?\b|guaranteed\s+results?|FDA\s+approved|ISO\s+certified)/i;
const PLACEHOLDER_RE = /\[(product|brand|insert|your|name)[^\]]*\]|lorem ipsum|\{\{|\}\}|\bTBD\b|\bN\/A\b/i;
const MARKDOWN_RE = /(\*\*[^*]+\*\*|^#{1,4}\s+\S)/m;

interface QualityInput {
  deliverables: Deliverables;
  identity: ProductIdentity;
  research: ResearchBrief;
  request: GenerationRequestInputs;
  allowAbsoluteClaims?: boolean;
}

export function runDeterministicQuality(input: QualityInput): QualityReport {
  const { deliverables, request } = input;
  const checks: QualityCheck[] = [];
  const notes: string[] = [];
  const targets = ratioTargets(request.languageMix);
  const html = deliverables.formattedHtml;

  const ratio = languageRatio(`${deliverables.plainText}\n${stripHtml(html)}`);
  const words = deliverables.plainText.split(/\s+/).filter(Boolean).length;

  const push = (id: string, label: string, status: "pass" | "warn" | "fail", detail: string) => {
    checks.push({ id, label, status, detail });
  };

  if (request.languageMix !== "english" && request.languageMix !== "bangla") {
    const diff = Math.abs(ratio.bangla - targets.bangla);
    push(
      "language-ratio",
      `Language mix target ${targets.bangla}/${targets.english}`,
      diff <= 12 ? "pass" : diff <= 20 ? "warn" : "fail",
      `Measured ${ratio.bangla}% Bangla / ${ratio.english}% English letters.`
    );
  } else if (request.languageMix === "english") {
    push(
      "language-ratio",
      "English-only output",
      ratio.english >= 95 ? "pass" : "warn",
      `Measured ${ratio.english}% English letters.`
    );
  } else {
    push(
      "language-ratio",
      "Bangla-only output",
      ratio.bangla >= 95 ? "pass" : "warn",
      `Measured ${ratio.bangla}% Bangla letters.`
    );
  }

  push(
    "html-inline-styles",
    "Inline styles on every block",
    containsInlineStyles(html) ? "pass" : "fail",
    containsInlineStyles(html)
      ? "Headings, lists and tables carry inline CSS for rich-text editors."
      : "Some block tags are missing inline styles; copy-paste styling may break."
  );

  const h3Count = (html.match(/<h3[\s>]/gi) || []).length;
  const hasList = /<(ul|ol|table)[\s>]/i.test(html);
  push(
    "structure",
    "Description structure",
    /<h2[\s>]/i.test(html) && h3Count >= 3 && hasList ? "pass" : "fail",
    `${/<h2[\s>]/i.test(html) ? "Title" : "No title"}, ${h3Count} sections, ${hasList ? "lists present" : "no lists"}.`
  );

  const hasMarkdown = MARKDOWN_RE.test(html);
  push(
    "no-markdown",
    "No markdown / raw CSS leakage",
    hasMarkdown ? "fail" : "pass",
    hasMarkdown ? "Markdown symbols found inside the HTML." : "Clean semantic HTML only."
  );

  const placeholder = PLACEHOLDER_RE.test(`${html}\n${deliverables.plainText}`);
  push(
    "no-placeholders",
    "No placeholder text",
    placeholder ? "fail" : "pass",
    placeholder ? "Template placeholders (e.g. [Product Name]) are still present." : "No placeholders detected."
  );

  const titleLength = deliverables.seoTitle.length;
  push(
    "seo-title",
    "SEO title length",
    titleLength >= 25 && titleLength <= 70 ? "pass" : titleLength <= 80 ? "warn" : "fail",
    `${titleLength} characters (target 25–70).`
  );

  const metaLength = deliverables.metaDescription.length;
  push(
    "meta-description",
    "Meta description length",
    metaLength >= 120 && metaLength <= 165 ? "pass" : metaLength >= 90 && metaLength <= 180 ? "warn" : "fail",
    `${metaLength} characters (target 120–165).`
  );

  push(
    "slug",
    "URL slug",
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(deliverables.slug) && deliverables.slug.length <= 80
      ? "pass"
      : "warn",
    `/${deliverables.slug}`
  );

  push(
    "keywords",
    "Focus keywords",
    deliverables.focusKeywords.length >= 3 && deliverables.focusKeywords.length <= 8 ? "pass" : "warn",
    `${deliverables.focusKeywords.length} focus keywords.`
  );

  push(
    "tags",
    "Commerce tags",
    deliverables.tags.length >= 5 && deliverables.tags.length <= 14 ? "pass" : "warn",
    `${deliverables.tags.length} tags.`
  );

  push(
    "faq",
    "FAQ coverage",
    deliverables.faq.length >= 4 ? "pass" : deliverables.faq.length > 0 ? "warn" : "fail",
    `${deliverables.faq.length} FAQ pairs.`
  );

  push(
    "specs",
    "Specification depth",
    deliverables.specs.length >= 4 ? "pass" : deliverables.specs.length >= 1 ? "warn" : "fail",
    `${deliverables.specs.length} specs listed.`
  );

  const brandMentioned = `${deliverables.plainText}\n${html}`.toLowerCase().includes(request.brand.toLowerCase());
  push(
    "brand",
    "Store branding",
    brandMentioned ? "pass" : "warn",
    brandMentioned ? `${request.brand} is mentioned in the copy.` : `${request.brand} is not mentioned in the copy.`
  );

  push(
    "length",
    "Description length",
    words >= 150 && words <= 1450 ? "pass" : words >= 90 ? "warn" : "fail",
    `${words} words in the plain-text listing.`
  );

  const absolute = ABSOLUTE_CLAIM_RE.test(`${deliverables.plainText}\n${html}`);
  const allowClaims = input.allowAbsoluteClaims === true;
  push(
    "compliance",
    "Compliance-safe claims",
    absolute && !allowClaims ? "warn" : "pass",
    absolute && !allowClaims
      ? "Absolute claims detected (e.g. 100% original). Only keep them if the store can prove them."
      : "No risky absolute claims detected."
  );

  const links = (html.match(/<a\s/gi) || []).length;
  push(
    "no-external-links",
    "No stray links",
    links > 0 ? "warn" : "pass",
    links > 0 ? `${links} link(s) in the description HTML.` : "No links in the description HTML."
  );

  const unverifiedPrice =
    /(৳|BDT|Tk\.?)\s?\d/i.test(`${deliverables.plainText}\n${html}`) && !input.research.priceHintBDT;
  push(
    "price-claims",
    "Price statements",
    unverifiedPrice ? "warn" : "pass",
    unverifiedPrice
      ? "A price is mentioned but research did not confirm one — make sure the store can honour it."
      : "No unverified price claims."
  );

  const fails = checks.filter((check) => check.status === "fail").length;
  const warns = checks.filter((check) => check.status === "warn").length;
  const score = Math.max(0, Math.min(100, 100 - fails * 12 - warns * 4));

  if (ratio.bangla < 20 && request.languageMix !== "english") {
    notes.push("Bangla share is low — add more Bangla narrative around the English specifications.");
  }
  if (deliverables.faq.length < 4) {
    notes.push("Add at least 4 buyer FAQs (delivery, compatibility, warranty, authenticity).");
  }
  if (unverifiedPrice) {
    notes.push("Confirm the price band before publishing, or remove the price mention.");
  }

  return {
    score,
    checks,
    languageRatio: ratio,
    wordCount: words,
    readingTimeMinutes: Math.max(1, Math.round(words / 200)),
    notes,
    modelReview: null,
  };
}

export function mergeModelQuality(
  base: QualityReport,
  model:
    | {
        score?: number;
        checks?: Array<{ id?: string; label?: string; status?: string; detail?: string }>;
        notes?: string[];
        summary?: string;
      }
    | null
): QualityReport {
  if (!model) return base;
  const checks: QualityCheck[] = [...base.checks];
  for (const check of model.checks || []) {
    const status = check.status === "pass" || check.status === "warn" || check.status === "fail" ? check.status : "warn";
    checks.push({
      id: `ai-${check.id || checks.length}`,
      label: truncate(`AI · ${check.label || "review"}`, 90),
      status,
      detail: truncate(check.detail || "", 400),
    });
  }
  const notes = Array.from(new Set([...(base.notes || []), ...(model.notes || []).filter(Boolean)])).slice(0, 8);
  const modelScore = typeof model.score === "number" ? Math.max(0, Math.min(100, Math.round(model.score))) : null;
  const blended =
    modelScore === null ? base.score : Math.round(base.score * 0.6 + modelScore * 0.4);
  return {
    ...base,
    checks,
    notes,
    score: Math.max(0, Math.min(100, blended)),
    modelReview: truncate(
      [model.summary || "", modelScore !== null ? `Model score: ${modelScore}/100.` : ""].filter(Boolean).join(" "),
      1200
    ),
  };
}
