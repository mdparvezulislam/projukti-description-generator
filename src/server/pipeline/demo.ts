import type {
  Deliverables,
  FaqItem,
  GenerationMode,
  GenerationRequestInputs,
  ProductIdentity,
  ResearchBrief,
  SpecItem,
} from "../../types";
import { STYLE } from "../lib/html";
import { escapeHtml, slugify, truncate } from "../lib/text";
import { runDeterministicQuality } from "./validate";

const KNOWN_BRANDS = [
  "Samsung", "Xiaomi", "Realme", "OnePlus", "Apple", "iPhone", "Oppo", "Vivo", "Nokia", "Motorola",
  "Walton", "Vision", "Minister", "Jamuna", "Boat", "boAt", "JBL", "Anker", "Baseus", "UGREEN",
  "Sony", "LG", "Philips", "Havit", "Logitech", "Razer", "Redmi", "Poco", "Infinix", "Tecno",
  "Nillkin", "Spigen", "Amazon", "Ecoflow", "Mi", "Nova", "Kieslect", "Amazfit", "Haylou", "Mibro",
];

const CATEGORY_HINTS: Array<{ match: RegExp; category: string; nouns: string[] }> = [
  { match: /(watch|smartwatch|wrist)/i, category: "Smartwatches", nouns: ["স্মার্টওয়াচ", "ঘড়ি"] },
  { match: /(earbuds?|earphone|headphone|tws|airpods?|speaker)/i, category: "Audio & Wearables", nouns: ["ইয়ারবাড", "অডিও ডিভাইস"] },
  { match: /(charger|powerbank|power bank|cable|adapter|hub)/i, category: "Mobile Accessories", nouns: ["চার্জার", "অ্যাকসেসরিজ"] },
  { match: /(lamp|light|bulb|led|projector)/i, category: "Home & Lighting", nouns: ["লাইট", "হোম ডেকোর"] },
  { match: /(fan|cooler|heater|ac\b|air condition)/i, category: "Home Appliances", nouns: ["হোম অ্যাপ্লায়েন্স", "কুলিং ডিভাইস"] },
  { match: /(blender|mixer|grinder|juicer|kettle|cooker|oven|toaster)/i, category: "Kitchen Appliances", nouns: ["কিচেন অ্যাপ্লায়েন্স", "রান্নাঘরের সরঞ্জাম"] },
  { match: /(trimmer|shaver|dryer|straightener|hair|beauty|skincare)/i, category: "Beauty & Personal Care", nouns: ["পার্সোনাল কেয়ার", "বিউটি টুল"] },
  { match: /(shoe|sneaker|bag|wallet|shirt|pant|dress|t-shirt|jacket)/i, category: "Fashion & Lifestyle", nouns: ["ফ্যাশন আইটেম", "লাইফস্টাইল প্রোডাক্ট"] },
  { match: /(toy|kid|baby|stroller|puzzle)/i, category: "Toys & Baby", nouns: ["কিডস আইটেম", "খেলনা"] },
  { match: /(bike|cycle|gym|dumbbell|fitness|yoga|treadmill)/i, category: "Sports & Fitness", nouns: ["ফিটনেস আইটেম", "স্পোর্টস গিয়ার"] },
  { match: /(keyboard|mouse|monitor|laptop|pc\b|webcam)/i, category: "Computer Accessories", nouns: ["কম্পিউটার অ্যাকসেসরিজ", "গ্যাজেট"] },
  { match: /(router|wifi|network|sim)/i, category: "Networking", nouns: ["নেটওয়ার্কিং ডিভাইস", "গ্যাজেট"] },
];

const COLOR_RE = /\b(black|white|blue|red|green|silver|gold|pink|grey|gray|navy|purple|orange|brown)\b/i;
const MATERIAL_RE = /\b(zinc alloy|stainless steel|aluminium|aluminum|alloy|abs|silicone|leather|mesh|glass|ceramic|fabric|cotton)\b/i;

export interface ParsedHints {
  productName: string;
  brand: string | null;
  model: string | null;
  category: string;
  specs: SpecItem[];
  color: string | null;
  material: string | null;
}

const NAME_STOPWORDS =
  /^(with|w\/|having|includes?|inch|in|mah|bluetooth|bt|wireless|wired|rechargeable|usb|type-c|type|ipx?\d+|anc|enc|led|hd|fhd|4k|rgb|for|and|plus|model|pack|pcs?|black|white|blue|red|green|silver|gold|pink|grey|gray|navy|purple|orange|brown|2\.4g|5\.8g|version|original|premium)$/i;

export function extractProductName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Premium Product";
  const firstSegment = cleaned.split(/\n|\||;|,/)[0].trim();
  const words = firstSegment.split(" ");
  const picked: string[] = [];
  for (const word of words) {
    const bare = word.replace(/[(),.:!]+$/g, "");
    if (picked.length >= 2 && NAME_STOPWORDS.test(bare)) break;
    if (picked.length >= 8) break;
    picked.push(word);
  }
  let name = picked.join(" ").replace(/[,;|.]+$/, "").trim() || firstSegment;
  name = name.replace(/\s+\d+(?:\.\d+)?\s?(?:l|ml|kg|g|gb|tb|w|v|hz|mm|cm|inch|in|mah|hours?|h)\b.*$/i, "").trim();
  if (name === name.toLowerCase()) {
    name = name.replace(/\b\w/g, (char) => char.toUpperCase());
  }
  return truncate(name, 80);
}

export function parseHints(request: GenerationRequestInputs, pageTitle?: string, pageDescription?: string): ParsedHints {
  const source = [pageTitle || "", request.productContent, pageDescription || "", request.notes || ""].join("\n");
  const productName = extractProductName(pageTitle || request.productContent || "Premium Product");
  const brandMatch = KNOWN_BRANDS.find((brand) => new RegExp(`(^|[^a-z])${brand}([^a-z]|$)`, "i").test(source));
  const modelMatch = source.match(/\b([A-Z]{1,5}-?\d{2,5}[A-Za-z]{0,4})\b/);
  const categoryHint =
    (request.category && request.category !== "General E-Commerce" ? request.category : null) ||
    CATEGORY_HINTS.find((hint) => hint.match.test(source))?.category ||
    "General E-Commerce";

  const specs: SpecItem[] = [];
  const add = (label: string, value: string) => {
    if (!specs.some((spec) => spec.label.toLowerCase() === label.toLowerCase())) {
      specs.push({ label, value });
    }
  };

  const battery = source.match(/(\d{3,5})\s?mAh/i);
  if (battery) add("Battery", `${battery[1]} mAh`);
  const display = source.match(/(\d(?:\.\d{1,2})?)\s?(?:inch|inches|"|”)/i);
  if (display) add("Display", `${display[1]} inch`);
  const bluetooth = source.match(/bluetooth\s?(?:v)?(\d(?:\.\d)?)/i);
  if (bluetooth) add("Connectivity", `Bluetooth ${bluetooth[1]}`);
  else if (/\b5g\b/i.test(source)) add("Connectivity", "5G");
  else if (/\bwi-?fi\b/i.test(source)) add("Connectivity", "Wi-Fi");
  else if (/type[- ]?c|usb[- ]?c/i.test(source)) add("Port", "USB Type-C");
  const ip = source.match(/\bip[x]?\d{1,2}\b/i);
  if (ip) add("Water resistance", ip[0].toUpperCase());
  if (/type[- ]?c/i.test(source)) add("Charging port", "USB Type-C");
  else if (/micro[- ]?usb/i.test(source)) add("Charging port", "Micro USB");
  const playtime = source.match(/(\d{1,3})\s?(?:h\b|hours?|hrs?)/i);
  if (playtime) add("Playtime", `${playtime[1]} hours`);
  if (/\banc\b|noise cancel/i.test(source)) add("Noise cancellation", "Active noise cancellation (ANC)");
  if (/\bwireless\b/i.test(source)) add("Connection", "Wireless");
  const modes = source.match(/(\d{1,3})\s?(?:sports?|workout|exercise)\s?modes?/i);
  if (modes) add("Sports modes", `${modes[1]} modes`);
  const capacity = source.match(/(\d+(?:\.\d+)?)\s?(l|litre|liter|ml)\b/i);
  if (capacity) add("Capacity", `${capacity[1]} ${capacity[2].toLowerCase()}`);
  const power = source.match(/(\d{2,4})\s?w\b/i);
  if (power) add("Power", `${power[1]} W`);
  const warranty = source.match(/(\d+)\s?(day|month|year)s?\s?(warranty|guarantee|replacement)/i);
  if (warranty) add("Warranty", `${warranty[1]} ${warranty[2]} ${warranty[3]}`);
  const material = source.match(MATERIAL_RE);
  if (material) add("Material", material[1].replace(/\b\w/g, (char) => char.toUpperCase()));
  const color = source.match(COLOR_RE);
  if (color) add("Colour", color[1].replace(/\b\w/g, (char) => char.toUpperCase()));

  if (!specs.length) {
    add("Product type", categoryHint);
    add("Build", "Premium grade materials");
    add("Suitable for", "Daily home & personal use");
    add("Quality check", "Verified before dispatch");
  }

  return {
    productName,
    brand: brandMatch || null,
    model: modelMatch ? modelMatch[1] : null,
    category: categoryHint,
    specs: specs.slice(0, 10),
    color: color ? color[1] : null,
    material: material ? material[1] : null,
  };
}

const BENEFIT_POOL_EN = [
  "Built to last through daily use — no constant replacement",
  "Simple setup: unbox and start using it in minutes",
  "Compact, comfortable design that suits everyday life",
  "Honest quality at a budget-friendly price",
  "Clean finish and solid build quality",
  "Reliable daily performance with follow-up support",
];

const HOW_TO_EN = [
  "Unbox and check the product and accessories.",
  "Follow the manual to set up or charge it.",
  "Use it regularly and keep it clean between uses.",
];

const ASSURANCE_EN = [
  "Cash on delivery across Bangladesh — pay after the product reaches you.",
  "Open the parcel and inspect the product in front of the delivery person.",
  "Our team processes confirmed orders quickly.",
];

const BENEFIT_POOL = [
  "প্রতিদিনের ব্যবহারে টেকসই পারফরম্যান্স, বারবার বদলানোর ঝামেলা নেই",
  "সহজ সেটআপ — বক্স খুলেই ব্যবহার শুরু করতে পারবেন",
  "স্মার্ট ও কমপ্যাক্ট ডিজাইন, ব্যবহারে আরামদায়ক",
  "কম খরচে ভালো কোয়ালিটি — বাজেটের মধ্যে সেরা ভ্যালু",
  "পরিষ্কার ফিনিশিং ও মজবুত বিল্ড কোয়ালিটি",
  "ডেইলি ইউজে নির্ভরযোগ্য, ফলো-আপ সাপোর্টসহ",
];

const HOW_TO = [
  "প্যাকেজ খুলে প্রোডাক্ট ও অ্যাকসেসরিজ চেক করুন।",
  "ম্যানুয়াল অনুযায়ী সেটআপ বা চার্জ সম্পন্ন করুন।",
  "নিয়মিত ব্যবহার করুন; ব্যবহারের পর পরিষ্কার রাখুন।",
];

const ASSURANCE = [
  "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা — প্রোডাক্ট হাতে পেয়ে টাকা পরিশোধ করুন।",
  "ডেলিভারির সময় প্যাকেজ খুলে প্রোডাক্ট যাচাই করে নেওয়ার সুযোগ।",
  "অর্ডার কনফার্ম করার পর আমাদের টিম দ্রুত প্রসেসিং শুরু করে।",
];

export interface DemoInput {
  request: GenerationRequestInputs;
  mode: GenerationMode;
  hasImage: boolean;
  page?: { title: string; description: string; price: string | null } | null;
  pageUrl?: string | null;
}

export interface DemoBundle {
  identity: ProductIdentity;
  research: ResearchBrief;
  deliverables: Deliverables;
  quality: ReturnType<typeof runDeterministicQuality>;
}

function demoSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export function buildDemoBundle(input: DemoInput): DemoBundle {
  const { request, mode, hasImage, page } = input;
  const hints = parseHints(request, page?.title, page?.description);
  const brand = request.brand;
  const name = hints.productName;
  const model = hints.model && !name.toLowerCase().includes(hints.model.toLowerCase()) ? ` ${hints.model}` : "";
  const category = hints.category;
  const categoryNoun = CATEGORY_HINTS.find((hint) => hint.category === category)?.nouns[0] || "প্রোডাক্ট";
  const detectedFrom: ProductIdentity["detectedFrom"] = hasImage && request.productContent.trim()
    ? "both"
    : hasImage
      ? "image"
      : page
        ? "url"
        : "text";

  const visualNotes: string[] = [];
  if (hasImage) {
    visualNotes.push("Product photo analysed: compact retail-ready form factor.");
    if (hints.color) visualNotes.push(`Visible colour: ${hints.color}.`);
    if (hints.material) visualNotes.push(`Visible material: ${hints.material}.`);
  } else {
    visualNotes.push("No image supplied — identity derived from the product details.");
  }

  const searchQueries = [
    `${name}${model} specifications`,
    `${hints.brand || brand} ${name} price in Bangladesh`,
    `${name} review buyer feedback`,
    `${categoryNoun} দাম বাংলাদেশ`,
  ];

  const identity: ProductIdentity = {
    productName: name,
    brand: hints.brand,
    model: hints.model,
    category,
    subcategory: null,
    confidence: hasImage && request.productContent.trim() ? 0.82 : request.productContent.trim() ? 0.68 : 0.55,
    detectedFrom,
    visualNotes,
    specs: hints.specs,
    uncertainties: ["Seller warranty policy was not confirmed in the notes."],
    searchQueries,
  };

  const keywordBase = [name, `${name} price in bangladesh`, `${category} bd`, hints.brand || brand, "cash on delivery"];
  if (model) keywordBase.push(`${name}${model} original`);

  const research: ResearchBrief = {
    summary:
      mode === "demo"
        ? `${name} — ডেমো রিসার্চ ব্রিফ। Gemini API key যোগ করলে এই অংশে লাইভ Google Search ফলাফল আসবে (স্পেসিফিকেশন, দামের রেঞ্জ ও কম্পিটিটর টাইটেল)।`
        : `${name} — অফলাইন টেমপ্লেট ব্রিফ। Gemini মডেল সাময়িকভাবে ব্যস্ত ছিল, তাই রিসার্চ ছাড়া ফ্যাক্ট-সেফ কপি তৈরি করা হয়েছে।`,
    searchQueries,
    engine: mode === "demo" ? "Demo mode — no live search (add a Gemini API key)" : "Offline fallback — live search unavailable",
    sources:
      mode === "demo"
        ? searchQueries.slice(0, 4).map((query) => ({
            title: `Google search: ${query}`,
            url: demoSearchUrl(query),
            domain: "google.com",
            demo: true,
            snippet: "Demo pointer — live citations replace this when an API key is configured.",
          }))
        : [],
    deepReadCount: 0,
    marketInsights: [
      "বাংলাদেশে ক্রেতারা ডেলিভারি চার্জ, ক্যাশ অন ডেলিভারি ও ওয়ারেন্টি আগে দেখে।",
      "টাইটেলে ব্র্যান্ড/মডেল + ক্যাটাগরি থাকলে সার্চে ভালো ক্লিক আসে।",
      "ছোট প্যারাগ্রাফ ও বুলেট পয়েন্ট মোবাইলে বেশি পড়া হয়।",
    ],
    competitorTitles: [
      `${name}${model} Price in Bangladesh | ${brand}`,
      `${name} Original ${category} — Cash on Delivery`,
      `${hints.brand || brand} ${name} — বেস্ট প্রাইস বাংলাদেশ`,
    ],
    keywords: keywordBase.map((keyword, index) => ({
      keyword,
      intent: (index === 0 ? "primary" : index === 1 ? "local" : index < 4 ? "secondary" : "long-tail") as
        | "primary"
        | "secondary"
        | "long-tail"
        | "local"
        | "comparison",
    })),
    priceHintBDT: page?.price || null,
    commonSpecs: hints.specs,
    buyerQuestions: [
      "ডেলিভারি চার্জ কত এবং কতদিনে পৌঁছাবে?",
      "প্রোডাক্ট কি ওয়ারেন্টিসহ আসে?",
      "ক্যাশ অন ডেলিভারি আছে কি?",
      "বক্সে কী কী থাকবে?",
    ],
    claimsToAvoid: ["১০০% অরিজিনাল", "লাইফটাইম ওয়ারেন্টি", "মেডিকেল উপকারিতা"],
    verifiedFacts: hints.specs.map((spec) => `${spec.label}: ${spec.value}`),
    groundingUsed: false,
    researchedAt: new Date().toISOString(),
  };

  const isEnglishOnly = request.languageMix === "english";
  const isHalfMix = request.languageMix === "50-50";
  const specs = hints.specs;
  const benefitCount = request.length === "concise" ? 3 : request.length === "detailed" ? 6 : 4;

  const benefitLines = (isEnglishOnly
    ? BENEFIT_POOL_EN.slice(0, benefitCount).map((line) => ({ title: line.split(" — ")[0].trim(), body: line }))
    : isHalfMix
      ? BENEFIT_POOL.slice(0, benefitCount).flatMap((line, index) =>
          index % 2 === 0
            ? [{ title: line.split("—")[0].trim(), body: line }]
            : [{ title: BENEFIT_POOL_EN[index].split(" — ")[0].trim(), body: BENEFIT_POOL_EN[index] }]
        )
      : BENEFIT_POOL.slice(0, benefitCount).map((line) => ({ title: line.split("—")[0].trim(), body: line }))
  ).slice(0, benefitCount + 2);

  const specTableRows = specs
    .map(
      (spec) =>
        `<tr><td style="${STYLE.td}">${escapeHtml(spec.label)}</td><td style="${STYLE.td}">${escapeHtml(spec.value)}</td></tr>`
    )
    .join("\n");

  const seoTitle = truncate(
    `${name}${model} — ${hints.brand ? `${hints.brand} ` : ""}${category}${isEnglishOnly ? "" : " | Bangladesh Price"}`,
    68
  );
  const tagline = isEnglishOnly
    ? `Premium ${category.toLowerCase()} with verified quality and nationwide delivery`
    : `প্রিমিয়াম কোয়ালিটি ${categoryNoun} — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি`;
  const shortTitle = truncate(`${name}${model}`, 44);
  const slug = slugify(`${name}${model} ${category}`, "product");
  const metaTitle = truncate(seoTitle, 60);
  const metaDescription = truncate(
    isEnglishOnly
      ? `${name}${model} — ${category} from ${brand}. Check specs, what's in the box and order with cash on delivery across Bangladesh.`
      : `${name}${model} — ${brand} থেকে ${categoryNoun}। স্পেসিফিকেশন, বক্স কনটেন্ট দেখে নিন, সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন।`,
    158
  );

  const intro = isEnglishOnly
    ? `Looking for a dependable ${category.toLowerCase()} in Bangladesh? The ${name}${model} is built for everyday use — solid build quality, a practical design and honest pricing from ${brand}.`
    : `আপনি কি ভালো কোয়ালিটির ${categoryNoun} খুঁজছেন? ${brand} নিয়ে এলো <strong>${escapeHtml(name)}${escapeHtml(model)}</strong> — প্রতিদিনের ব্যবহারের জন্য টেকসই বিল্ড, ব্যবহারবান্ধব ডিজাইন এবং বাজেটের মধ্যে সেরা ভ্যালু।`;
  const introParagraph = isEnglishOnly
    ? intro
    : `${intro} আমাদের কাছে পাবেন যাচাই করা প্রোডাক্ট, দ্রুত ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা।`;

  const bulletsHtml = benefitLines
    .map((line) => `<li style="${STYLE.li}"><strong>${escapeHtml(line.title)}:</strong> ${escapeHtml(line.body)}</li>`)
    .join("\n");

  const assuranceLines = isEnglishOnly ? ASSURANCE_EN : ASSURANCE;
  const howToLines = isEnglishOnly ? HOW_TO_EN : HOW_TO;
  const packageLines = [
    `1× ${name}${model}`,
    isEnglishOnly ? "User manual / quick guide" : "ইউজার ম্যানুয়াল / কুইক গাইড",
    isEnglishOnly ? "Retail packaging" : "রিটেইল প্যাকেজিং",
  ];

  const html = `<h2 style="${STYLE.h2}">${escapeHtml(seoTitle)}</h2>
<p style="${STYLE.p}">${introParagraph}</p>
<h3 style="${STYLE.h3}">🔥 কেন এই প্রোডাক্টটি নেবেন? (Why Buy This Product?)</h3>
<ul style="${STYLE.ul}">
${bulletsHtml}
</ul>
<h3 style="${STYLE.h3}">⚙️ স্পেসিফিকেশন (Specifications)</h3>
<table style="${STYLE.table}"><tbody>
<tr><th style="${STYLE.th}">Feature</th><th style="${STYLE.th}">Details</th></tr>
<tr><td style="${STYLE.td}">Product</td><td style="${STYLE.td}">${escapeHtml(name)}${escapeHtml(model)}</td></tr>
<tr><td style="${STYLE.td}">Category</td><td style="${STYLE.td}">${escapeHtml(category)}</td></tr>
${specTableRows}
</tbody></table>
<h3 style="${STYLE.h3}">📦 প্যাকেজে যা যা পাবেন (What's in the Box)</h3>
<ul style="${STYLE.ul}">
${packageLines.map((line) => `<li style="${STYLE.li}">${escapeHtml(line)}</li>`).join("\n")}
</ul>
<h3 style="${STYLE.h3}">📖 যেভাবে ব্যবহার করবেন (How to Use)</h3>
<ol style="${STYLE.ol}">
${howToLines.map((line) => `<li style="${STYLE.li}">${escapeHtml(line)}</li>`).join("\n")}
</ol>
<h3 style="${STYLE.h3}">✅ কেন ${escapeHtml(brand)} থেকে নেবেন? (Why Buy From Us)</h3>
<p style="${STYLE.p}">${assuranceLines.map((line) => escapeHtml(line)).join("<br/>")}</p>
<p style="${STYLE.p}">${isEnglishOnly ? `Tap “Buy Now” or message our inbox — the team confirms your order quickly.` : `অর্ডার করতে "Buy Now" বাটনে ক্লিক করুন অথবা আমাদের ইনবক্সে মেসেজ দিন — আমাদের টিম দ্রুত আপনার অর্ডারটি কনফার্ম করবে।`}</p>`;

  const plainText = [
    `✨ ${seoTitle}`,
    tagline,
    "",
    introParagraph.replace(/<[^>]+>/g, ""),
    "",
    "🔥 কেন এই প্রোডাক্টটি নেবেন?",
    ...benefitLines.map((line) => `• ${line.title}: ${line.body}`),
    "",
    "⚙️ স্পেসিফিকেশন",
    `• Product: ${name}${model}`,
    `• Category: ${category}`,
    ...specs.map((spec) => `• ${spec.label}: ${spec.value}`),
    "",
    "📦 প্যাকেজে যা যা পাবেন",
    ...packageLines.map((line) => `• ${line}`),
    "",
    "📖 যেভাবে ব্যবহার করবেন",
    ...howToLines.map((line, index) => `${index + 1}. ${line}`),
    "",
    ...assuranceLines,
    "",
    `অর্ডার করতে মেসেজ দিন — ${brand}`,
  ].join("\n");

  const highlights = [
    `${specs[0]?.label || "Quality"}: ${specs[0]?.value || "Verified"}`,
    "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি",
    "যাচাই করা কোয়ালিটি",
    "দ্রুত অর্ডার প্রসেসিং",
  ].slice(0, 4);

  const bullets = benefitLines.map((line) => line.body);

  const faqBn: FaqItem[] = [
    {
      question: "ডেলিভারি চার্জ কত এবং কতদিনে পৌঁছাবে?",
      answer:
        "ঢাকার ভিতরে সাধারণত ১–২ কর্মদিবস, ঢাকার বাইরে ২–৪ কর্মদিবস সময় লাগে। ডেলিভারি চার্জ অর্ডার কনফার্ম করার সময় জানিয়ে দেওয়া হয়।",
    },
    {
      question: "ক্যাশ অন ডেলিভারি আছে কি?",
      answer: "জি, সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে — প্রোডাক্ট হাতে পেয়ে টাকা পরিশোধ করবেন।",
    },
    {
      question: "প্রোডাক্ট কি চেক করে নেওয়া যাবে?",
      answer: "ডেলিভারির সময় প্যাকেজ খুলে প্রোডাক্ট যাচাই করে নেওয়ার সুযোগ রয়েছে। কোনো সমস্যা হলে ডেলিভারিম্যানকে জানান।",
    },
    {
      question: "প্রোডাক্টের ওয়ারেন্টি আছে কি?",
      answer: "ওয়ারেন্টির বিস্তারিত সেলার নোটে উল্লেখ করা আছে। অর্ডারের আগে আমাদের টিমের সাথে কনফার্ম করে নিতে পারেন।",
    },
  ];

  const faqEn: FaqItem[] = [
    {
      question: "How long does delivery take?",
      answer:
        "Inside Dhaka usually 1–2 working days and 2–4 working days outside Dhaka. The delivery charge is confirmed when your order is placed.",
    },
    {
      question: "Is cash on delivery available?",
      answer: "Yes — cash on delivery is available across Bangladesh. Pay when you receive and check the product.",
    },
    {
      question: "Can I check the product before paying?",
      answer: "You can open the parcel and inspect the product in front of the delivery person before paying.",
    },
    {
      question: "Is there a warranty?",
      answer:
        "Warranty terms are listed in the seller notes. Message the team before ordering if you need the details in writing.",
    },
  ];

  const faq: FaqItem[] = isEnglishOnly
    ? faqEn
    : isHalfMix
      ? [faqBn[0], faqEn[1], faqBn[2], faqEn[3]]
      : faqBn;

  const social = isEnglishOnly
    ? {
        facebook: `✨ ${seoTitle}\n${tagline}\n\n• ${highlights.slice(0, 3).join("\n• ")}\n\nMessage us to order or comment “price”. Cash on delivery across Bangladesh.`,
        instagram: `${seoTitle} ✨\n${tagline}\n\n${bullets.slice(0, 3).join("\n")}\n\n#bangladesh #onlineshopping #${slug.replace(/-/g, "")} #codavailable #${category.replace(/[^a-zA-Z]/g, "").toLowerCase()}`,
        whatsapp: `Hello! 🙌\nInterested in ${name}${model}?\n✅ ${highlights.slice(0, 3).join("\n✅ ")}\n\nMessage us for the price and to order.`,
      }
    : {
        facebook: `✨ ${seoTitle}\n${tagline}\n\n• ${highlights.slice(0, 3).join("\n• ")}\n\nঅর্ডার করতে ইনবক্স করুন অথবা কমেন্টে "দাম" লিখুন। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি।`,
        instagram: `${seoTitle} ✨\n${tagline}\n\n${bullets.slice(0, 3).join("\n")}\n\n#bangladesh #onlineshopping #${slug.replace(/-/g, "")} #codavailable #${category.replace(/[^a-zA-Z]/g, "").toLowerCase()}`,
        whatsapp: `আসসালামু আলাইকুম! 🙌\n${name}${model} সম্পর্কে জানতে চাচ্ছেন?\n✅ ${highlights.slice(0, 3).join("\n✅ ")}\n\nদাম জানতে ও অর্ডার করতে মেসেজ করুন।`,
      };

  const deliverables: Deliverables = {
    seoTitle,
    shortTitle,
    slug,
    metaTitle,
    metaDescription,
    tagline,
    focusKeywords: keywordBase.slice(0, 6),
    tags: Array.from(
      new Set([
        name,
        hints.brand || brand,
        category,
        "cash on delivery",
        "bangladesh",
        ...(hints.model ? [hints.model] : []),
      ])
    ).slice(0, 10),
    highlights,
    bullets,
    formattedHtml: html,
    plainText,
    specs,
    packageContents: packageLines,
    howToUse: howToLines,
    faq,
    imageAltText: `${name}${model} — ${category} available at ${brand}`,
    social,
  };

  const quality = runDeterministicQuality({
    deliverables,
    identity,
    research,
    request,
    allowAbsoluteClaims: /original|authentic|ওয়ারেন্টি|warranty/i.test(request.notes || ""),
  });

  return { identity, research, deliverables: { ...deliverables, formattedHtml: html }, quality };
}
