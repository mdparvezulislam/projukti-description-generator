import type { FeatureItem, SpecItem } from "../../types";

const GLUED_TABLE_HEADER_RE =
  /\s+(?:(?:parameter|specification|specifications|feature|features|attribute|item)\s+(?:details|value|values|description|info)|specifications?|parameters?)\b.*$/i;

const LEADING_BULLET_RE = /^(?:[•\-*▸✓✔▪◦]+\s*|\(\d+\)\s*)/;
const LEADING_QTY_RE = /^(\d+)\s*(?:x|×|\*|pcs?\.?|pieces?|units?|nos?\.?|sets?|-|:)\s+/i;
const COMPACT_QTY_RE = /^(\d+)(?:x|×|\*|pcs?\b)\s*/i;

/**
 * Cleans a raw package/box line from supplier text or LLM output into canonical
 * `1 x Item Name` format, stripping stacked prefixes like `1 x 1* ...` and glued
 * copy-paste table headers like `Parameter Details`.
 */
export function cleanPackageItem(raw: string): string {
  let text = (raw || "")
    .replace(/\r?\n|\t+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";

  text = text.replace(GLUED_TABLE_HEADER_RE, "").trim();

  let qty = 1;
  let foundQty = false;

  // Repeatedly strip stacked bullets and quantity prefixes such as "1 x 1* " or "• 1pcs "
  for (let pass = 0; pass < 4; pass += 1) {
    const before = text;
    text = text.replace(LEADING_BULLET_RE, "").trim();
    const qtyMatch = text.match(LEADING_QTY_RE) || text.match(COMPACT_QTY_RE);
    if (qtyMatch) {
      const parsed = Number(qtyMatch[1]);
      if (!foundQty && Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
        qty = parsed;
        foundQty = true;
      }
      text = text.slice(qtyMatch[0].length).trim();
    }
    if (text === before) break;
  }

  text = text.replace(/^[-–—:.,;*]+\s*|\s*[-–—:.,;*]+$/g, "").trim();
  if (!text || text.length < 2) return "";
  if (/^(?:package\s*includes?|what'?s\s*in\s*the\s*box|packaging\s*content|parameter\s*details)$/i.test(text)) {
    return "";
  }

  return `${qty} x ${text}`;
}

function significantTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/^\d+\s*x\s+/i, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(
      (token) =>
        token.length >= 2 &&
        !/^(?:the|and|with|for|from|table|desk|portable|mini|smart|original|new|white|black|pack|unit)$/i.test(token)
    );
}

function classifyBoxSlot(body: string, productTokens: Set<string>, modelCode: string | null): string {
  const lower = body.toLowerCase();

  // Accessory slots first so "USB Charging Cable for YG-T031C" is classified as cable, not main product
  if (/(?:\bcable\b|\bcord\b|\bwire\b|ক্যাবল|কেবল|চার্জিং\s*তার)/i.test(lower)) return "slot:cable";
  if (/(?:\badapter\b|\bcharger\b|\bcharging\s*brick\b|\bcharging\s*dock\b|\bcharging\s*base\b|চার্জার|অ্যাডাপ্টার)/i.test(lower)) {
    return "slot:charger";
  }
  if (/(?:\bmanual\b|\bguide\b|\binstruction\b|\bbooklet\b|\bwarranty\s*card\b|ম্যানুয়াল|গাইড)/i.test(lower)) {
    return "slot:manual";
  }
  if (/(?:\bremote\b|রিমোট)/i.test(lower)) return "slot:remote";
  if (/(?:\bstrap\b|\bband\b|স্ট্র্যাপ|বেল্ট)/i.test(lower)) return "slot:strap";
  if (/(?:\bpouch\b|\bcarrying\s*case\b|\bstorage\s*bag\b)/i.test(lower)) return "slot:case";
  if (/(?:\bsteam\s*tray\b|\bmeasuring\s*cup\b|\bspoon\b|\bspatula\b)/i.test(lower)) {
    return `slot:${lower.match(/steam\s*tray|measuring\s*cup|spoon|spatula/i)?.[0].toLowerCase().replace(/\s+/g, "-")}`;
  }

  if (modelCode && lower.replace(/[\s-]+/g, "").includes(modelCode.toLowerCase().replace(/[\s-]+/g, ""))) {
    return "slot:main-product";
  }

  const itemTokens = significantTokens(body);
  if (productTokens.size > 0 && itemTokens.length > 0) {
    let hits = 0;
    for (const token of itemTokens) {
      if (productTokens.has(token)) hits += 1;
    }
    if (hits >= 2 || hits / Math.min(itemTokens.length, productTokens.size) >= 0.5) {
      return "slot:main-product";
    }
  }

  // Fallback normalized fingerprint
  return `item:${itemTokens.slice(0, 4).sort().join("-") || lower.replace(/\s+/g, "-")}`;
}

function isSingleUnitProduct(productName: string, rawContext = ""): boolean {
  const combined = `${productName} ${rawContext}`;
  return !/\b(?:pack\s*of\s*[2-9]|set\s*of\s*[2-9]|[2-9]\s*pcs\s*(?:pack|set|combo)|combo\s*pack|twin\s*pack|pair\s*of)\b/i.test(
    combined
  );
}

/**
 * Deduplicates package contents so multi-source supplier descriptions of a single
 * product never produce duplicate main-product or duplicate cable/manual lines.
 */
export function dedupePackageContents(
  rawItems: string[],
  productName: string,
  model?: string | null,
  rawContext = ""
): string[] {
  const pTokens = new Set(significantTokens(productName));
  const singleUnit = isSingleUnitProduct(productName, rawContext);
  const bySlot = new Map<string, string>();

  for (const raw of rawItems) {
    const cleaned = cleanPackageItem(raw);
    if (!cleaned) continue;
    const body = cleaned.replace(/^\d+\s*x\s+/i, "").trim();
    const slot = classifyBoxSlot(body, pTokens, model || null);

    // Enforce 1 x on the main product unless explicitly sold as a multi-pack
    const normalizedLine =
      slot === "slot:main-product" && singleUnit ? `1 x ${body}` : cleaned;

    const existing = bySlot.get(slot);
    if (!existing) {
      bySlot.set(slot, normalizedLine);
    } else {
      // Prefer the cleaner, slightly more specific label (without excessive length)
      const existingBody = existing.replace(/^\d+\s*x\s+/i, "");
      if (body.length > existingBody.length && body.length <= 68 && !/[*_|]/.test(body)) {
        bySlot.set(slot, normalizedLine);
      }
    }
  }

  // Put main product first if present
  const entries = Array.from(bySlot.entries());
  entries.sort(([slotA], [slotB]) => {
    if (slotA === "slot:main-product") return -1;
    if (slotB === "slot:main-product") return 1;
    return 0;
  });

  return entries.map(([, value]) => value).slice(0, 10);
}

const SPEC_CANONICAL_PATTERNS: Array<[RegExp, string]> = [
  [/^(?:brand|brand\s*name|manufacturer|মেকার|ব্র্যান্ড)$/i, "brand"],
  [/^(?:model|model\s*(?:no|number|code|name)|মডেল)$/i, "model"],
  [/^(?:type|product\s*type|item\s*type|device\s*type|lamp\s*type|প্রোডাক্ট\s*টাইপ|ধরন)$/i, "product_type"],
  [/^(?:colou?r|body\s*colou?r|finish|রঙ|কালার)$/i, "color"],
  [/^(?:colou?r\s*temp(?:erature)?|light\s*colou?r|kelvin|আলোর\s*রঙ)$/i, "color_temperature"],
  [/^(?:material|body\s*material|build\s*material|housing\s*material|construction|উপাদান|ম্যাটেরিয়াল)$/i, "material"],
  [/^(?:size|dimensions?|size\s*\/\s*dimensions?|product\s*size|measurements?|আকার|সাইজ)$/i, "dimensions"],
  [/^(?:weight|net\s*weight|item\s*weight|ওজন)$/i, "weight"],
  [/^(?:battery|battery\s*capacity|battery\s*info|ব্যাটারি|ব্যাটারি\s*ক্যাপাসিটি)$/i, "battery"],
  [/^(?:battery\s*type|cell\s*type|ব্যাটারির\s*ধরন)$/i, "battery_type"],
  [/^(?:battery\s*backup|working\s*time|backup\s*time|run\s*time|runtime|playtime|usage\s*time|operating\s*time|ব্যাকআপ\s*টাইম)$/i, "runtime"],
  [/^(?:charging\s*time|charge\s*time|full\s*charge\s*time|চার্জিং\s*টাইম|চার্জ\s*সময়)$/i, "charging_time"],
  [/^(?:charging\s*(?:port|method|interface|type)|input\s*port|port|চার্জিং\s*পোর্ট)$/i, "charging_port"],
  [/^(?:power\s*source|power\s*supply|input\s*power|পাওয়ার\s*সোর্স)$/i, "power_source"],
  [/^(?:power|power\s*output|rated\s*power|wattage|output\s*power|পাওয়ার|ওয়াট)$/i, "power_output"],
  [/^(?:voltage|input\s*voltage|operating\s*voltage|rated\s*voltage|ভোল্টেজ)$/i, "voltage"],
  [/^(?:light\s*source|led\s*count|led\s*bulbs?|number\s*of\s*leds?|bulbs?|লাইট\s*সোর্স)$/i, "light_source"],
  [/^(?:lighting\s*modes?|light\s*modes?|modes?|operating\s*modes?|স্পোর্টস\s*মোড|লাইটিং\s*মোড)$/i, "modes"],
  [/^(?:control|control\s*method|brightness\s*control|switch\s*type|dimming|কন্ট্রোল)$/i, "control"],
  [/^(?:remote\s*range|wireless\s*range|operating\s*range|transmission\s*range|রেঞ্জ)$/i, "range"],
  [/^(?:design|special\s*feature|extra\s*feature|additional\s*feature|form\s*factor|ডিজাইন)$/i, "design_feature"],
  [/^(?:suitable\s*for|ideal\s*for|applications?|recommended\s*use|ব্যবহারের\s*ক্ষেত্র)$/i, "suitable_for"],
  [/^(?:water\s*resistance|waterproof\s*rating|ip\s*rating|ওয়াটার\s*রেজিস্ট্যান্স)$/i, "water_resistance"],
  [/^(?:connectivity|bluetooth|wireless\s*version|কানেক্টিভিটি)$/i, "connectivity"],
  [/^(?:capacity|volume|ক্যাপাসিটি|ধারণক্ষমতা)$/i, "capacity"],
  [/^(?:warranty|guarantee|ওয়ারেন্টি)$/i, "warranty"],
];

export function canonicalSpecGroup(label: string): string {
  const cleaned = label.trim().replace(/\s+/g, " ").replace(/[:*]+$/g, "");
  for (const [pattern, key] of SPEC_CANONICAL_PATTERNS) {
    if (pattern.test(cleaned)) return key;
  }
  return cleaned.toLowerCase();
}

function specInformationScore(value: string): number {
  let score = Math.min(value.length, 90);
  if (/[\d০-৯]/.test(value)) score += 25; // Prefer "23 LED Bulbs" over "LED"
  if (/\b(?:mah|w|v|hours?|hrs?|mm|cm|inch|led|usb|abs)\b/i.test(value)) score += 15;
  return score;
}

/**
 * Deduplicates specifications by semantic attribute group, keeping the cleanest
 * and most specific verified value per group and removing redundant Battery Type
 * rows when Battery already states the chemistry.
 */
export function dedupeSpecs(specs: SpecItem[], maxItems = 16): SpecItem[] {
  const byGroup = new Map<string, SpecItem>();

  for (const raw of specs) {
    const label = (raw.label || "").replace(/\s+/g, " ").replace(/[:*]+$/g, "").trim();
    const value = (raw.value || "").replace(/\s+/g, " ").replace(/\*+$/g, "").trim();
    if (!label || !value) continue;
    if (/^(?:n\/?a|none|unknown|tbd|-)$/i.test(value)) continue;

    const group = canonicalSpecGroup(label);
    const existing = byGroup.get(group);
    if (!existing) {
      byGroup.set(group, { label, value });
    } else if (specInformationScore(value) > specInformationScore(existing.value) + 4) {
      byGroup.set(group, { label: existing.label, value });
    }
  }

  // If "battery" already includes chemistry (e.g. "2400mAh Rechargeable Lithium Battery"), drop redundant "battery_type"
  const battery = byGroup.get("battery");
  const batteryType = byGroup.get("battery_type");
  if (battery && batteryType) {
    if (battery.value.toLowerCase().includes("lithium") || battery.value.toLowerCase().includes(batteryType.value.toLowerCase())) {
      byGroup.delete("battery_type");
    } else if (!/\d/.test(battery.value) && /\d/.test(batteryType.value)) {
      byGroup.set("battery", { label: battery.label, value: `${batteryType.value} (${battery.value})` });
      byGroup.delete("battery_type");
    } else {
      byGroup.set("battery", { label: battery.label, value: `${battery.value} (${batteryType.value})` });
      byGroup.delete("battery_type");
    }
  }

  return Array.from(byGroup.values()).slice(0, maxItems);
}

function sentenceSignature(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Removes duplicate or near-duplicate bullets (including bullets that repeat
 * sentences already used in another section).
 */
export function dedupeBullets(items: string[], maxItems: number, existingPool: string[] = []): string[] {
  const accepted: string[] = [];
  const signatures: Array<Set<string>> = existingPool.map(sentenceSignature).filter((s) => s.size > 0);

  for (const raw of items) {
    const cleaned = raw.replace(/^[•\-*▸✓]+\s*/, "").replace(/\s+/g, " ").trim();
    if (!cleaned) continue;
    const sig = sentenceSignature(cleaned);
    const isNearDuplicate = signatures.some((prev) => jaccardSimilarity(sig, prev) >= 0.72);
    if (isNearDuplicate) continue;
    accepted.push(cleaned);
    if (sig.size > 0) signatures.push(sig);
    if (accepted.length >= maxItems) break;
  }

  return accepted;
}

export function dedupeKeyFeatures(features: FeatureItem[], maxItems = 7): FeatureItem[] {
  const accepted: FeatureItem[] = [];
  const seenTitles = new Set<string>();
  const detailSigs: Array<Set<string>> = [];

  for (const item of features) {
    const title = (item.title || "").replace(/[:*]+$/g, "").replace(/\s+/g, " ").trim();
    const detail = (item.detail || "").replace(/\s+/g, " ").trim();
    if (!title || !detail) continue;

    const titleKey = title.toLowerCase();
    if (seenTitles.has(titleKey)) continue;

    const sig = sentenceSignature(`${title} ${detail}`);
    if (detailSigs.some((prev) => jaccardSimilarity(sig, prev) >= 0.7)) continue;

    seenTitles.add(titleKey);
    detailSigs.push(sig);
    accepted.push({ title, detail });
    if (accepted.length >= maxItems) break;
  }

  return accepted;
}
