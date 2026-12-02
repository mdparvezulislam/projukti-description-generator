import type { GenerationResult } from "../types";
import { getLayoutMeta } from "./layouts";

export function safeFilename(value: string, fallback = "product-listing"): string {
  const base = value
    .normalize("NFKD")
    .replace(/[^\w\u0980-\u09FF-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70)
    .toLowerCase();
  return base || fallback;
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function resultToJson(result: GenerationResult): string {
  return JSON.stringify(result, null, 2);
}

export function resultToHtmlDocument(result: GenerationResult): string {
  const { seoTitle, metaDescription, formattedHtml } = result.deliverables;
  return `<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(seoTitle)}</title>
<meta name="description" content="${escapeHtml(metaDescription)}" />
</head>
<body style="margin:0;padding:32px 18px;background:#f7f5f1;font-family:Inter,'Hind Siliguri',system-ui,sans-serif;">
<main style="max-width:860px;margin:0 auto;background:#fff;padding:40px 32px;border:2px solid #0b0b0f;">
${formattedHtml}
</main>
</body>
</html>`;
}

export function resultToMarkdown(result: GenerationResult): string {
  const d = result.deliverables;
  const lines: string[] = [];
  lines.push(`# ${d.seoTitle}`, "");
  if (d.tagline) lines.push(`> ${d.tagline}`, "");
  lines.push(`**Brand:** ${result.input.brand}  `);
  lines.push(`**Category:** ${result.identity.category}  `);
  lines.push(`**Layout:** ${getLayoutMeta(result.input.layoutStyle).label}  `);
  lines.push(`**Language mix:** ${result.quality.languageRatio.bangla}% Bangla / ${result.quality.languageRatio.english}% English  `);
  lines.push(`**Quality score:** ${result.quality.score}/100`, "");
  if (d.overview) {
    lines.push("## Overview", d.overview, "");
  }
  lines.push("## Highlights");
  d.highlights.forEach((highlight) => lines.push(`- ${highlight}`));
  if (d.keyFeatures && d.keyFeatures.length) {
    lines.push("", "## Key Features");
    d.keyFeatures.forEach((feature) => lines.push(`- **${feature.title}:** ${feature.detail}`));
  }
  lines.push("", `## Specifications of ${result.identity.productName}`);
  lines.push("| Specification | Details |", "| --- | --- |");
  d.specs.forEach((spec) => lines.push(`| ${spec.label} | ${spec.value} |`));
  lines.push("", "## Benefits & Usability");
  d.bullets.forEach((bullet) => lines.push(`- ${bullet}`));
  if (d.whyChoose && d.whyChoose.length) {
    lines.push("", "## Why Choose This Product");
    d.whyChoose.forEach((reason) => lines.push(`- ${reason}`));
  }
  lines.push("", "## Packaging Content");
  d.packageContents.forEach((item) => lines.push(`- ${item}`));
  lines.push("", "## How to Use");
  d.howToUse.forEach((step, index) => lines.push(`${index + 1}. ${step}`));
  if (d.faq.length) {
    lines.push("", "## FAQ");
    d.faq.forEach((item) => lines.push(`**${item.question}**`, "", item.answer, ""));
  }
  lines.push("", "## SEO pack");
  lines.push(`- **SEO title:** ${d.seoTitle}`);
  lines.push(`- **Meta title:** ${d.metaTitle}`);
  lines.push(`- **Meta description:** ${d.metaDescription}`);
  lines.push(`- **Slug:** /${d.slug}`);
  lines.push(`- **Focus keywords:** ${d.focusKeywords.join(", ")}`);
  lines.push(`- **Tags:** ${d.tags.join(", ")}`);
  lines.push(`- **Image alt text:** ${d.imageAltText}`);
  lines.push("", "## Social captions");
  lines.push("### Facebook", d.social.facebook, "");
  lines.push("### Instagram", d.social.instagram, "");
  lines.push("### WhatsApp", d.social.whatsapp, "");
  lines.push("", "## Description (plain text)", d.plainText);
  return lines.join("\n");
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

export function resultToCsv(result: GenerationResult): string {
  const d = result.deliverables;
  const headers = [
    "product",
    "brand",
    "category",
    "layout_style",
    "seo_title",
    "short_title",
    "slug",
    "meta_title",
    "meta_description",
    "tagline",
    "overview",
    "focus_keywords",
    "tags",
    "highlights",
    "key_features",
    "benefits_usability",
    "why_choose",
    "specs",
    "package_contents",
    "how_to_use",
    "faq",
    "image_alt_text",
    "social_facebook",
    "social_instagram",
    "social_whatsapp",
    "description_html",
    "description_text",
    "quality_score",
    "language_bangla",
    "language_english",
    "mode",
    "generated_at",
  ];
  const values = [
    result.identity.productName,
    result.input.brand,
    result.identity.category,
    result.input.layoutStyle || "editorial-pro",
    d.seoTitle,
    d.shortTitle,
    d.slug,
    d.metaTitle,
    d.metaDescription,
    d.tagline,
    d.overview || "",
    d.focusKeywords.join(", "),
    d.tags.join(", "),
    d.highlights.join(" | "),
    (d.keyFeatures || []).map((f) => `${f.title}: ${f.detail}`).join(" | "),
    d.bullets.join(" | "),
    (d.whyChoose || []).join(" | "),
    d.specs.map((spec) => `${spec.label}: ${spec.value}`).join(" | "),
    d.packageContents.join(" | "),
    d.howToUse.join(" | "),
    d.faq.map((item) => `${item.question} → ${item.answer}`).join(" | "),
    d.imageAltText,
    d.social.facebook,
    d.social.instagram,
    d.social.whatsapp,
    d.formattedHtml,
    d.plainText,
    String(result.quality.score),
    String(result.quality.languageRatio.bangla),
    String(result.quality.languageRatio.english),
    result.meta.mode,
    result.meta.generatedAt,
  ];
  return `${headers.map(csvCell).join(",")}\n${values.map(csvCell).join(",")}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
