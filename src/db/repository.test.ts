import test from "node:test";
import assert from "node:assert/strict";
import type { GenerationResult } from "../types";
import { clearApiKey, disableApiKey, normalizeApiKeyInput, resolveKeyInfo, setApiKey } from "../server/config";
import {
  __resetRepositoryForTests,
  clearAllCachedResults,
  clearLibrary,
  deleteLibraryItem,
  deleteSetting,
  enforceRateLimit,
  getCachedResult,
  getLibraryItem,
  getSetting,
  importLibraryItems,
  libraryStats,
  listLibrary,
  saveToLibrary,
  setCachedResult,
  setSetting,
  updateLibraryItem,
} from "./repository";

function sampleResult(id: string, title = "T800 Ultra Smartwatch by NN Enterprise"): GenerationResult {
  return {
    id,
    input: {
      productContent: "T800 Ultra Smartwatch 1.99 inch",
      brand: "NN Enterprise",
      tone: "persuasive",
      length: "standard",
      languageMix: "60-40",
      deepResearch: false,
    },
    identity: {
      productName: "T800 Ultra Smartwatch",
      brand: "Generic",
      model: "T800 Ultra",
      category: "Gadgets & Electronics",
      subcategory: "Smartwatches",
      confidence: 0.92,
      detectedFrom: "text",
      visualNotes: [],
      specs: [{ label: "Display", value: "1.99 inch HD" }],
      uncertainties: [],
      searchQueries: ["T800 Ultra Smartwatch price in Bangladesh"],
    },
    research: {
      summary: "Popular budget Bluetooth calling smartwatch.",
      searchQueries: ["T800 Ultra Smartwatch price in Bangladesh"],
      engine: "Demo",
      sources: [{ title: "Example", url: "https://example.com/t800", domain: "example.com" }],
      deepReadCount: 0,
      marketInsights: [],
      competitorTitles: [],
      keywords: [{ keyword: "t800 ultra smartwatch", intent: "primary" }],
      priceHintBDT: "BDT 950",
      commonSpecs: [],
      buyerQuestions: [],
      claimsToAvoid: [],
      verifiedFacts: [],
      groundingUsed: true,
      researchedAt: new Date().toISOString(),
    },
    deliverables: {
      seoTitle: title,
      shortTitle: "T800 Ultra Smartwatch",
      slug: "t800-ultra-smartwatch",
      metaTitle: title.slice(0, 60),
      metaDescription: "Order T800 Ultra Smartwatch from NN Enterprise across Bangladesh.",
      tagline: "Smart daily companion from NN Enterprise",
      focusKeywords: ["t800 ultra"],
      tags: ["NN Enterprise", "smartwatch"],
      highlights: ["NN Enterprise verified"],
      bullets: ["Fast delivery from NN Enterprise"],
      formattedHtml: "<h2>T800 Ultra Smartwatch — NN Enterprise</h2><p>প্রতিদিনের স্মার্ট সঙ্গী।</p>",
      plainText: "T800 Ultra Smartwatch — NN Enterprise. প্রতিদিনের স্মার্ট সঙ্গী।",
      specs: [{ label: "Display", value: "1.99 inch HD" }],
      packageContents: ["1x Watch from NN Enterprise"],
      howToUse: ["Charge fully before use at NN Enterprise"],
      faq: [{ question: "Does it support Bluetooth call?", answer: "Yes, built-in mic and speaker." }],
      imageAltText: "T800 Ultra Smartwatch at NN Enterprise",
      social: {
        facebook: "Order from NN Enterprise!",
        instagram: "NN Enterprise smartwatch drop",
        whatsapp: "Message NN Enterprise to order",
      },
    },
    quality: {
      score: 91,
      checks: [{ id: "len", label: "Word count", status: "pass", detail: "Good" }],
      languageRatio: { bangla: 60, english: 40 },
      wordCount: 180,
      readingTimeMinutes: 1,
      notes: [],
      modelReview: null,
    },
    meta: {
      mode: "demo",
      models: {},
      timings: { total: 42 },
      totalMs: 42,
      cached: false,
      generatedAt: new Date().toISOString(),
      usage: null,
    },
  };
}

test("repository CRUD, brand re-theming, import and clear work end-to-end", async () => {
  __resetRepositoryForTests();

  const saved = await saveToLibrary({ result: sampleResult("gen_1") });
  assert.equal(saved.id, "gen_1");
  assert.equal(saved.brand, "NN Enterprise");

  const list = await listLibrary();
  assert.equal(list.length, 1);
  assert.equal("result" in list[0], false);

  const stats = await libraryStats();
  assert.equal(stats.count, 1);
  assert.ok(stats.bytes > 100);

  const updated = await updateLibraryItem("gen_1", { brand: "Unique Store BD" });
  assert.ok(updated);
  assert.equal(updated.brand, "Unique Store BD");
  assert.match(updated.result.deliverables.formattedHtml, /Unique Store BD/);
  assert.match(updated.result.deliverables.social.facebook, /Unique Store BD/);

  const imported = await importLibraryItems([
    updated,
    { ...saved, id: "gen_2", result: sampleResult("gen_2", "Second Product") },
  ]);
  assert.equal(imported.added, 1);
  assert.equal(imported.skipped, 1);

  assert.equal(await deleteLibraryItem("gen_1"), true);
  assert.equal(await getLibraryItem("gen_1"), null);

  const cleared = await clearLibrary();
  assert.equal(cleared, 1);
  assert.equal((await listLibrary()).length, 0);
});

test("repository settings, cache and rate limiter work cleanly", async () => {
  __resetRepositoryForTests();

  await setSetting("GEMINI_API_KEY", "AIzaTestKeyValue1234567890");
  assert.equal(await getSetting("GEMINI_API_KEY"), "AIzaTestKeyValue1234567890");
  await deleteSetting("GEMINI_API_KEY");
  assert.equal(await getSetting("GEMINI_API_KEY"), null);

  const gen = sampleResult("gen_cached");
  await setCachedResult("cache_k1", gen, 60_000);
  const hit = await getCachedResult("cache_k1");
  assert.equal(hit?.id, "gen_cached");
  await clearAllCachedResults();
  assert.equal(await getCachedResult("cache_k1"), undefined);

  const req = new Request("http://localhost/api/generate", {
    headers: { "cf-connecting-ip": "203.0.113.9" },
  });
  await enforceRateLimit(req, { scope: "test", windowMs: 60_000, max: 2, label: "test calls" });
  await enforceRateLimit(req, { scope: "test", windowMs: 60_000, max: 2, label: "test calls" });
  await assert.rejects(
    () => enforceRateLimit(req, { scope: "test", windowMs: 60_000, max: 2, label: "test calls" }),
    /Too many test calls/
  );
});

test("dynamic Gemini API key management supports AQ. and AIza keys, override, disable and revert", async () => {
  __resetRepositoryForTests();
  const prevEnv = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "AQ.ServerDefaultEnvKey00000001";
  try {
    assert.equal(
      normalizeApiKeyInput('GEMINI_API_KEY="AQ.CustomAuthKey_1234567890"'),
      "AQ.CustomAuthKey_1234567890"
    );

    const initial = await resolveKeyInfo();
    assert.equal(initial.source, "env");
    assert.equal(initial.key, "AQ.ServerDefaultEnvKey00000001");
    assert.equal(initial.hasEnvKey, true);

    await setApiKey("AIzaCustomSavedOverrideKey9999");
    const overridden = await resolveKeyInfo();
    assert.equal(overridden.source, "database");
    assert.equal(overridden.key, "AIzaCustomSavedOverrideKey9999");
    assert.equal(overridden.hasEnvKey, true);

    await disableApiKey();
    const disabled = await resolveKeyInfo();
    assert.equal(disabled.key, null);
    assert.equal(disabled.source, "none");
    assert.equal(disabled.envKeyDisabled, true);

    await clearApiKey();
    const reverted = await resolveKeyInfo();
    assert.equal(reverted.source, "env");
    assert.equal(reverted.key, "AQ.ServerDefaultEnvKey00000001");
    assert.equal(reverted.envKeyDisabled, false);
  } finally {
    if (prevEnv === undefined) delete (process.env as Record<string, string | undefined>).GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevEnv;
  }
});
