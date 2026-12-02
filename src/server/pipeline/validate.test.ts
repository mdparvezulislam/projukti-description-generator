import test from "node:test";
import assert from "node:assert/strict";
import type { GenerationRequestInputs, ProductIdentity, ResearchBrief } from "../../types";
import { LAYOUT_OPTIONS, renderDescriptionLayoutHtml, renderDescriptionLayoutPlainText } from "../../lib/layouts";
import { buildDemoBundle, parseHints } from "./demo";
import { normalizeDeliverables, runDeterministicQuality } from "./validate";
import { normalizeDescriptionHtml, containsInlineStyles, STYLE } from "../lib/html";

const request: GenerationRequestInputs = {
  productContent: "T800 Ultra Smartwatch",
  brand: "NN Enterprise",
  tone: "persuasive",
  length: "standard",
  languageMix: "60-40",
  deepResearch: true,
};

const identity: ProductIdentity = {
  productName: "T800 Ultra Smartwatch",
  brand: null,
  model: "T800",
  category: "Smartwatches",
  subcategory: null,
  confidence: 0.8,
  detectedFrom: "both",
  visualNotes: ["black strap"],
  specs: [
    { label: "Battery", value: "500 mAh" },
    { label: "Display", value: "1.99 inch" },
  ],
  uncertainties: [],
  searchQueries: ["T800 Ultra price bd"],
};

const research: ResearchBrief = {
  summary: "Buyers compare battery life and Bluetooth calling.",
  searchQueries: ["T800 Ultra price bd"],
  engine: "Google Search (Gemini grounding)",
  sources: [{ title: "Example", url: "https://example.com/t800", domain: "example.com" }],
  deepReadCount: 1,
  marketInsights: ["COD matters"],
  competitorTitles: ["T800 Ultra Price in Bangladesh"],
  keywords: [{ keyword: "t800 ultra price in bangladesh", intent: "local" }],
  priceHintBDT: "৳2,450 – ৳2,890",
  commonSpecs: [{ label: "Bluetooth", value: "5.3" }],
  buyerQuestions: ["Is COD available?"],
  claimsToAvoid: ["100% original"],
  verifiedFacts: ["Bluetooth 5.3"],
  groundingUsed: true,
  researchedAt: new Date().toISOString(),
};

function goodHtml(): string {
  return `<h2 style="${STYLE.h2}">T800 Ultra Smartwatch — Bluetooth Calling Watch for Bangladesh</h2>
<p style="${STYLE.p}">আপনি কি ভালো একটি স্মার্টওয়াচ খুঁজছেন? T800 Ultra নিয়ে এলো টেকসই বিল্ড ও Bluetooth কলিং সুবিধা, প্রতিদিনের ব্যবহারের জন্য দারুণ একটি পছন্দ।</p>
<h3 style="${STYLE.h3}">🔥 কেন এই প্রোডাক্টটি নেবেন? (Why Buy This Product?)</h3>
<ul style="${STYLE.ul}"><li style="${STYLE.li}"><strong>Battery:</strong> 500 mAh দীর্ঘস্থায়ী ব্যাটারি</li><li style="${STYLE.li}">Bluetooth কলিং সুবিধা</li></ul>
<h3 style="${STYLE.h3}">⚙️ স্পেসিফিকেশন (Specifications)</h3>
<table style="${STYLE.table}"><tbody><tr><th style="${STYLE.th}">Feature</th><th style="${STYLE.th}">Details</th></tr><tr><td style="${STYLE.td}">Display</td><td style="${STYLE.td}">1.99 inch</td></tr></tbody></table>
<h3 style="${STYLE.h3}">📦 প্যাকেজে যা যা পাবেন (What's in the Box)</h3>
<ul style="${STYLE.ul}"><li style="${STYLE.li}">ওয়াচ</li><li style="${STYLE.li}">চার্জিং কেবল</li></ul>
<h3 style="${STYLE.h3}">📖 যেভাবে ব্যবহার করবেন (How to Use)</h3>
<ol style="${STYLE.ol}"><li style="${STYLE.li}">চার্জ করুন</li><li style="${STYLE.li}">অ্যাপে কানেক্ট করুন</li></ol>
<h3 style="${STYLE.h3}">✅ কেন NN Enterprise থেকে নেবেন? (Why Buy From Us)</h3>
<p style="${STYLE.p}">সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা। অর্ডার করতে মেসেজ দিন।</p>`;
}

function goodPlain(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function goodDeliverables() {
  const html = normalizeDescriptionHtml(goodHtml());
  const plain = goodPlain(html);
  return {
    seoTitle: "T800 Ultra Smartwatch — Bluetooth Calling Watch for Bangladesh",
    shortTitle: "T800 Ultra Smartwatch",
    slug: "t800-ultra-smartwatch",
    metaTitle: "T800 Ultra Smartwatch — Bluetooth Calling in Bangladesh",
    metaDescription:
      "T800 Ultra Smartwatch with Bluetooth calling, 1.99 inch HD display and 500mAh battery. Cash on delivery available across Bangladesh — order today.",
    tagline: "প্রিমিয়াম স্মার্টওয়াচ, সারা বাংলাদেশে ডেলিভারি",
    focusKeywords: ["t800 ultra price in bangladesh", "smartwatch bd", "bluetooth calling watch"],
    tags: ["smartwatch", "t800", "NN Enterprise", "bangladesh", "cash on delivery"],
    highlights: ["500 mAh battery", "Bluetooth calling", "IP67", "COD available"],
    bullets: ["দীর্ঘস্থায়ী 500 mAh ব্যাটারি", "Bluetooth কলিং সুবিধা", "IP67 ওয়াটার রেজিস্ট্যান্স"],
    formattedHtml: html,
    plainText: plain,
    specs: [
      { label: "Battery", value: "500 mAh" },
      { label: "Display", value: "1.99 inch" },
      { label: "Bluetooth", value: "5.3" },
      { label: "Water resistance", value: "IP67" },
    ],
    packageContents: ["1× T800 Ultra", "চার্জিং কেবল"],
    howToUse: ["চার্জ করুন", "অ্যাপে কানেক্ট করুন"],
    faq: [
      { question: "ক্যাশ অন ডেলিভারি আছে?", answer: "জি, সারা বাংলাদেশে ক্যাশ অন ডেলিভারি আছে।" },
      { question: "ওয়ারেন্টি আছে?", answer: "ওয়ারেন্টির বিস্তারিত সেলার নোটে দেওয়া আছে।" },
      { question: "ডেলিভারি কত দিনে?", answer: "ঢাকায় ১–২ দিন, ঢাকার বাইরে ২–৪ দিন।" },
      { question: "বক্সে কী থাকবে?", answer: "ওয়াচ ও চার্জিং কেবল থাকবে।" },
    ],
    imageAltText: "T800 Ultra Smartwatch with black strap — Bluetooth calling smartwatch",
    social: { facebook: "fb caption", instagram: "ig caption", whatsapp: "wa message" },
  };
}

test("normalizeDescriptionHtml keeps inline styles but strips scripts and event handlers", () => {
  const dirty = `<h2 style="color:red">Title</h2><script>alert(1)</script><p onclick="x()">Text</p><img src=x onerror="y()"><a href="javascript:alert(1)">bad</a>`;
  const clean = normalizeDescriptionHtml(dirty);
  assert.ok(!/<script/i.test(clean));
  assert.ok(!/onclick/i.test(clean));
  assert.ok(!/onerror/i.test(clean));
  assert.ok(!/javascript:/i.test(clean));
  assert.match(clean, /<h2[^>]*style="color:red"/);
});

test("normalizeDescriptionHtml injects missing styles on block tags", () => {
  const clean = normalizeDescriptionHtml("<h2>Title</h2><p>Body</p><ul><li>One</li></ul>");
  assert.ok(containsInlineStyles(clean));
  assert.match(clean, /<h2[^>]*style=/);
});

test("normalizeDeliverables repairs sparse model output into a complete listing", () => {
  const normalized = normalizeDeliverables(
    {
      seoTitle: "  ",
      formattedHtml: "<h2>Title</h2><p>hello</p>",
      plainText: "",
      specs: [],
      faq: [],
    },
    identity,
    request,
    research
  );
  assert.ok(normalized.seoTitle.length > 5);
  assert.ok(normalized.slug.length > 2);
  assert.ok(normalized.metaDescription.length >= 120);
  assert.ok(normalized.metaDescription.length <= 165);
  assert.ok(normalized.specs.length >= 2);
  assert.ok(normalized.formattedHtml.length > 0);
  assert.ok(normalized.plainText.length > 0);
  assert.ok(normalized.focusKeywords.length >= 3);
  assert.ok(normalized.tags.length >= 5);
  assert.ok(normalized.social.facebook.length > 0);
  assert.ok(normalized.imageAltText.length > 0);
});

test("runDeterministicQuality scores a strong listing highly", () => {
  const deliverables = goodDeliverables();
  const quality = runDeterministicQuality({ deliverables, identity, research, request });
  const failures = quality.checks.filter((check) => check.status === "fail");
  assert.deepEqual(failures, [], JSON.stringify(failures));
  assert.ok(quality.score >= 85, `score was ${quality.score}`);
  assert.ok(quality.languageRatio.bangla > 20);
  assert.ok(quality.wordCount > 40);
});

test("runDeterministicQuality catches bad markup, placeholders and markdown", () => {
  const deliverables = goodDeliverables();
  deliverables.formattedHtml = `<h2>${deliverables.seoTitle}</h2><p>Hello [Product Name] **bold**</p>`;
  deliverables.plainText = "Hello [Product Name] **bold**";
  deliverables.faq = [];
  deliverables.specs = [];
  const quality = runDeterministicQuality({ deliverables, identity, research, request });
  const failedIds = quality.checks.filter((check) => check.status === "fail").map((check) => check.id);
  assert.ok(failedIds.includes("html-inline-styles") || failedIds.includes("structure"));
  assert.ok(failedIds.includes("no-placeholders"));
  assert.ok(quality.score < 70);
});

test("runDeterministicQuality flags absolute claims unless allowed", () => {
  const deliverables = goodDeliverables();
  deliverables.plainText += " 100% original guaranteed.";
  const flagged = runDeterministicQuality({ deliverables, identity, research, request });
  const compliance = flagged.checks.find((check) => check.id === "compliance");
  assert.equal(compliance?.status, "warn");
  const allowed = runDeterministicQuality({
    deliverables,
    identity,
    research,
    request,
    allowAbsoluteClaims: true,
  });
  assert.equal(allowed.checks.find((check) => check.id === "compliance")?.status, "pass");
});

test("all 5 description layouts render valid inline-styled HTML and pass deterministic checks", () => {
  const base = normalizeDeliverables(goodDeliverables(), identity, request, research);
  for (const option of LAYOUT_OPTIONS) {
    const html = normalizeDescriptionHtml(
      renderDescriptionLayoutHtml(base, identity, { brand: request.brand, languageMix: "60-40" }, option.value)
    );
    const plain = renderDescriptionLayoutPlainText(
      base,
      identity,
      { brand: request.brand, languageMix: "60-40" },
      option.value
    );
    assert.ok(containsInlineStyles(html), `${option.value} must have inline styles`);
    assert.match(html, /<h2[\s>]/i);
    assert.ok((html.match(/<h3[\s>]/gi) || []).length >= 4, `${option.value} must have >=4 h3 sections`);
    const quality = runDeterministicQuality({
      deliverables: { ...base, formattedHtml: html, plainText: plain },
      identity,
      research,
      request: { ...request, layoutStyle: option.value },
    });
    const fails = quality.checks.filter((c) => c.status === "fail");
    assert.deepEqual(fails, [], `${option.value} had failures: ${JSON.stringify(fails)}`);
    assert.ok(quality.score >= 85, `${option.value} score was ${quality.score}`);
  }
});

test("parseHints and editorial-pro bundle extract real specs and box items for 16 in 1 Water Pattern Light", () => {
  const waterInput: GenerationRequestInputs = {
    productContent:
      '16 in 1 USB Dynamic Water Pattern Light — Crystal Ocean Wave Projector Lamp. Material: Wood, Acrylic. Size: 5.12"D x 5.12"W x 5.31"H. Power Output: 3W. Voltage: <36V. Power Source: USB. 16 LED light modes with adjustable brightness. Control Method: Remote control. Remote Range: 5 meters.\n1 x Galaxy Projector Light\n1 x USB Power Cable\n1 x Remote Control (built-in battery)',
    brand: "Projukti",
    tone: "professional",
    length: "detailed",
    languageMix: "english",
    layoutStyle: "editorial-pro",
    deepResearch: true,
  };
  const hints = parseHints(waterInput);
  const specLabels = hints.specs.map((s) => s.label);
  assert.ok(specLabels.includes("Material"));
  assert.ok(specLabels.includes("Size"));
  assert.ok(specLabels.includes("Power Output"));
  assert.ok(specLabels.includes("Voltage"));
  assert.ok(specLabels.includes("Power Source"));
  assert.ok(specLabels.includes("Control Method"));
  assert.equal(hints.boxItems.length, 3);

  const bundle = buildDemoBundle({ request: waterInput, mode: "demo", hasImage: false });
  assert.match(bundle.deliverables.formattedHtml, /Key Features:/);
  assert.match(bundle.deliverables.formattedHtml, /Specifications of/);
  assert.match(bundle.deliverables.formattedHtml, /Benefits &amp; Usability:/);
  assert.match(bundle.deliverables.formattedHtml, /Why Choose This Product:/);
  assert.match(bundle.deliverables.formattedHtml, /Packaging Content:/);
  assert.ok((bundle.deliverables.keyFeatures?.length || 0) >= 5);
  assert.ok((bundle.deliverables.whyChoose?.length || 0) >= 4);
});
