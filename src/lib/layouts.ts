import type {
  Deliverables,
  DescriptionLayout,
  FeatureItem,
  GenerationRequestInputs,
  LanguageMix,
  ProductIdentity,
  Tone,
} from "../types";
import { cleanPackageItem, dedupePackageContents, dedupeSpecs } from "../server/lib/dedupe";

export interface LayoutMeta {
  value: DescriptionLayout;
  label: string;
  shortLabel: string;
  badge: string;
  hint: string;
  sections: string[];
}

export const LAYOUT_OPTIONS: LayoutMeta[] = [
  {
    value: "editorial-pro",
    label: "BD Marketplace Pro",
    shortLabel: "Marketplace Pro",
    badge: "Recommended",
    hint: "Key Features, Specifications of Product, Benefits & Usability, Why Choose & Packaging Content",
    sections: [
      "Title + Opening Summary",
      "Key Features (Detailed)",
      "Specifications of Product",
      "Benefits & Usability",
      "Why Choose This Product",
      "Packaging Content",
    ],
  },
  {
    value: "classic-bilingual",
    label: "Classic Storefront",
    shortLabel: "Classic Storefront",
    badge: "Bilingual",
    hint: "Accent callout headers, Key Features, Specs Table, Benefits, Box Contents, How to Use & COD Trust",
    sections: [
      "Hook + Key Features",
      "Specifications Table",
      "Benefits & Usability",
      "Why Choose + Packaging",
      "How to Use + Store Trust",
    ],
  },
  {
    value: "spec-datasheet",
    label: "Technical Spec Matrix",
    shortLabel: "Tech Spec Matrix",
    badge: "Gadgets",
    hint: "Specs-first engineering grid, Core Key Features, Real-World Usability, In the Box & Setup",
    sections: [
      "Summary + Highlight Strip",
      "Full Technical Specs Table",
      "Core Key Features",
      "Usability & Why Choose",
      "In the Box + Setup Guide",
    ],
  },
  {
    value: "story-landing",
    label: "Conversion Landing Copy",
    shortLabel: "Conversion Story",
    badge: "Ad Funnel",
    hint: "Transformation hook, Standout Key Features, Everyday Benefits, Verified Specs & Doorstep Check CTA",
    sections: [
      "Problem-Solution Hook",
      "Standout Key Features",
      "Everyday Benefits & Why Choose",
      "Verified Specs Table",
      "Package + COD Reassurance",
    ],
  },
  {
    value: "minimal-clean",
    label: "Clean Boutique Editorial",
    shortLabel: "Clean Boutique",
    badge: "Minimal",
    hint: "Refined emoji-free editorial typography, Key Features, Clean Specs, Usability & Packaging",
    sections: [
      "Editorial Overview",
      "Key Features",
      "Clean Horizontal Specs",
      "Benefits & Why Choose",
      "Packaging & Care",
    ],
  },
];

export const LAYOUT_VALUES = new Set<DescriptionLayout>(LAYOUT_OPTIONS.map((item) => item.value));

export function isDescriptionLayout(value: unknown): value is DescriptionLayout {
  return typeof value === "string" && LAYOUT_VALUES.has(value as DescriptionLayout);
}

export function getLayoutMeta(layout?: DescriptionLayout): LayoutMeta {
  return LAYOUT_OPTIONS.find((item) => item.value === layout) || LAYOUT_OPTIONS[0];
}

export interface LayoutStyleTokens {
  h2: string;
  h3: string;
  p: string;
  callout: string;
  ul: string;
  ol: string;
  li: string;
  table: string;
  th: string;
  td: string;
}

export const LAYOUT_THEMES: Record<DescriptionLayout, LayoutStyleTokens> = {
  "editorial-pro": {
    h2: "font-size: 24px; font-weight: 800; color: #0b0b0f; border-bottom: 3px solid #c2410c; padding-bottom: 10px; margin-bottom: 16px; line-height: 1.32;",
    h3: "font-size: 17px; font-weight: 800; color: #0b0b0f; border-bottom: 2px solid #e7e2d8; padding-bottom: 6px; margin-top: 26px; margin-bottom: 12px; line-height: 1.4;",
    p: "font-size: 15px; line-height: 1.82; color: #1f2937; margin-bottom: 16px;",
    callout:
      "background-color: #faf7f2; border-left: 4px solid #c2410c; padding: 12px 16px; margin-bottom: 20px; font-size: 14px; line-height: 1.75; color: #1f2937;",
    ul: "font-size: 14.5px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    ol: "font-size: 14.5px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    li: "margin-bottom: 9px;",
    table:
      "width: 100%; border-collapse: collapse; font-size: 14px; color: #111827; margin-bottom: 22px; border: 1px solid #d6d0c4;",
    th: "text-align: left; font-size: 12.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; background-color: #f5f2ec; color: #0b0b0f; padding: 10px 12px; border: 1px solid #d6d0c4;",
    td: "padding: 10px 12px; border: 1px solid #d6d0c4; color: #111827;",
  },
  "classic-bilingual": {
    h2: "font-size: 24px; font-weight: 800; color: #0b0b0f; border-bottom: 3px solid #ea580c; padding-bottom: 8px; margin-bottom: 16px; line-height: 1.35;",
    h3: "font-size: 17px; font-weight: 800; color: #9a3412; background-color: #fff7ed; border-left: 4px solid #c2410c; padding: 8px 12px; margin-top: 24px; margin-bottom: 12px; line-height: 1.45;",
    p: "font-size: 15px; line-height: 1.8; color: #1f2937; margin-bottom: 18px;",
    callout:
      "background-color: #fff7ed; border: 1px solid #fdba74; padding: 12px 14px; margin-bottom: 18px; font-size: 14px; line-height: 1.75; color: #7c2d12;",
    ul: "font-size: 14px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    ol: "font-size: 14px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    li: "margin-bottom: 8px;",
    table:
      "width: 100%; border-collapse: collapse; font-size: 14px; color: #111827; margin-bottom: 20px; border: 1px solid #111111;",
    th: "text-align: left; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; background-color: #0b0b0f; color: #ffffff; padding: 10px 12px; border: 1px solid #111111;",
    td: "padding: 10px 12px; border: 1px solid #111111; color: #111827;",
  },
  "spec-datasheet": {
    h2: "font-size: 23px; font-weight: 800; color: #0f172a; border-left: 5px solid #0f172a; padding-left: 12px; margin-bottom: 14px; line-height: 1.32;",
    h3: "font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #ffffff; background-color: #0f172a; padding: 8px 12px; margin-top: 24px; margin-bottom: 12px; line-height: 1.4;",
    p: "font-size: 14.5px; line-height: 1.78; color: #1e293b; margin-bottom: 16px;",
    callout:
      "background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 10px 14px; margin-bottom: 18px; font-size: 13.5px; line-height: 1.7; color: #0f172a;",
    ul: "font-size: 14px; line-height: 1.8; color: #0f172a; padding-left: 20px; margin-bottom: 18px;",
    ol: "font-size: 14px; line-height: 1.8; color: #0f172a; padding-left: 20px; margin-bottom: 18px;",
    li: "margin-bottom: 8px;",
    table:
      "width: 100%; border-collapse: collapse; font-size: 13.5px; color: #0f172a; margin-bottom: 22px; border: 2px solid #0f172a;",
    th: "text-align: left; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; background-color: #e2e8f0; color: #0f172a; padding: 9px 12px; border: 1px solid #94a3b8;",
    td: "padding: 9px 12px; border: 1px solid #cbd5e1; color: #0f172a;",
  },
  "story-landing": {
    h2: "font-size: 25px; font-weight: 800; color: #111827; margin-bottom: 14px; line-height: 1.3;",
    h3: "font-size: 17px; font-weight: 800; color: #9a3412; border-bottom: 2px solid #fed7aa; padding-bottom: 6px; margin-top: 24px; margin-bottom: 12px; line-height: 1.4;",
    p: "font-size: 15.5px; line-height: 1.85; color: #1f2937; margin-bottom: 16px;",
    callout:
      "background-color: #fff1e6; border: 2px solid #c2410c; padding: 14px 16px; margin-bottom: 20px; font-size: 14.5px; line-height: 1.75; color: #0b0b0f;",
    ul: "font-size: 14.5px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    ol: "font-size: 14.5px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
    li: "margin-bottom: 9px;",
    table:
      "width: 100%; border-collapse: collapse; font-size: 14px; color: #111827; margin-bottom: 20px; border: 1px solid #e5e7eb;",
    th: "text-align: left; font-size: 12.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; background-color: #9a3412; color: #ffffff; padding: 10px 12px; border: 1px solid #9a3412;",
    td: "padding: 10px 12px; border: 1px solid #e5e7eb; color: #111827;",
  },
  "minimal-clean": {
    h2: "font-size: 22px; font-weight: 700; color: #111111; padding-bottom: 10px; border-bottom: 1px solid #111111; margin-bottom: 16px; line-height: 1.35;",
    h3: "font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #44403c; margin-top: 26px; margin-bottom: 10px; line-height: 1.4;",
    p: "font-size: 15px; line-height: 1.85; color: #292524; margin-bottom: 16px;",
    callout:
      "border-top: 1px solid #d6d3d1; border-bottom: 1px solid #d6d3d1; padding: 12px 0; margin-bottom: 20px; font-size: 14px; line-height: 1.75; color: #292524;",
    ul: "font-size: 14.5px; line-height: 1.85; color: #1c1917; padding-left: 20px; margin-bottom: 20px;",
    ol: "font-size: 14.5px; line-height: 1.85; color: #1c1917; padding-left: 20px; margin-bottom: 20px;",
    li: "margin-bottom: 8px;",
    table:
      "width: 100%; border-collapse: collapse; font-size: 14px; color: #1c1917; margin-bottom: 22px; border-top: 1px solid #111111;",
    th: "text-align: left; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #57534e; padding: 9px 8px; border-bottom: 1px solid #111111;",
    td: "padding: 9px 8px; border-bottom: 1px solid #e7e5e4; color: #1c1917;",
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function formatPackageLine(item: string): string {
  return cleanPackageItem(item);
}

function deriveKeyFeatures(deliverables: Deliverables): FeatureItem[] {
  if (deliverables.keyFeatures && deliverables.keyFeatures.length > 0) {
    return deliverables.keyFeatures;
  }
  const items: FeatureItem[] = [];
  for (const bullet of deliverables.bullets) {
    const colonIdx = bullet.indexOf(":");
    const dashIdx = bullet.indexOf(" — ");
    if (colonIdx > 1 && colonIdx < 55) {
      items.push({
        title: bullet.slice(0, colonIdx).trim(),
        detail: bullet.slice(colonIdx + 1).trim(),
      });
    } else if (dashIdx > 1 && dashIdx < 55) {
      items.push({
        title: bullet.slice(0, dashIdx).trim(),
        detail: bullet.slice(dashIdx + 3).trim(),
      });
    } else {
      const words = bullet.split(/\s+/).slice(0, 3).join(" ");
      items.push({ title: words, detail: bullet });
    }
  }
  if (!items.length) {
    for (const spec of deliverables.specs.slice(0, 5)) {
      items.push({ title: spec.label, detail: spec.value });
    }
  }
  return items;
}

function deriveOverview(deliverables: Deliverables, productName: string, brand: string, mix: LanguageMix): string {
  if (deliverables.overview && deliverables.overview.trim()) {
    return deliverables.overview.trim();
  }
  const firstBlock = deliverables.plainText
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .find((line) => line.length > 45 && !line.startsWith("•") && !line.startsWith("1."));
  if (firstBlock) return firstBlock.replace(/^[✨🔥⚙️📦✅]+\s*/, "");
  return mix === "english"
    ? `Upgrade your everyday setup with the ${productName}, carefully curated by ${brand} for dependable performance and practical daily usability.`
    : `${brand} নিয়ে এলো ${productName} — প্রতিদিনের ব্যবহারে নির্ভরযোগ্য পারফরম্যান্স, আধুনিক ডিজাইন এবং দীর্ঘস্থায়ী সুবিধার চমৎকার সমন্বয়।`;
}

function deriveWhyChoose(deliverables: Deliverables, brand: string, mix: LanguageMix): string[] {
  if (deliverables.whyChoose && deliverables.whyChoose.length > 0) {
    return deliverables.whyChoose;
  }
  if (deliverables.highlights.length >= 3) {
    return deliverables.highlights;
  }
  return mix === "english"
    ? [
        "Combines practical everyday functionality with clean, durable build quality",
        "Simple, hassle-free setup suitable for home, workspace, or gifting",
        `Quality-checked before dispatch by ${brand} with nationwide cash on delivery`,
        "Balanced value for shoppers who want verified specifications without guesswork",
      ]
    : [
        "কার্যকারিতা ও আধুনিক ডিজাইনের দারুণ সমন্বয়, প্রতিদিনের ব্যবহারে আরামদায়ক",
        "সহজ সেটআপ ও ব্যবহার — বাসা, অফিস বা উপহারের জন্য দারুণ উপযোগী",
        `${brand}-এর কোয়ালিটি চেককৃত ডেলিভারি এবং সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা`,
        "যাচাইকৃত স্পেসিফিকেশন ও বাজেটের মধ্যে নির্ভরযোগ্য মান",
      ];
}

function deriveClosingCta(deliverables: Deliverables, brand: string, mix: LanguageMix): string {
  if (deliverables.closingCta && deliverables.closingCta.trim()) {
    return deliverables.closingCta.trim();
  }
  if (mix === "english") {
    return `Order from ${brand} with cash on delivery across Bangladesh — inspect your parcel upon delivery with complete peace of mind.`;
  }
  if (mix === "bangla") {
    return `${brand} থেকে সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধায় অর্ডার করুন — ডেলিভারির সময় প্যাকেজ দেখে ও যাচাই করে রিসিভ করার সুবিধা রয়েছে।`;
  }
  return `${brand} থেকে নিশ্চিন্তে অর্ডার করুন — সারা বাংলাদেশে Cash on Delivery এবং ডেলিভারির সময় প্রোডাক্ট যাচাই করে নেওয়ার সুবিধা রয়েছে।`;
}

function stripLeadingEmoji(label: string, tone?: Tone): string {
  if (tone !== "professional" && tone !== "luxury") return label;
  return label.replace(/^[🔥⚙️✨🏆📦📖✅]+\s*/u, "");
}

interface SectionLabels {
  keyFeatures: string;
  specsOf: string;
  benefitsUsability: string;
  whyChoose: string;
  packaging: string;
  howToUse: string;
  storeTrust: string;
  specColLabel: string;
  specColValue: string;
}

function sectionLabels(
  layout: DescriptionLayout,
  productName: string,
  brand: string,
  mix: LanguageMix
): SectionLabels {
  const isBanglaOnly = mix === "bangla";
  const isEnglishOnly = mix === "english";

  if (layout === "editorial-pro") {
    if (isBanglaOnly) {
      return {
        keyFeatures: "মূল বৈশিষ্ট্যসমূহ:",
        specsOf: `${productName}-এর স্পেসিফিকেশন:`,
        benefitsUsability: "উপকারিতা ও ব্যবহারযোগ্যতা:",
        whyChoose: "কেন এই প্রোডাক্টটি বেছে নেবেন:",
        packaging: "প্যাকেজে যা যা থাকছে:",
        howToUse: "ব্যবহারবিধি:",
        storeTrust: `কেন ${brand} থেকে অর্ডার করবেন:`,
        specColLabel: "বৈশিষ্ট্য",
        specColValue: "বিবরণ",
      };
    }
    if (isEnglishOnly) {
      return {
        keyFeatures: "Key Features:",
        specsOf: `Specifications of ${productName}:`,
        benefitsUsability: "Benefits & Usability:",
        whyChoose: "Why Choose This Product:",
        packaging: "Packaging Content:",
        howToUse: "How to Use:",
        storeTrust: `Ordering from ${brand}:`,
        specColLabel: "Specification",
        specColValue: "Details",
      };
    }
    return {
      keyFeatures: "Key Features (মূল বৈশিষ্ট্যসমূহ):",
      specsOf: `Specifications of ${productName} (স্পেসিফিকেশন):`,
      benefitsUsability: "Benefits & Usability (উপকারিতা ও ব্যবহারযোগ্যতা):",
      whyChoose: "Why Choose This Product (কেন এই প্রোডাক্টটি বেছে নেবেন):",
      packaging: "Packaging Content (প্যাকেজে যা যা থাকছে):",
      howToUse: "How to Use (ব্যবহারবিধি):",
      storeTrust: `${brand} ডেলিভারি ও অর্ডার নিশ্চয়তা:`,
      specColLabel: "Specification",
      specColValue: "Details",
    };
  }

  if (layout === "classic-bilingual") {
    if (isEnglishOnly) {
      return {
        keyFeatures: "🔥 Key Features & Highlights",
        specsOf: `⚙️ Specifications of ${productName}`,
        benefitsUsability: "✨ Benefits & Everyday Usability",
        whyChoose: "🏆 Why Choose This Product?",
        packaging: "📦 Packaging Content (What's in the Box)",
        howToUse: "📖 How to Use",
        storeTrust: `✅ Why Buy From ${brand}?`,
        specColLabel: "Feature",
        specColValue: "Details",
      };
    }
    return {
      keyFeatures: "🔥 মূল বৈশিষ্ট্যসমূহ (Key Features)",
      specsOf: `⚙️ স্পেসিফিকেশন (Specifications of ${productName})`,
      benefitsUsability: "✨ উপকারিতা ও ব্যবহারযোগ্যতা (Benefits & Usability)",
      whyChoose: "🏆 কেন এই প্রোডাক্টটি বেছে নেবেন? (Why Choose This Product)",
      packaging: "📦 প্যাকেজে যা যা পাবেন (Packaging Content)",
      howToUse: "📖 যেভাবে ব্যবহার করবেন (How to Use)",
      storeTrust: `✅ কেন ${brand} থেকে নেবেন? (Why Buy From Us)`,
      specColLabel: "Feature",
      specColValue: "Details",
    };
  }

  if (layout === "spec-datasheet") {
    if (isEnglishOnly) {
      return {
        keyFeatures: "Core Architecture & Key Features",
        specsOf: `Technical Specifications — ${productName}`,
        benefitsUsability: "Performance, Benefits & Usability",
        whyChoose: "Why Choose This Model",
        packaging: "In the Box (Packaging Content)",
        howToUse: "Setup & Operating Guide",
        storeTrust: `${brand} Dispatch & Delivery Assurance`,
        specColLabel: "Parameter",
        specColValue: "Verified Specification",
      };
    }
    return {
      keyFeatures: isBanglaOnly ? "মূল প্রযুক্তিগত বৈশিষ্ট্য" : "মূল প্রযুক্তিগত বৈশিষ্ট্য (Key Features)",
      specsOf: isBanglaOnly ? `টেকনিক্যাল স্পেসিফিকেশন — ${productName}` : `টেকনিক্যাল স্পেসিফিকেশন (Specifications — ${productName})`,
      benefitsUsability: isBanglaOnly ? "ব্যবহারযোগ্যতা ও পারফরম্যান্স" : "ব্যবহারযোগ্যতা ও সুবিধা (Benefits & Usability)",
      whyChoose: isBanglaOnly ? "কেন এই মডেলটি সেরা পছন্দ" : "কেন এই মডেলটি বেছে নেবেন (Why Choose This Model)",
      packaging: isBanglaOnly ? "বক্স কনটেন্ট" : "বক্স কনটেন্ট (In the Box)",
      howToUse: isBanglaOnly ? "সেটআপ ও ব্যবহার গাইড" : "সেটআপ ও ব্যবহার গাইড (Setup Guide)",
      storeTrust: isBanglaOnly ? `${brand} ডেলিভারি ও অ্যাসুরেন্স` : `${brand} ডেলিভারি নিশ্চয়তা`,
      specColLabel: "Parameter",
      specColValue: "Specification",
    };
  }

  if (layout === "story-landing") {
    if (isEnglishOnly) {
      return {
        keyFeatures: "✨ Standout Key Features",
        specsOf: `Verified Specifications of ${productName}`,
        benefitsUsability: "Everyday Benefits & Usability",
        whyChoose: "Why Smart Shoppers Choose This Product",
        packaging: "Complete Packaging Content",
        howToUse: "Quick Setup & Usage",
        storeTrust: `Order Risk-Free from ${brand}`,
        specColLabel: "Attribute",
        specColValue: "Specification",
      };
    }
    return {
      keyFeatures: isBanglaOnly ? "✨ প্রোডাক্টটির বিশেষ ফিচারসমূহ" : "✨ বিশেষ ফিচারসমূহ (Standout Key Features)",
      specsOf: isBanglaOnly ? `যাচাইকৃত স্পেসিফিকেশন (${productName})` : `যাচাইকৃত স্পেসিফিকেশন (Verified Specs)`,
      benefitsUsability: isBanglaOnly ? "প্রতিদিনের জীবনে যেভাবে কাজে লাগবে" : "প্রতিদিনের উপকারিতা ও ব্যবহার (Benefits & Usability)",
      whyChoose: isBanglaOnly ? "কেন স্মার্ট ক্রেতারা এটি বেছে নিচ্ছেন?" : "কেন স্মার্ট ক্রেতারা এটি বেছে নিচ্ছেন? (Why Choose)",
      packaging: isBanglaOnly ? "প্যাকেজে যা যা পাচ্ছেন" : "প্যাকেজে যা যা পাচ্ছেন (Packaging Content)",
      howToUse: isBanglaOnly ? "সহজ ব্যবহারবিধি" : "সহজ ব্যবহারবিধি (Quick Setup)",
      storeTrust: isBanglaOnly ? `${brand} থেকে নিশ্চিন্তে অর্ডার করুন` : `${brand} থেকে নিশ্চিন্তে অর্ডার করুন`,
      specColLabel: "Attribute",
      specColValue: "Specification",
    };
  }

  if (isEnglishOnly) {
    return {
      keyFeatures: "Key Features",
      specsOf: `Specifications of ${productName}`,
      benefitsUsability: "Benefits & Usability",
      whyChoose: "Why Choose This Product",
      packaging: "Packaging Content",
      howToUse: "Care & Usage",
      storeTrust: `Available at ${brand}`,
      specColLabel: "Specification",
      specColValue: "Value",
    };
  }

  return {
    keyFeatures: isBanglaOnly ? "মূল বৈশিষ্ট্য" : "মূল বৈশিষ্ট্য (Key Features)",
    specsOf: isBanglaOnly ? `${productName} — স্পেসিফিকেশন` : `স্পেসিফিকেশন (Specifications of ${productName})`,
    benefitsUsability: isBanglaOnly ? "উপকারিতা ও ব্যবহার" : "উপকারিতা ও ব্যবহারযোগ্যতা (Benefits & Usability)",
    whyChoose: isBanglaOnly ? "কেন এটি বেছে নেবেন" : "কেন এই প্রোডাক্টটি বেছে নেবেন (Why Choose)",
    packaging: isBanglaOnly ? "প্যাকেজিং কনটেন্ট" : "প্যাকেজিং কনটেন্ট (Packaging Content)",
    howToUse: isBanglaOnly ? "ব্যবহার নির্দেশিকা" : "ব্যবহার নির্দেশিকা (Care & Usage)",
    storeTrust: isBanglaOnly ? `${brand} সার্ভিস নোট` : `${brand} ডেলিভারি নোট`,
    specColLabel: "Specification",
    specColValue: "Value",
  };
}

export function renderDescriptionLayoutHtml(
  deliverables: Deliverables,
  identity: ProductIdentity,
  input: Pick<GenerationRequestInputs, "brand" | "languageMix"> & { tone?: Tone },
  layout: DescriptionLayout = "editorial-pro"
): string {
  const theme = LAYOUT_THEMES[layout] || LAYOUT_THEMES["editorial-pro"];
  const productName = identity.productName || deliverables.shortTitle || "Product";
  const brand = input.brand || "Projukti";
  const mix = input.languageMix || "60-40";
  const rawLabels = sectionLabels(layout, productName, brand, mix);
  const labels: SectionLabels = {
    ...rawLabels,
    keyFeatures: stripLeadingEmoji(rawLabels.keyFeatures, input.tone),
    specsOf: stripLeadingEmoji(rawLabels.specsOf, input.tone),
    benefitsUsability: stripLeadingEmoji(rawLabels.benefitsUsability, input.tone),
    whyChoose: stripLeadingEmoji(rawLabels.whyChoose, input.tone),
    packaging: stripLeadingEmoji(rawLabels.packaging, input.tone),
    howToUse: stripLeadingEmoji(rawLabels.howToUse, input.tone),
    storeTrust: stripLeadingEmoji(rawLabels.storeTrust, input.tone),
  };

  const overview = deriveOverview(deliverables, productName, brand, mix);
  const features = deriveKeyFeatures(deliverables);
  const whyChoose = deriveWhyChoose(deliverables, brand, mix);
  const benefits = deliverables.bullets.length ? deliverables.bullets : deliverables.highlights;
  const specs = dedupeSpecs(deliverables.specs, 16);
  const packages = dedupePackageContents(
    deliverables.packageContents,
    productName,
    identity.model
  )
    .map(formatPackageLine)
    .filter(Boolean);
  const steps = deliverables.howToUse;
  const assurance = deriveClosingCta(deliverables, brand, mix);

  const featureItemsHtml = features
    .map(
      (feature) =>
        `<li style="${theme.li}"><strong>${escapeHtml(feature.title)}:</strong> ${escapeHtml(feature.detail)}</li>`
    )
    .join("\n");

  const specListHtml = specs
    .map((spec) => `<li style="${theme.li}"><strong>${escapeHtml(spec.label)}:</strong> ${escapeHtml(spec.value)}</li>`)
    .join("\n");

  const specTableHtml = `<table style="${theme.table}">
<thead><tr><th style="${theme.th}">${escapeHtml(labels.specColLabel)}</th><th style="${theme.th}">${escapeHtml(labels.specColValue)}</th></tr></thead>
<tbody>
${specs.map((spec) => `<tr><td style="${theme.td}"><strong>${escapeHtml(spec.label)}</strong></td><td style="${theme.td}">${escapeHtml(spec.value)}</td></tr>`).join("\n")}
</tbody>
</table>`;

  const benefitsHtml = benefits.map((item) => `<li style="${theme.li}">${escapeHtml(item)}</li>`).join("\n");
  const whyChooseHtml = whyChoose.map((item) => `<li style="${theme.li}">${escapeHtml(item)}</li>`).join("\n");
  const packageHtml = packages.map((item) => `<li style="${theme.li}">${escapeHtml(item)}</li>`).join("\n");
  const stepsHtml = steps.map((step) => `<li style="${theme.li}">${escapeHtml(step)}</li>`).join("\n");
  const highlightStrip = deliverables.highlights.length
    ? `<div style="${theme.callout}"><strong>${mix === "bangla" ? "হাইলাইটস:" : "At a Glance:"}</strong> ${deliverables.highlights.map(escapeHtml).join(" • ")}</div>`
    : "";

  if (layout === "editorial-pro") {
    return [
      `<h2 style="${theme.h2}">${escapeHtml(deliverables.seoTitle)}</h2>`,
      `<p style="${theme.p}">${escapeHtml(overview)}</p>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.keyFeatures)}</h3>`,
      `<ul style="${theme.ul}">\n${featureItemsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.specsOf)}</h3>`,
      `<ul style="${theme.ul}">\n${specListHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.benefitsUsability)}</h3>`,
      `<ul style="${theme.ul}">\n${benefitsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.whyChoose)}</h3>`,
      `<ul style="${theme.ul}">\n${whyChooseHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.packaging)}</h3>`,
      `<ul style="${theme.ul}">\n${packageHtml}\n</ul>`,
      steps.length ? `<h3 style="${theme.h3}">${escapeHtml(labels.howToUse)}</h3>\n<ol style="${theme.ol}">\n${stepsHtml}\n</ol>` : "",
      `<p style="${theme.callout}">${escapeHtml(assurance)}</p>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (layout === "spec-datasheet") {
    return [
      `<h2 style="${theme.h2}">${escapeHtml(deliverables.seoTitle)}</h2>`,
      `<p style="${theme.p}">${escapeHtml(overview)}</p>`,
      highlightStrip,
      `<h3 style="${theme.h3}">${escapeHtml(labels.specsOf)}</h3>`,
      specTableHtml,
      `<h3 style="${theme.h3}">${escapeHtml(labels.keyFeatures)}</h3>`,
      `<ul style="${theme.ul}">\n${featureItemsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.benefitsUsability)}</h3>`,
      `<ul style="${theme.ul}">\n${benefitsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.whyChoose)}</h3>`,
      `<ul style="${theme.ul}">\n${whyChooseHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.packaging)}</h3>`,
      `<ul style="${theme.ul}">\n${packageHtml}\n</ul>`,
      steps.length ? `<h3 style="${theme.h3}">${escapeHtml(labels.howToUse)}</h3>\n<ol style="${theme.ol}">\n${stepsHtml}\n</ol>` : "",
      `<p style="${theme.p}">${escapeHtml(assurance)}</p>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (layout === "story-landing") {
    return [
      `<h2 style="${theme.h2}">${escapeHtml(deliverables.seoTitle)}</h2>`,
      `<p style="${theme.p}">${escapeHtml(overview)}</p>`,
      highlightStrip,
      `<h3 style="${theme.h3}">${escapeHtml(labels.keyFeatures)}</h3>`,
      `<ul style="${theme.ul}">\n${featureItemsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.benefitsUsability)}</h3>`,
      `<ul style="${theme.ul}">\n${benefitsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.whyChoose)}</h3>`,
      `<ul style="${theme.ul}">\n${whyChooseHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.specsOf)}</h3>`,
      specTableHtml,
      `<h3 style="${theme.h3}">${escapeHtml(labels.packaging)}</h3>`,
      `<ul style="${theme.ul}">\n${packageHtml}\n</ul>`,
      steps.length ? `<h3 style="${theme.h3}">${escapeHtml(labels.howToUse)}</h3>\n<ol style="${theme.ol}">\n${stepsHtml}\n</ol>` : "",
      `<div style="${theme.callout}"><strong>${escapeHtml(labels.storeTrust)}</strong><br/>${escapeHtml(assurance)}</div>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (layout === "minimal-clean") {
    return [
      `<h2 style="${theme.h2}">${escapeHtml(deliverables.seoTitle)}</h2>`,
      `<p style="${theme.p}">${escapeHtml(overview)}</p>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.keyFeatures)}</h3>`,
      `<ul style="${theme.ul}">\n${featureItemsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.specsOf)}</h3>`,
      specTableHtml,
      `<h3 style="${theme.h3}">${escapeHtml(labels.benefitsUsability)}</h3>`,
      `<ul style="${theme.ul}">\n${benefitsHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.whyChoose)}</h3>`,
      `<ul style="${theme.ul}">\n${whyChooseHtml}\n</ul>`,
      `<h3 style="${theme.h3}">${escapeHtml(labels.packaging)}</h3>`,
      `<ul style="${theme.ul}">\n${packageHtml}\n</ul>`,
      steps.length ? `<h3 style="${theme.h3}">${escapeHtml(labels.howToUse)}</h3>\n<ol style="${theme.ol}">\n${stepsHtml}\n</ol>` : "",
      `<p style="${theme.callout}">${escapeHtml(assurance)}</p>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // classic-bilingual
  return [
    `<h2 style="${theme.h2}">${escapeHtml(deliverables.seoTitle)}</h2>`,
    `<p style="${theme.p}">${escapeHtml(overview)}</p>`,
    `<h3 style="${theme.h3}">${escapeHtml(labels.keyFeatures)}</h3>`,
    `<ul style="${theme.ul}">\n${featureItemsHtml}\n</ul>`,
    `<h3 style="${theme.h3}">${escapeHtml(labels.specsOf)}</h3>`,
    specTableHtml,
    `<h3 style="${theme.h3}">${escapeHtml(labels.benefitsUsability)}</h3>`,
    `<ul style="${theme.ul}">\n${benefitsHtml}\n</ul>`,
    `<h3 style="${theme.h3}">${escapeHtml(labels.whyChoose)}</h3>`,
    `<ul style="${theme.ul}">\n${whyChooseHtml}\n</ul>`,
    `<h3 style="${theme.h3}">${escapeHtml(labels.packaging)}</h3>`,
    `<ul style="${theme.ul}">\n${packageHtml}\n</ul>`,
    steps.length ? `<h3 style="${theme.h3}">${escapeHtml(labels.howToUse)}</h3>\n<ol style="${theme.ol}">\n${stepsHtml}\n</ol>` : "",
    `<h3 style="${theme.h3}">${escapeHtml(labels.storeTrust)}</h3>`,
    `<p style="${theme.p}">${escapeHtml(assurance)}</p>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function renderDescriptionLayoutPlainText(
  deliverables: Deliverables,
  identity: ProductIdentity,
  input: Pick<GenerationRequestInputs, "brand" | "languageMix"> & { tone?: Tone },
  layout: DescriptionLayout = "editorial-pro"
): string {
  const productName = identity.productName || deliverables.shortTitle || "Product";
  const brand = input.brand || "Projukti";
  const mix = input.languageMix || "60-40";
  const rawLabels = sectionLabels(layout, productName, brand, mix);
  const labels: SectionLabels = {
    ...rawLabels,
    keyFeatures: stripLeadingEmoji(rawLabels.keyFeatures, input.tone),
    specsOf: stripLeadingEmoji(rawLabels.specsOf, input.tone),
    benefitsUsability: stripLeadingEmoji(rawLabels.benefitsUsability, input.tone),
    whyChoose: stripLeadingEmoji(rawLabels.whyChoose, input.tone),
    packaging: stripLeadingEmoji(rawLabels.packaging, input.tone),
    howToUse: stripLeadingEmoji(rawLabels.howToUse, input.tone),
    storeTrust: stripLeadingEmoji(rawLabels.storeTrust, input.tone),
  };
  const overview = stripTags(deriveOverview(deliverables, productName, brand, mix));
  const features = deriveKeyFeatures(deliverables);
  const whyChoose = deriveWhyChoose(deliverables, brand, mix);
  const benefits = deliverables.bullets.length ? deliverables.bullets : deliverables.highlights;
  const specs = dedupeSpecs(deliverables.specs, 16);
  const packages = dedupePackageContents(
    deliverables.packageContents,
    productName,
    identity.model
  )
    .map(formatPackageLine)
    .filter(Boolean);
  const assurance = deriveClosingCta(deliverables, brand, mix);

  const lines: string[] = [deliverables.seoTitle, overview, ""];

  if (layout === "spec-datasheet") {
    lines.push(labels.specsOf);
    specs.forEach((spec) => lines.push(`${spec.label}: ${spec.value}`));
    lines.push("", labels.keyFeatures);
    features.forEach((f) => lines.push(`${f.title}: ${f.detail}`));
  } else {
    lines.push(labels.keyFeatures);
    features.forEach((f) => lines.push(`${f.title}: ${f.detail}`));
    lines.push("", labels.specsOf);
    specs.forEach((spec) => lines.push(`${spec.label}: ${spec.value}`));
  }

  lines.push("", labels.benefitsUsability);
  benefits.forEach((b) => lines.push(`• ${b}`));

  lines.push("", labels.whyChoose);
  whyChoose.forEach((w) => lines.push(`• ${w}`));

  lines.push("", labels.packaging);
  packages.forEach((p) => lines.push(p));

  if (deliverables.howToUse.length) {
    lines.push("", labels.howToUse);
    deliverables.howToUse.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
  }

  lines.push("", assurance);
  return lines.join("\n");
}

export function layoutPromptRecipe(
  layout: DescriptionLayout,
  brand: string,
  productName: string,
  mix: LanguageMix
): string {
  const theme = LAYOUT_THEMES[layout] || LAYOUT_THEMES["editorial-pro"];
  const labels = sectionLabels(layout, productName, brand, mix);

  if (layout === "editorial-pro") {
    return `LAYOUT: BD MARKETPLACE EDITORIAL PRO (copy these EXACT inline styles onto every HTML tag — Shopify / WooCommerce / WordPress safe):
1. <h2 style="${theme.h2}">[seoTitle]</h2>
2. <p style="${theme.p}">[overview: 2–3 vivid, factual sentences introducing the product, its core function/design, and primary use cases]</p>
3. <h3 style="${theme.h3}">${labels.keyFeatures}</h3>
   <ul style="${theme.ul}">
     <li style="${theme.li}"><strong>[Feature Title]:</strong> [2 rich, specific sentences explaining the real feature, how it works, and how it improves daily life/space]</li>
     (Include 6–7 distinct, substantive Key Features grounded strictly in verified product facts!)
   </ul>
4. <h3 style="${theme.h3}">${labels.specsOf}</h3>
   <ul style="${theme.ul}">
     <li style="${theme.li}"><strong>[Spec Label]:</strong> [Exact Verified Value]</li>
     (Include ALL verified specs: Material, Size/Dimensions, Power/Wattage, Voltage, Power Source/Battery, Modes/Capacity, Control Method, Range/Connectivity, etc.)
   </ul>
5. <h3 style="${theme.h3}">${labels.benefitsUsability}</h3>
   <ul style="${theme.ul}">
     <li style="${theme.li}">[Crisp practical usability & buyer benefit statement]</li>
     (Include 5–6 items)
   </ul>
6. <h3 style="${theme.h3}">${labels.whyChoose}</h3>
   <ul style="${theme.ul}">
     <li style="${theme.li}">[Compelling differentiation: build + aesthetics, energy/safety, versatility, gifting or everyday value]</li>
     (Include 4–5 items)
   </ul>
7. <h3 style="${theme.h3}">${labels.packaging}</h3>
   <ul style="${theme.ul}">
     <li style="${theme.li}">1 x [Exact Main Product Name]</li>
     <li style="${theme.li}">1 x [Included Cable / Accessory / Remote / Manual — only confirmed box items]</li>
   </ul>
8. <p style="${theme.callout}">[Closing ordering & Cash-on-Delivery reassurance mentioning "${brand}"]</p>`;
  }

  if (layout === "spec-datasheet") {
    return `LAYOUT: TECHNICAL SPEC MATRIX (specs-first gadget/electronics datasheet — copy these EXACT inline styles onto every HTML tag):
1. <h2 style="${theme.h2}">[seoTitle]</h2>
2. <p style="${theme.p}">[Executive technical & practical overview paragraph]</p>
3. <div style="${theme.callout}"><strong>At a Glance:</strong> [4–5 key spec highlights separated by " • "]</div>
4. <h3 style="${theme.h3}">${labels.specsOf}</h3>
   <table style="${theme.table}"><thead><tr><th style="${theme.th}">${labels.specColLabel}</th><th style="${theme.th}">${labels.specColValue}</th></tr></thead><tbody><tr><td style="${theme.td}"><strong>[Label]</strong></td><td style="${theme.td}">[Verified Value]</td></tr></tbody></table>
5. <h3 style="${theme.h3}">${labels.keyFeatures}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}"><strong>[Feature Title]:</strong> [Detailed engineering & usage explanation]</li> (5–7 items)</ul>
6. <h3 style="${theme.h3}">${labels.benefitsUsability}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Practical usability & compatibility point]</li> (5–6 items)</ul>
7. <h3 style="${theme.h3}">${labels.whyChoose}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Why choose this model]</li> (4–5 items)</ul>
8. <h3 style="${theme.h3}">${labels.packaging}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">1 x [Confirmed Box Item]</li></ul>
9. <h3 style="${theme.h3}">${labels.howToUse}</h3>
   <ol style="${theme.ol}"><li style="${theme.li}">[Setup step]</li></ol>
10. <p style="${theme.p}">[Closing dispatch & COD note mentioning "${brand}"]</p>`;
  }

  if (layout === "story-landing") {
    return `LAYOUT: CONVERSION STORY FUNNEL (direct-response landing page — copy these EXACT inline styles onto every HTML tag):
1. <h2 style="${theme.h2}">[seoTitle]</h2>
2. <p style="${theme.p}">[Relatable buyer problem -> immediate everyday transformation hook]</p>
3. <div style="${theme.callout}"><strong>Quick Highlights:</strong> [Top 4–5 outcome chips separated by " • "]</div>
4. <h3 style="${theme.h3}">${labels.keyFeatures}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}"><strong>[Feature Title]:</strong> [2 vivid, factual sentences connecting product mechanics to buyer outcome]</li> (5–7 items)</ul>
5. <h3 style="${theme.h3}">${labels.benefitsUsability}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Everyday scenario & benefit]</li> (5–6 items)</ul>
6. <h3 style="${theme.h3}">${labels.whyChoose}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Value, reliability, safety or giftability reason]</li> (4–5 items)</ul>
7. <h3 style="${theme.h3}">${labels.specsOf}</h3>
   <table style="${theme.table}"><thead><tr><th style="${theme.th}">${labels.specColLabel}</th><th style="${theme.th}">${labels.specColValue}</th></tr></thead><tbody><tr><td style="${theme.td}"><strong>[Label]</strong></td><td style="${theme.td}">[Verified Value]</td></tr></tbody></table>
8. <h3 style="${theme.h3}">${labels.packaging}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">1 x [Confirmed Box Item]</li></ul>
9. <div style="${theme.callout}"><strong>${labels.storeTrust}</strong><br/>[Cash on delivery & parcel inspection CTA mentioning "${brand}"]</div>`;
  }

  if (layout === "minimal-clean") {
    return `LAYOUT: CLEAN BOUTIQUE EDITORIAL (refined, zero emojis in headings — copy these EXACT inline styles onto every HTML tag):
1. <h2 style="${theme.h2}">[seoTitle]</h2>
2. <p style="${theme.p}">[Refined 2–3 sentence editorial product overview]</p>
3. <h3 style="${theme.h3}">${labels.keyFeatures}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}"><strong>[Feature Title]:</strong> [2 calm, precise sentences]</li> (5–6 items)</ul>
4. <h3 style="${theme.h3}">${labels.specsOf}</h3>
   <table style="${theme.table}"><thead><tr><th style="${theme.th}">${labels.specColLabel}</th><th style="${theme.th}">${labels.specColValue}</th></tr></thead><tbody><tr><td style="${theme.td}"><strong>[Label]</strong></td><td style="${theme.td}">[Verified Value]</td></tr></tbody></table>
5. <h3 style="${theme.h3}">${labels.benefitsUsability}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Benefit & usability statement]</li> (5–6 items)</ul>
6. <h3 style="${theme.h3}">${labels.whyChoose}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Design, craftsmanship & value point]</li> (4–5 items)</ul>
7. <h3 style="${theme.h3}">${labels.packaging}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">1 x [Confirmed Box Item]</li></ul>
8. <p style="${theme.callout}">[Understated delivery & ordering note mentioning "${brand}"]</p>`;
  }

  // classic-bilingual
  return `LAYOUT: CLASSIC BILINGUAL STOREFRONT (copy these EXACT inline styles onto every HTML tag):
1. <h2 style="${theme.h2}">[seoTitle]</h2>
2. <p style="${theme.p}">[Engaging opening hook paragraph]</p>
3. <h3 style="${theme.h3}">${labels.keyFeatures}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}"><strong>[Feature Title]:</strong> [2 detailed sentences grounded in verified specs]</li> (5–7 items)</ul>
4. <h3 style="${theme.h3}">${labels.specsOf}</h3>
   <table style="${theme.table}"><tbody><tr><th style="${theme.th}">${labels.specColLabel}</th><th style="${theme.th}">${labels.specColValue}</th></tr><tr><td style="${theme.td}">[Label]</td><td style="${theme.td}">[Verified Value]</td></tr></tbody></table>
5. <h3 style="${theme.h3}">${labels.benefitsUsability}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Everyday usability & benefit bullet]</li> (5–6 items)</ul>
6. <h3 style="${theme.h3}">${labels.whyChoose}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">[Why choose this product]</li> (4–5 items)</ul>
7. <h3 style="${theme.h3}">${labels.packaging}</h3>
   <ul style="${theme.ul}"><li style="${theme.li}">1 x [Confirmed Box Item]</li></ul>
8. <h3 style="${theme.h3}">${labels.howToUse}</h3>
   <ol style="${theme.ol}"><li style="${theme.li}">[Step]</li></ol>
9. <h3 style="${theme.h3}">${labels.storeTrust}</h3>
   <p style="${theme.p}">[Closing COD & parcel-check reassurance + CTA mentioning "${brand}"]</p>`;
}
