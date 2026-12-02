import test from "node:test";
import assert from "node:assert/strict";
import {
  countWords,
  domainOf,
  extractJson,
  hashPayload,
  languageRatio,
  slugify,
  stripHtml,
  titleCase,
  truncate,
} from "./text";

test("extractJson parses fenced and wrapped JSON", () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Here you go: {"a":{"b":2}} thanks'), { a: { b: 2 } });
  assert.deepEqual(extractJson('{"text":"brace } inside string","ok":true}'), {
    text: "brace } inside string",
    ok: true,
  });
});

test("extractJson rejects content without an object", () => {
  assert.throws(() => extractJson("no json here"), /No JSON object/);
});

test("languageRatio measures Bangla vs Latin letters", () => {
  const ratio = languageRatio("আমাদের স্মার্টওয়াচ Smartwatch 500mAh battery");
  assert.ok(ratio.bangla > 30 && ratio.bangla < 70, `unexpected ratio ${JSON.stringify(ratio)}`);
  assert.equal(ratio.bangla + ratio.english, 100);
  assert.deepEqual(languageRatio(""), { bangla: 0, english: 0 });
});

test("slugify strips non-latin and never returns empty", () => {
  assert.equal(slugify("T800 Ultra Smartwatch — Bangladesh Price!"), "t800-ultra-smartwatch-bangladesh-price");
  assert.equal(slugify("বাংলা প্রোডাক্ট"), "product");
  assert.equal(slugify("", "fallback"), "fallback");
});

test("stripHtml keeps readable text and list markers", () => {
  const text = stripHtml("<h2>Title</h2><p>Body <strong>bold</strong></p><ul><li>One</li><li>Two</li></ul>");
  assert.match(text, /Title/);
  assert.match(text, /Body bold/);
  assert.match(text, /• One/);
  assert.ok(!text.includes("<"));
});

test("countWords ignores punctuation-only tokens", () => {
  assert.equal(countWords("এক দুই three four — •"), 4);
  assert.equal(countWords(""), 0);
});

test("truncate keeps word boundaries", () => {
  assert.equal(truncate("one two three four five", 14).endsWith("…"), true);
  assert.ok(truncate("short", 20) === "short");
});

test("titleCase and domainOf behave", () => {
  assert.equal(titleCase("t800 ultra"), "T800 Ultra");
  assert.equal(domainOf("https://www.daraz.com.bd/products/x"), "daraz.com.bd");
  assert.equal(domainOf("not-a-url"), "");
});

test("hashPayload is deterministic", () => {
  assert.equal(hashPayload({ a: 1, b: [2, 3] }), hashPayload({ a: 1, b: [2, 3] }));
  assert.notEqual(hashPayload({ a: 1 }), hashPayload({ a: 2 }));
});
