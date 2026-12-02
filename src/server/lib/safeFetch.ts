import net from "node:net";
import { isCloudflareWorkersRuntime } from "../../db/env";
import { AppError } from "./errors";

const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 9000;
const DEFAULT_MAX_BYTES = 900_000;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

export interface SafeFetchResult {
  text: string;
  finalUrl: string;
  status: number;
  contentType: string;
  bytes: number;
}

export function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    const parts = address.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
    if (lower.startsWith("fe80")) return true;
    if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.replace("::ffff:", ""));
    return false;
  }
  return true;
}

async function resolveHostnameAddresses(hostname: string): Promise<string[]> {
  if (!isCloudflareWorkersRuntime()) {
    try {
      const dns = await import("node:dns/promises");
      const records = await dns.lookup(hostname, { all: true, family: 0 });
      if (records.length) return records.map((r) => r.address);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== "ERR_METHOD_NOT_IMPLEMENTED" && code !== "ERR_MODULE_NOT_FOUND") {
        throw error;
      }
    }
  }

  // Edge-compatible DNS-over-HTTPS resolution for Cloudflare Workers (`workerd`)
  const queryType = async (type: "A" | "AAAA"): Promise<string[]> => {
    const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${type}`;
    const response = await fetch(endpoint, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      Answer?: Array<{ type?: number; data?: string }>;
    };
    const expectedType = type === "A" ? 1 : 28;
    return (payload.Answer || [])
      .filter((ans) => ans.type === expectedType && typeof ans.data === "string")
      .map((ans) => ans.data!);
  };

  const [v4, v6] = await Promise.all([queryType("A"), queryType("AAAA")]);
  return [...v4, ...v6];
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new AppError("FETCH_BLOCKED", "That does not look like a valid URL.");
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new AppError("FETCH_BLOCKED", "Only http and https links can be imported.");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.localdomain|metadata\.google\.internal)$/i.test(hostname)
  ) {
    throw new AppError("FETCH_BLOCKED", "Local and private hosts cannot be fetched.");
  }
  if (net.isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new AppError("FETCH_BLOCKED", "Private network addresses cannot be fetched.");
    }
    return url;
  }
  try {
    const addresses = await resolveHostnameAddresses(hostname);
    if (!addresses.length) throw new Error("no dns records");
    for (const address of addresses) {
      if (isPrivateAddress(address)) {
        throw new AppError("FETCH_BLOCKED", "Private network addresses cannot be fetched.");
      }
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("FETCH_BLOCKED", `Could not resolve ${hostname}.`);
  }
  return url;
}

async function readBodyCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.slice(0, Math.max(0, maxBytes - (total - value.byteLength))));
        await reader.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock?.();
  }
  const merged = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function requestOnce(
  url: URL,
  options: { timeoutMs: number; maxBytes: number; headers?: Record<string, string>; signal?: AbortSignal }
): Promise<{ response: Response; text: string; bytes: number }> {
  const signals: AbortSignal[] = [AbortSignal.timeout(options.timeoutMs)];
  if (options.signal) signals.push(options.signal);
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.any(signals),
    headers: {
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36 NN-Research/3.0",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
      "accept-language": "en-US,en;q=0.9,bn;q=0.8",
      ...options.headers,
    },
  });
  const buffer = await readBodyCapped(response, options.maxBytes);
  return {
    response,
    text: new TextDecoder("utf-8", { fatal: false }).decode(buffer),
    bytes: buffer.byteLength,
  };
}

export async function safeFetchText(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; signal?: AbortSignal; headers?: Record<string, string> } = {}
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  let current = await assertPublicHttpUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let result: { response: Response; text: string; bytes: number };
    try {
      result = await requestOnce(current, {
        timeoutMs,
        maxBytes,
        headers: options.headers,
        signal: options.signal,
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      const message = error instanceof Error ? error.message : "Fetch failed";
      throw new AppError("UPSTREAM_UNAVAILABLE", `Could not load page: ${message}`);
    }

    const { response } = result;
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) break;
      current = await assertPublicHttpUrl(new URL(location, current).toString());
      continue;
    }

    return {
      text: result.text,
      finalUrl: current.toString(),
      status: response.status,
      contentType: response.headers.get("content-type") || "",
      bytes: result.bytes,
    };
  }

  throw new AppError("UPSTREAM_UNAVAILABLE", "Too many redirects while loading the page.");
}

export interface ExtractedPage {
  url: string;
  title: string;
  siteName: string | null;
  description: string;
  text: string;
  price: string | null;
  images: string[];
  structuredName: string | null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/"/g, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function metaContent(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  return match ? decodeEntities(match[1]).trim() : null;
}

function absolutize(url: string, base: string): string {
  try {
    return new URL(url, base).toString();
  } catch {
    return url;
  }
}

export function extractPage(html: string, url: string): ExtractedPage {
  const title =
    metaContent(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    metaContent(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
    metaContent(html, /<title[^>]*>([\s\S]*?)<\/title>/i) ||
    "";

  const description =
    metaContent(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    metaContent(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    "";

  const siteName =
    metaContent(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i) ||
    null;

  const images: string[] = [];
  for (const match of html.matchAll(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi)) {
    images.push(absolutize(decodeEntities(match[1]), url));
  }
  for (const match of html.matchAll(/<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/gi)) {
    if (images.length >= 6) break;
    images.push(absolutize(decodeEntities(match[1]), url));
  }

  let structuredName: string | null = null;
  let structuredPrice: string | null = null;
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1]);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      const queue = [...nodes];
      while (queue.length) {
        const node = queue.shift();
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node["@graph"])) queue.push(...node["@graph"]);
        if (!structuredName && typeof node.name === "string" && node.name.trim()) {
          structuredName = node.name.trim();
        }
        const offers = node.offers;
        const offerNode = Array.isArray(offers) ? offers[0] : offers;
        if (!structuredPrice && offerNode && typeof offerNode === "object") {
          const price = offerNode.price ?? offerNode.lowPrice;
          const currency = offerNode.priceCurrency;
          if (price !== undefined) {
            structuredPrice = `${currency ? `${currency} ` : ""}${price}`;
          }
        }
      }
    } catch {
      /* ignore malformed JSON-LD */
    }
  }

  const price =
    metaContent(html, /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i) ||
    structuredPrice ||
    (html.match(/(?:৳|Tk\.?|BDT)\s?([0-9][0-9,.]{1,9})/i) || [])[0] ||
    null;

  const text = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 14000);

  return {
    url,
    title: title.slice(0, 300),
    siteName,
    description: description.slice(0, 1200),
    text,
    price: price ? price.trim().slice(0, 40) : null,
    images: Array.from(new Set(images)).slice(0, 6),
    structuredName,
  };
}

export async function fetchProductPage(
  rawUrl: string,
  options: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<ExtractedPage> {
  const result = await safeFetchText(rawUrl, options);
  if (result.status >= 400) {
    throw new AppError("UPSTREAM_UNAVAILABLE", `The product page returned HTTP ${result.status}.`);
  }
  if (!/html|text/i.test(result.contentType)) {
    throw new AppError("UPSTREAM_INVALID", "That link is not an HTML page.");
  }
  return extractPage(result.text, result.finalUrl);
}

export async function fetchImageAsData(
  rawUrl: string,
  options: { maxBytes?: number; signal?: AbortSignal } = {}
): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  const timeoutMs = 10_000;
  const maxBytes = options.maxBytes ?? 4_500_000;
  let url = await assertPublicHttpUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const signals = [AbortSignal.timeout(timeoutMs)];
    if (options.signal) signals.push(options.signal);
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.any(signals),
      headers: { "user-agent": "NN-Research/3.0 (+image import)" },
    }).catch((error: unknown) => {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        `Could not download product image: ${error instanceof Error ? error.message : "network error"}`
      );
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) break;
      url = await assertPublicHttpUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) {
      throw new AppError("UPSTREAM_UNAVAILABLE", `Image request failed with HTTP ${response.status}.`);
    }
    const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      throw new AppError("UPSTREAM_INVALID", "The page image is not a supported image type.");
    }
    const buffer = await readBodyCapped(response, maxBytes);
    if (!buffer.byteLength) throw new AppError("UPSTREAM_INVALID", "The image was empty.");
    const data = Buffer.from(buffer).toString("base64");
    return {
      mimeType: contentType,
      data,
      previewUrl: `data:${contentType};base64,${data}`,
    };
  }
  throw new AppError("UPSTREAM_UNAVAILABLE", "Too many redirects while loading the image.");
}
