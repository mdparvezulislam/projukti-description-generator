import test from "node:test";
import assert from "node:assert/strict";
import { extractPage, isPrivateAddress, safeFetchText } from "./safeFetch";

test("isPrivateAddress blocks private and reserved ranges", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.5",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.1.1",
    "100.64.0.1",
    "224.0.0.1",
    "::1",
    "fd00::1",
    "fe80::1",
  ]) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});

test("safeFetchText refuses localhost and metadata hosts before any network call", async () => {
  await assert.rejects(() => safeFetchText("http://127.0.0.1:3000/api/health"), /Private network|Local and private/);
  await assert.rejects(() => safeFetchText("http://metadata.google.internal/computeMetadata/v1/"), /Local and private/);
  await assert.rejects(() => safeFetchText("ftp://example.com"), /http and https/);
  await assert.rejects(() => safeFetchText("not a url"), /valid URL/);
});

test("extractPage pulls title, meta, price, images and JSON-LD", () => {
  const html = `<!doctype html><html><head>
    <title>Fallback title</title>
    <meta property="og:title" content="T800 Ultra Smartwatch" />
    <meta name="description" content="Bluetooth calling smartwatch with 1.99 inch display." />
    <meta property="og:site_name" content="Demo Store" />
    <meta property="og:image" content="/images/t800.jpg" />
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"T800 Ultra","offers":{"@type":"Offer","price":"2450","priceCurrency":"BDT"}}</script>
  </head><body><h1>T800</h1><p>Great watch for daily use.</p><script>alert('x')</script></body></html>`;

  const page = extractPage(html, "https://shop.example.com/products/t800");
  assert.equal(page.title, "T800 Ultra Smartwatch");
  assert.equal(page.siteName, "Demo Store");
  assert.match(page.description, /Bluetooth calling/);
  assert.equal(page.price, "BDT 2450");
  assert.equal(page.images[0], "https://shop.example.com/images/t800.jpg");
  assert.ok(page.text.includes("Great watch for daily use"));
  assert.ok(!page.text.includes("alert"));
});

test("extractPage tolerates malformed markup and missing metadata", () => {
  const page = extractPage("<div>just text <b>here</b></div>", "https://example.com/x");
  assert.equal(page.title, "");
  assert.equal(page.price, null);
  assert.ok(page.text.includes("just text here"));
  assert.equal(page.url, "https://example.com/x");
});
