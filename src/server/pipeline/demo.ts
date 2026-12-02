import type {
  Deliverables,
  FaqItem,
  FeatureItem,
  GenerationMode,
  GenerationRequestInputs,
  ProductIdentity,
  ResearchBrief,
  SpecItem,
} from "../../types";
import { renderDescriptionLayoutHtml, renderDescriptionLayoutPlainText } from "../../lib/layouts";
import { normalizeDescriptionHtml } from "../lib/html";
import { dedupePackageContents, dedupeSpecs } from "../lib/dedupe";
import { slugify, truncate } from "../lib/text";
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
  { match: /(lamp|light|bulb|projector|lantern|chandelier)/i, category: "Home & Lighting", nouns: ["লাইট", "হোম ডেকোর"] },
  { match: /(fan|cooler|heater|ac\b|air condition)/i, category: "Home Appliances", nouns: ["হোম অ্যাপ্লায়েন্স", "কুলিং ডিভাইস"] },
  { match: /(blender|mixer|grinder|juicer|kettle|cooker|oven|toaster)/i, category: "Kitchen Appliances", nouns: ["কিচেন অ্যাপ্লায়েন্স", "রান্নাঘরের সরঞ্জাম"] },
  { match: /(trimmer|shaver|dryer|straightener|hair|beauty|skincare)/i, category: "Beauty & Personal Care", nouns: ["পার্সোনাল কেয়ার", "বিউটি টুল"] },
  { match: /(shoe|sneaker|bag|wallet|shirt|pant|dress|t-shirt|jacket)/i, category: "Fashion & Lifestyle", nouns: ["ফ্যাশন আইটেম", "লাইফস্টাইল প্রোডাক্ট"] },
  { match: /(toy|kid|baby|stroller|puzzle)/i, category: "Toys & Baby", nouns: ["কিডস আইটেম", "খেলনা"] },
  { match: /(bike|cycle|gym|dumbbell|fitness|yoga|treadmill)/i, category: "Sports & Fitness", nouns: ["ফিটনেস আইটেম", "স্পোর্টস গিয়ার"] },
  { match: /(keyboard|mouse|monitor|laptop|pc\b|webcam)/i, category: "Computer Accessories", nouns: ["কম্পিউটার অ্যাকসেসরিজ", "গ্যাজেট"] },
  { match: /(router|wifi|network|sim)/i, category: "Networking", nouns: ["নেটওয়ার্কিং ডিভাইস", "গ্যাজেট"] },
  { match: /(charger|powerbank|power bank|cable|adapter|hub)/i, category: "Mobile Accessories", nouns: ["চার্জার", "অ্যাকসেসরিজ"] },
];

const COLOR_RE = /\b(black|white|blue|red|green|silver|gold|pink|grey|gray|navy|purple|orange|brown|multi[- ]?colou?r)\b/i;
const MATERIAL_RE = /\b(wood|acrylic|crystal|zinc alloy|stainless steel|aluminium|aluminum|alloy|abs|silicone|leather|mesh|glass|ceramic|fabric|cotton|polycarbonate)\b/gi;

export interface ParsedHints {
  productName: string;
  brand: string | null;
  model: string | null;
  category: string;
  specs: SpecItem[];
  boxItems: string[];
  color: string | null;
  material: string | null;
}

const NAME_STOPWORDS =
  /^(with|w\/|having|includes?|inch|mah|ipx?\d+|for|material|size|dimensions?|power|voltage)$/i;

export function extractProductName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Premium Product";
  const firstSegment = cleaned.split(/\n|\||;|—|–|,|\.\s+/)[0].trim();
  const words = firstSegment.split(" ");
  const picked: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const bare = word.replace(/[(),.:!]+$/g, "");
    if (picked.length >= 2 && NAME_STOPWORDS.test(bare)) break;
    if (picked.length >= 9) break;
    picked.push(word);
  }
  let name = picked.join(" ").replace(/[,;|.:]+$/, "").trim() || firstSegment;
  name = name.replace(/\s+\d+(?:\.\d+)?\s?(?:l|ml|kg|g|gb|tb|w|v|hz|mm|cm|inch|mah|hours?)\b.*$/i, "").trim();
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

  const dimensions =
    source.match(/(\d+(?:\.\d+)?\s?[″"']?\s?[DWLH]?\s?[x×]\s?\d+(?:\.\d+)?\s?[″"']?\s?[DWLH]?(?:\s?[x×]\s?\d+(?:\.\d+)?\s?[″"']?\s?[DWLH]?)?(?:\s?(?:mm|cm|in|inch|inches))?)/i);
  if (dimensions) add("Size", dimensions[1].trim());
  const battery = source.match(/(\d{3,5})\s?mAh/i);
  if (battery) add("Battery", `${battery[1]} mAh`);
  const display = !dimensions ? source.match(/(\d(?:\.\d{1,2})?)\s?(?:inch|inches|"|”)/i) : null;
  if (display) add("Display", `${display[1]} inch`);
  const power = source.match(/\b(\d{1,4}(?:\.\d+)?)\s?w\b/i);
  if (power) add("Power Output", `${power[1]}W`);
  const voltage = source.match(/(<\s?\d{1,3}\s?v|\b\d{1,3}(?:-\d{1,3})?\s?v\b)/i);
  if (voltage) add("Voltage", voltage[1].replace(/\s+/g, "").toUpperCase());
  if (/\busb(?:\s+powered|\s+power|\s+cable)?\b/i.test(source)) add("Power Source", "USB");
  const bluetooth = source.match(/bluetooth\s?(?:v)?(\d(?:\.\d)?)/i);
  if (bluetooth) add("Connectivity", `Bluetooth ${bluetooth[1]}`);
  else if (/\b5g\b/i.test(source)) add("Connectivity", "5G");
  else if (/\bwi-?fi\b/i.test(source)) add("Connectivity", "Wi-Fi");
  const ip = source.match(/\bip[x]?\d{1,2}\b/i);
  if (ip) add("Water resistance", ip[0].toUpperCase());
  if (/type[- ]?c/i.test(source)) add("Charging port", "USB Type-C");
  else if (/micro[- ]?usb/i.test(source)) add("Charging port", "Micro USB");
  const playtime = source.match(/(\d{1,3})\s?(?:h\b|hours?|hrs?)/i);
  if (playtime) add("Playtime", `${playtime[1]} hours`);
  if (/\banc\b|noise cancel/i.test(source)) add("Noise cancellation", "Active noise cancellation (ANC)");
  if (/\bwireless\b/i.test(source)) add("Connection", "Wireless");
  const ledModes = source.match(/(\d{1,3})\s?(?:in\s?1|led|light|lighting|color|colour)\s?(?:light\s?)?modes?/i);
  if (ledModes) add("Lighting Modes", `${ledModes[1]} LED modes`);
  const sportsModes = source.match(/(\d{1,3})\s?(?:sports?|workout|exercise)\s?modes?/i);
  if (sportsModes) add("Sports modes", `${sportsModes[1]} modes`);
  if (/remote\s*control/i.test(source)) add("Control Method", "Remote control");
  else if (/touch\s*control/i.test(source)) add("Control Method", "Touch control");
  const range = source.match(/(\d{1,3})\s?(?:m\b|meters?|metres?)\s*(?:range|remote)?/i);
  if (range && /remote|range|bluetooth|wireless/i.test(source)) add("Remote Range", `${range[1]} meters`);
  if (/ocean\s*wave|water\s*(?:wave|ripple|pattern)/i.test(source)) add("Projection Type", "Dynamic 3D ocean wave / water ripple");
  const capacity = source.match(/(\d+(?:\.\d+)?)\s?(l|litre|liter|ml)\b/i);
  if (capacity) add("Capacity", `${capacity[1]} ${capacity[2].toLowerCase()}`);
  const warranty = source.match(/(\d+)\s?(day|month|year)s?\s?(warranty|guarantee|replacement)/i);
  if (warranty) add("Warranty", `${warranty[1]} ${warranty[2]} ${warranty[3]}`);

  const materialMatches = Array.from(
    new Set(
      (source.match(MATERIAL_RE) || []).map((item) =>
        item.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase())
      )
    )
  );
  if (materialMatches.length) add("Material", materialMatches.join(", "));
  const color = source.match(COLOR_RE);
  if (color) add("Colour", color[1].replace(/\b\w/g, (char) => char.toUpperCase()));

  const rawBoxItems: string[] = [];
  const boxRegex = /(?:^|\n)\s*(\d+\s*[x×*]\s*[^\n,;]{3,90})/gi;
  for (const match of source.matchAll(boxRegex)) {
    rawBoxItems.push(match[1].trim());
  }
  let boxItems = dedupePackageContents(rawBoxItems, productName, modelMatch ? modelMatch[1] : null, source);
  if (!boxItems.length) {
    const inferred = [`1 x ${productName}`];
    if (/usb|type[- ]?c|charging cable/i.test(source)) inferred.push("1 x USB Power / Charging Cable");
    if (/remote\s*control/i.test(source)) inferred.push("1 x Remote Control");
    boxItems = dedupePackageContents(inferred, productName, modelMatch ? modelMatch[1] : null, source);
  }

  if (!specs.length) {
    add("Product type", categoryHint);
    add("Build", "Durable everyday construction");
    add("Suitable for", "Daily home & personal use");
    add("Quality check", "Verified before dispatch");
  }

  return {
    productName,
    brand: brandMatch || null,
    model: modelMatch ? modelMatch[1] : null,
    category: categoryHint,
    specs: dedupeSpecs(specs, 14),
    boxItems: boxItems.slice(0, 8),
    color: color ? color[1] : null,
    material: materialMatches[0] || null,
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
    boxItems: hints.boxItems,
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
    verifiedBoxContents: hints.boxItems,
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

  const layout = request.layoutStyle || "editorial-pro";
  const isEnglishOnly = request.languageMix === "english";
  const isHalfMix = request.languageMix === "50-50";
  const specs = hints.specs;
  const benefitCount = request.length === "concise" ? 4 : request.length === "detailed" ? 6 : 5;

  const benefitLines = (isEnglishOnly
    ? BENEFIT_POOL_EN.slice(0, benefitCount).map((line) => ({ title: line.split(" — ")[0].trim(), body: line }))
    : isHalfMix
      ? BENEFIT_POOL.slice(0, benefitCount).flatMap((line, index) =>
          index % 2 === 0
            ? [{ title: line.split("—")[0].trim(), body: line }]
            : [{ title: BENEFIT_POOL_EN[index].split(" — ")[0].trim(), body: BENEFIT_POOL_EN[index] }]
        )
      : BENEFIT_POOL.slice(0, benefitCount).map((line) => ({ title: line.split("—")[0].trim(), body: line }))
  ).slice(0, benefitCount + 1);

  const seoTitle = truncate(
    layout === "editorial-pro"
      ? `${name}${model} Price in Bangladesh`
      : `${name}${model} — ${hints.brand ? `${hints.brand} ` : ""}${category}${isEnglishOnly ? "" : " | Bangladesh"}`,
    68
  );
  const tagline = isEnglishOnly
    ? `Thoughtfully engineered ${category.toLowerCase()} with verified specifications and nationwide delivery`
    : `যাচাইকৃত স্পেসিফিকেশন ও প্রিমিয়াম কোয়ালিটির ${categoryNoun} — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি`;
  const shortTitle = truncate(`${name}${model}`, 44);
  const slug = slugify(`${name}${model} ${category}`, "product");
  const metaTitle = truncate(seoTitle, 60);
  const metaDescription = truncate(
    isEnglishOnly
      ? `${name}${model} — ${category} from ${brand}. View real specifications, key features & packaging content with cash on delivery across Bangladesh.`
      : `${name}${model} — ${brand} থেকে ${categoryNoun}। মূল বৈশিষ্ট্য, স্পেসিফিকেশন ও প্যাকেজিং দেখে সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন।`,
    158
  );

  const overview = isEnglishOnly
    ? `Elevate your everyday experience with the ${name}${model}. Designed for dependable ${category.toLowerCase()} performance, it combines practical usability, clean aesthetics, and verified specifications curated by ${brand}.`
    : `প্রতিদিনের ব্যবহারকে আরও সহজ ও আরামদায়ক করতে ${brand} নিয়ে এলো ${name}${model}। আধুনিক ডিজাইন, নির্ভরযোগ্য বিল্ড কোয়ালিটি এবং যাচাইকৃত স্পেসিফিকেশনের সমন্বয়ে এই ${categoryNoun} বাসা, কর্মক্ষেত্র কিংবা উপহারের জন্য চমৎকার একটি পছন্দ।`;

  const keyFeatures: FeatureItem[] = specs.slice(0, 4).map((spec) => ({
    title: spec.label,
    detail: isEnglishOnly
      ? `Equipped with verified ${spec.label.toLowerCase()} (${spec.value}), delivering consistent everyday performance and practical convenience right out of the box.`
      : `এতে রয়েছে যাচাইকৃত ${spec.label} (${spec.value}), যা প্রতিদিনের ব্যবহারে নির্ভরযোগ্য পারফরম্যান্স ও দীর্ঘস্থায়ী সুবিধা নিশ্চিত করে।`,
  }));
  benefitLines.slice(0, Math.max(2, 6 - keyFeatures.length)).forEach((line) => {
    keyFeatures.push({ title: line.title, detail: line.body });
  });

  const whyChoose = isEnglishOnly
    ? [
        `Combines practical ${category.toLowerCase()} functionality and clean aesthetics in one dependable design`,
        "Simple, user-friendly operation suitable for everyday home, desk, or personal use",
        "Thoughtful gift option for birthdays, holidays, and special occasions",
        `Inspected before dispatch by ${brand} with cash on delivery across Bangladesh`,
      ]
    : [
        "কার্যকারিতা ও আধুনিক নান্দনিক ডিজাইনের চমৎকার সমন্বয়",
        "সহজ সেটআপ ও ঝামেলামুক্ত ব্যবহার — প্রতিদিনের কাজের জন্য উপযোগী",
        "প্রিয়জন বা পরিবারের জন্য জন্মদিন ও বিশেষ উপলক্ষে চমৎকার উপহার",
        `${brand} থেকে কোয়ালিটি যাচাইকৃত ডেলিভারি এবং সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা`,
      ];

  const howToLines = isEnglishOnly ? HOW_TO_EN : HOW_TO;
  const packageLines = hints.boxItems.length
    ? hints.boxItems
    : [
        `1 x ${name}${model}`,
        isEnglishOnly ? "1 x User Manual / Quick Guide" : "1 x ইউজার ম্যানুয়াল / কুইক গাইড",
      ];

  const highlights = [
    `${specs[0]?.label || "Quality"}: ${specs[0]?.value || "Verified"}`,
    isEnglishOnly ? "Cash on delivery in BD" : "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি",
    isEnglishOnly ? "Verified specifications" : "যাচাই করা স্পেসিফিকেশন",
    isEnglishOnly ? "Doorstep parcel check" : "পার্চেজ ও ডেলিভারি চেক সুবিধা",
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

  const baseDeliverables: Deliverables = {
    seoTitle,
    shortTitle,
    slug,
    metaTitle,
    metaDescription,
    tagline,
    overview,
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
    keyFeatures,
    bullets,
    whyChoose,
    formattedHtml: "",
    plainText: "",
    specs,
    packageContents: packageLines,
    howToUse: howToLines,
    faq,
    imageAltText: `${name}${model} — ${category} available at ${brand}`,
    social,
  };

  const html = normalizeDescriptionHtml(
    renderDescriptionLayoutHtml(
      baseDeliverables,
      identity,
      { brand, languageMix: request.languageMix },
      layout
    )
  );
  const plainText = renderDescriptionLayoutPlainText(
    baseDeliverables,
    identity,
    { brand, languageMix: request.languageMix },
    layout
  );

  const deliverables: Deliverables = {
    ...baseDeliverables,
    formattedHtml: html,
    plainText,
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
