import test from "node:test";
import assert from "node:assert/strict";

const TEST_ENV = process.env as Record<string, string | undefined>;
TEST_ENV.GEMINI_API_KEY = "test-key-0000000000000000";
TEST_ENV.DEMO_MODE = "false";
TEST_ENV.DISABLE_QC = "false";
TEST_ENV.DISABLE_DEEP_READ = "true";
TEST_ENV.LOG_LEVEL = "error";

const { STYLE } = await import("../lib/html");
const gemini = await import("../gemini");
const pipeline = await import("./index");
const { runRefine } = await import("./refine");

const CATALOG = ["gemini-flash-latest", "gemini-pro-latest", "gemini-flash-lite-latest"];

function pager() {
  return {
    [Symbol.asyncIterator]: async function* iterate() {
      for (const name of CATALOG) {
        yield { name: `models/${name}`, supportedActions: ["generateContent"] };
      }
    },
  };
}

function promptText(params: Record<string, any>): string {
  const parts = params?.contents?.[0]?.parts || [];
  return parts.map((part: any) => part?.text || "").join("\n");
}

function html(): string {
  return `<h2 style="${STYLE.h2}">T800 Ultra Smartwatch — Bluetooth Calling Watch for Bangladesh</h2>
<p style="${STYLE.p}">আপনি কি ভালো একটি স্মার্টওয়াচ খুঁজছেন? T800 Ultra নিয়ে এলো টেকসই বিল্ড, Bluetooth কলিং এবং প্রতিদিনের ব্যবহারের জন্য দারুণ একটি পছন্দ।</p>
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

const DELIVERABLES = {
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
  formattedHtml: html(),
  plainText:
    "T800 Ultra Smartwatch — Bluetooth Calling Watch for Bangladesh. আপনি কি ভালো একটি স্মার্টওয়াচ খুঁজছেন? T800 Ultra নিয়ে এলো টেকসই বিল্ড, Bluetooth কলিং এবং প্রতিদিনের ব্যবহারের জন্য দারুণ একটি পছন্দ। এই স্মার্টওয়াচে রয়েছে ১.৯৯ ইঞ্চি HD ডিসপ্লে, ৫০০mAh ব্যাটারি এবং IP67 ওয়াটার রেজিস্ট্যান্স, যা প্রতিদিনের ব্যবহারে দীর্ঘস্থায়ী পারফরম্যান্স দেয়। Bluetooth কলিংয়ের মাধ্যমে ঘড়ি থেকেই ফোন কল রিসিভ করা যায়, ফলে হাত ব্যস্ত থাকলেও কল মিস হয় না। হালকা ওজনের ডিজাইন হাতের কব্জিতে আরামদায়ক এবং পুরুষ ও নারীর জন্য সমানভাবে উপযোগী। ঘুম, হার্ট রেট ও স্টেপ ট্র্যাকিংয়ের মতো ফিচার স্বাস্থ্যকর রুটিন বজায় রাখতে সাহায্য করে। ঘড়িটি Android ও iOS ফোনের সাথে সহজেই কানেক্ট করা যায়। বক্সে থাকছে ওয়াচ, চার্জিং কেবল ও ইউজার গাইড। Battery: 500 mAh, Display: 1.99 inch, Bluetooth 5.3, IP67 water resistance. সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা — ডেলিভারির সময় প্রোডাক্ট যাচাই করে নিতে পারবেন। অর্ডার করতে আমাদের ইনবক্সে মেসেজ দিন, টিম দ্রুত আপনার অর্ডারটি কনফার্ম করবে এবং দাম ও ডেলিভারি চার্জ জানিয়ে দেবে। প্রতিদিনের ব্যবহারের জন্য টেকসই, স্টাইলিশ এবং বাজেট ফ্রেন্ডলি এই স্মার্টওয়াচটি আজই অর্ডার করুন NN Enterprise থেকে।",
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

const SOURCES = [
  { web: { uri: "https://example.com/t800-review", title: "T800 Ultra review" } },
  { web: { uri: "https://example.com/t800-specs", title: "T800 Ultra specs" } },
];

function respond(payload: unknown, withGrounding = false) {
  return {
    candidates: [
      {
        content: { parts: [{ text: JSON.stringify(payload) }] },
        ...(withGrounding
          ? { groundingMetadata: { webSearchQueries: ["t800 ultra price in bangladesh"], groundingChunks: SOURCES } }
          : {}),
      },
    ],
    usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 300, totalTokenCount: 420 },
  };
}

function successClient() {
  return {
    models: {
      list: async () => pager(),
      generateContent: async (params: Record<string, any>) => {
        const text = promptText(params);
        if (text.includes("TASK: ANALYZE_PRODUCT")) {
          return respond({
            productName: "T800 Ultra Smartwatch",
            brand: "",
            model: "T800",
            category: "Smartwatches",
            subcategory: "Wearables",
            confidence: 0.86,
            detectedFrom: "both",
            visualNotes: ["black strap", "zinc alloy body"],
            specs: [
              { label: "Battery", value: "500 mAh" },
              { label: "Display", value: "1.99 inch" },
            ],
            uncertainties: [],
            searchQueries: ["T800 Ultra specs", "T800 Ultra price in Bangladesh", "স্মার্টওয়াচ দাম"],
          });
        }
        if (text.includes("TASK: MARKET_RESEARCH")) {
          return respond(
            {
              summary: "Buyers compare battery life, Bluetooth calling and COD availability.",
              marketInsights: ["COD is the deciding factor for most buyers."],
              competitorTitles: ["T800 Ultra Price in Bangladesh | Original Smartwatch"],
              keywords: [{ keyword: "t800 ultra price in bangladesh", intent: "local" }],
              priceHintBDT: "৳2,450 – ৳2,890",
              commonSpecs: [{ label: "Bluetooth", value: "5.3" }],
              buyerQuestions: ["Is cash on delivery available?"],
              claimsToAvoid: ["100% original"],
              verifiedFacts: ["Bluetooth 5.3"],
            },
            true
          );
        }
        if (text.includes("TASK: WRITE_LISTING")) return respond(DELIVERABLES);
        if (text.includes("TASK: REFINE_LISTING")) {
          return respond({ ...DELIVERABLES, tagline: "রিভাইজড ট্যাগলাইন — দ্রুত ডেলিভারি" });
        }
        if (text.includes("TASK: QUALITY_REVIEW")) {
          return respond({
            score: 92,
            checks: [
              { id: "bangla-fluency", label: "Bangla fluency", status: "pass", detail: "Reads naturally." },
              { id: "conversion", label: "Conversion", status: "warn", detail: "CTA could be stronger." },
            ],
            notes: ["Add a sharper closing CTA."],
            summary: "Strong listing with accurate specs and natural Bangla.",
          });
        }
        return respond({ ok: true });
      },
    },
  };
}

function failingClient() {
  return {
    models: {
      list: async () => pager(),
      generateContent: async () => {
        throw new Error("API key not valid. Please pass a valid API key.");
      },
    },
  };
}

test("live pipeline produces a complete bilingual result from mocked Gemini", async () => {
  gemini.__setGeminiClientForTests(successClient());
  await pipeline.clearGenerationCache();

  const result = await pipeline.runGeneration({
    request: {
      productContent: "T800 Ultra Smartwatch with Bluetooth call and 500mAh battery",
      category: "Gadgets & Electronics",
      brand: "NN Enterprise",
      layoutStyle: "editorial-pro",
      deepResearch: false,
    },
  });

  assert.equal(result.meta.mode, "live");
  assert.equal(result.input.layoutStyle, "editorial-pro");
  assert.equal(result.identity.productName, "T800 Ultra Smartwatch");
  assert.equal(result.identity.model, "T800");
  assert.ok(result.meta.models.analyze);
  assert.ok(result.meta.models.write);
  assert.ok(result.meta.models.qc);
  assert.equal(result.research.groundingUsed, true);
  assert.equal(result.research.sources.length, 2);
  assert.equal(result.research.priceHintBDT, "৳2,450 – ৳2,890");
  assert.match(result.deliverables.seoTitle, /T800 Ultra/);
  assert.ok(result.deliverables.formattedHtml.includes("style="));
  assert.ok(result.quality.checks.length > 8);
  assert.ok(result.quality.score >= 80, `score ${result.quality.score}`);
  assert.ok(result.quality.languageRatio.bangla > 20);
  assert.ok(result.meta.usage && (result.meta.usage.totalTokens || 0) > 0);
  assert.deepEqual(result.quality.checks.filter((check) => check.status === "fail"), []);
});

test("identical requests are served from the 6-hour cache", async () => {
  gemini.__setGeminiClientForTests(successClient());
  await pipeline.clearGenerationCache();
  const request = {
    productContent: "Wireless Earbuds Pro Bluetooth 5.3 ANC",
    brand: "Unique Store BD",
    deepResearch: false,
  };

  const first = await pipeline.runGeneration({ request });
  const second = await pipeline.runGeneration({ request, refresh: true });
  const third = await pipeline.runGeneration({ request });

  assert.equal(first.meta.cached, false);
  assert.equal(second.meta.cached, false);
  assert.equal(third.meta.cached, true);
  assert.equal(third.id, second.id);
  assert.equal(third.meta.totalMs, 0);
});

test("total upstream failure degrades to a deterministic fallback listing", async () => {
  gemini.__setGeminiClientForTests(failingClient());
  await pipeline.clearGenerationCache();

  const result = await pipeline.runGeneration({
    request: {
      productContent: "Rice Cooker 2.8L non-stick inner pot 900W stainless steel body",
      category: "Home & Kitchen Appliances",
      brand: "NN Enterprise",
      deepResearch: false,
      notes: "7 days replacement guarantee.",
    },
  });

  assert.equal(result.meta.mode, "fallback");
  assert.ok(result.deliverables.formattedHtml.includes("style="));
  assert.ok(result.deliverables.seoTitle.length > 5);
  assert.ok(result.quality.checks.length > 5);
  assert.match(result.meta.notice || "", /fallback|failed|unavailable/i);
});

test("aborted signal stops the pipeline", async () => {
  gemini.__setGeminiClientForTests(successClient());
  await pipeline.clearGenerationCache();
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      pipeline.runGeneration({
        request: { productContent: "Some product details for abort test", brand: "NN Enterprise" },
        signal: controller.signal,
      }),
    /Cancel|abort/i
  );
});

test("refine rewrites deliverables while keeping the listing valid", async () => {
  gemini.__setGeminiClientForTests(successClient());
  await pipeline.clearGenerationCache();
  const result = await pipeline.runGeneration({
    request: { productContent: "T800 Ultra Smartwatch", brand: "NN Enterprise", deepResearch: false },
  });

  const refined = await runRefine({ result, instruction: "Make the tagline sharper and mention fast delivery." });
  assert.match(refined.deliverables.tagline, /রিভাইজড/);
  assert.ok(refined.deliverables.formattedHtml.includes("style="));
  assert.ok(refined.quality.score >= 0);
  assert.ok(refined.ms >= 0);
  assert.equal(typeof refined.model, "string");
});

test("invalid input is rejected before any model call", async () => {
  gemini.__setGeminiClientForTests(successClient());
  await assert.rejects(
    () => pipeline.runGeneration({ request: { brand: "NN Enterprise" } }),
    /Add a product photo|product details/i
  );
});

test("write stage enforces 70-30 Bangla language mix automatically when first draft is all English", async () => {
  let repairCalled = false;
  const englishFirstClient = {
    models: {
      list: async () => pager(),
      generateContent: async (params: Record<string, any>) => {
        const text = promptText(params);
        if (text.includes("TASK: ANALYZE_PRODUCT")) {
          return respond({
            productName: "YAGE YG-T031C Rechargeable Desk Lamp",
            brand: "YAGE",
            model: "YG-T031C",
            category: "Home & Lighting",
            subcategory: "Desk Lamps",
            confidence: 0.92,
            detectedFrom: "text",
            visualNotes: [],
            specs: [
              { label: "Battery", value: "2400mAh" },
              { label: "LED Count", value: "23 LEDs" },
              { label: "Power", value: "2.4W" },
              { label: "Control", value: "Touch stepless dimming" },
            ],
            boxItems: ["1 x YAGE YG-T031C Desk Lamp", "1 x USB Charging Cable"],
            uncertainties: [],
            searchQueries: ["YAGE YG-T031C specifications"],
          });
        }
        if (text.includes("TASK: MARKET_RESEARCH")) {
          return respond(
            {
              summary: "Popular rechargeable study desk lamp with pen holder.",
              marketInsights: ["Students use it during load shedding."],
              competitorTitles: ["YAGE YG-T031C Price in Bangladesh"],
              keywords: [{ keyword: "yage yg-t031c price in bd", intent: "local" }],
              priceHintBDT: "৳850 – ৳1,050",
              commonSpecs: [{ label: "Battery", value: "2400mAh" }],
              verifiedBoxContents: ["1 x YAGE YG-T031C Desk Lamp", "1 x USB Charging Cable"],
              buyerQuestions: ["চার্জ কতক্ষণ থাকে?"],
              claimsToAvoid: ["100% original"],
              verifiedFacts: ["2400mAh battery", "23 LEDs", "Integrated pen holder"],
            },
            true
          );
        }
        if (text.includes("TASK: FIX_LANGUAGE_AND_TONE")) {
          repairCalled = true;
          return respond({
            ...DELIVERABLES,
            seoTitle: "YAGE YG-T031C Rechargeable Desk Lamp Price in Bangladesh",
            overview:
              "পড়াশোনা ও অফিসের টেবিলকে গুছিয়ে রাখতে এবং লোডশেডিংয়ের সময় নিরবচ্ছিন্ন আলো পেতে YAGE YG-T031C রিচার্জেবল ডেস্ক ল্যাম্পটি একটি নির্ভরযোগ্য সমাধান। এতে রয়েছে ২৩টি উজ্জ্বল LED বাল্ব এবং ২৪০০mAh ব্যাটারি।",
            keyFeatures: [
              {
                title: "Stepless Touch Dimming",
                detail:
                  "টাচ সেন্সরে আলতোভাবে লং-প্রেস করে আলোর উজ্জ্বলতা নিজের চোখ ও পরিবেশ অনুযায়ী সহজেই কমানো বা বাড়ানো যায়। রাতের দীর্ঘ পড়াশোনায় এটি চোখের ওপর বাড়তি চাপ কমায়।",
              },
              {
                title: "Built-In Pen Holder",
                detail:
                  "ল্যাম্পের বেসে থাকা বিল্ট-ইন পেন হোল্ডারে কলম, পেন্সিল ও স্কেল সুন্দরভাবে গুছিয়ে রাখা যায়। ফলে পড়ার টেবিল সবসময় পরিপাটি থাকে।",
              },
              {
                title: "Cordless 2400mAh Backup",
                detail:
                  "শক্তিশালী ২৪০০mAh লিথিয়াম ব্যাটারি লোডশেডিং বা বিদ্যুৎ না থাকলেও দীর্ঘ সময় কর্ডলেস আলোর নিশ্চয়তা দেয়।",
              },
              {
                title: "Dual Lighting Modes",
                detail:
                  "উজ্জ্বল রিডিং ল্যাম্প মোড এবং মৃদু নাইট-লাইট মোড দুটোই একটি বাটনে সহজে পরিবর্তন করা যায়।",
              },
            ],
            bullets: [
              "লোডশেডিংয়ের সময় পড়াশোনা ও কাজের জন্য নির্ভরযোগ্য ব্যাটারি ব্যাকআপ",
              "কলম ও ছোট স্টেশনারি গুছিয়ে রাখার জন্য বিল্ট-ইন পেন হোল্ডার",
              "চোখের আরামদায়ক প্রাকৃতিক আলো যা দীর্ঘক্ষণ পড়ার উপযোগী",
              "সহজ USB চার্জিং সুবিধা — পাওয়ার ব্যাংক বা অ্যাডাপ্টার দিয়ে চার্জযোগ্য",
            ],
            whyChoose: [
              "ল্যাম্প ও ডেস্ক অর্গানাইজার — একটি প্রোডাক্টেই দ্বিগুণ সুবিধা",
              "কম বিদ্যুৎ খরচে (2.4W) উজ্জ্বল ও স্থিতিশীল আলো",
              "শিক্ষার্থী ও অফিস কর্মীদের জন্য চমৎকার একটি উপহার",
            ],
            closingCta:
              "Unique Store BD থেকে সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধায় অর্ডার করুন এবং ডেলিভারির সময় প্রোডাক্ট যাচাই করে নিন।",
          });
        }
        if (text.includes("TASK: WRITE_LISTING")) {
          // Simulate a disobedient first draft that wrote English prose despite 70-30 Bangla mix
          return respond({
            ...DELIVERABLES,
            seoTitle: "YAGE YG-T031C Rechargeable Desk Lamp with Pen Holder",
            overview: "Illuminate your desk effortlessly with this rechargeable LED desk lamp.",
            keyFeatures: [
              { title: "Dual Lighting Modes", detail: "Equipped with reading mode and night light mode." },
              { title: "Touch Dimming", detail: "Smooth stepless dimming via touch sensor." },
            ],
            bullets: ["Great for study desks", "Rechargeable 2400mAh battery"],
            whyChoose: ["Compact and durable design", "Energy-saving 2.4W LEDs"],
            closingCta: "Order today from Unique Store BD with cash on delivery.",
          });
        }
        return respond({
          score: 95,
          checks: [{ id: "language-ratio", label: "Language ratio", status: "pass", detail: "70/30 Bangla/EN" }],
          notes: [],
          summary: "Fluent Bangla narrative with crisp English specs.",
        });
      },
    },
  };

  gemini.__setGeminiClientForTests(englishFirstClient);
  await pipeline.clearGenerationCache();

  const result = await pipeline.runGeneration({
    request: {
      productContent: "YAGE YG-T031C Rechargeable Desk Lamp with Pen Holder",
      brand: "Unique Store BD",
      tone: "professional",
      length: "detailed",
      languageMix: "70-30",
      layoutStyle: "editorial-pro",
      deepResearch: false,
    },
  });

  assert.equal(repairCalled, true, "Language repair pass should trigger when first draft is English");
  assert.ok(result.quality.languageRatio.bangla >= 55, `Expected >=55% Bangla, got ${result.quality.languageRatio.bangla}%`);
  assert.match(result.deliverables.formattedHtml, /পড়াশোনা/);
});

test.after(() => {
  gemini.__resetGemini();
  delete TEST_ENV.GEMINI_API_KEY;
  delete TEST_ENV.DEMO_MODE;
  delete TEST_ENV.LOG_LEVEL;
});
