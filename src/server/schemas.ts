import { Type } from "./gemini";

const stringArray = { type: Type.ARRAY, items: { type: Type.STRING } };

const specItem = {
  type: Type.OBJECT,
  properties: {
    label: { type: Type.STRING },
    value: { type: Type.STRING },
  },
  required: ["label", "value"],
};

const featureItem = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    detail: { type: Type.STRING },
  },
  required: ["title", "detail"],
};

export const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    productName: { type: Type.STRING },
    brand: { type: Type.STRING },
    model: { type: Type.STRING },
    category: { type: Type.STRING },
    subcategory: { type: Type.STRING },
    confidence: { type: Type.NUMBER },
    detectedFrom: { type: Type.STRING },
    visualNotes: stringArray,
    specs: { type: Type.ARRAY, items: specItem },
    boxItems: stringArray,
    uncertainties: stringArray,
    searchQueries: stringArray,
  },
  required: [
    "productName",
    "category",
    "confidence",
    "detectedFrom",
    "visualNotes",
    "specs",
    "boxItems",
    "uncertainties",
    "searchQueries",
  ],
};

export const researchSchema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    marketInsights: stringArray,
    competitorTitles: stringArray,
    keywords: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          intent: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ["keyword", "intent"],
      },
    },
    priceHintBDT: { type: Type.STRING },
    commonSpecs: { type: Type.ARRAY, items: specItem },
    verifiedBoxContents: stringArray,
    buyerQuestions: stringArray,
    claimsToAvoid: stringArray,
    verifiedFacts: stringArray,
  },
  required: [
    "summary",
    "marketInsights",
    "competitorTitles",
    "keywords",
    "commonSpecs",
    "verifiedBoxContents",
    "buyerQuestions",
    "claimsToAvoid",
    "verifiedFacts",
  ],
};

export const deepReadSchema = {
  type: Type.OBJECT,
  properties: {
    facts: stringArray,
    specs: { type: Type.ARRAY, items: specItem },
    boxContents: stringArray,
    priceNotes: stringArray,
    buyerQuestions: stringArray,
    warnings: stringArray,
  },
  required: ["facts", "specs", "boxContents", "priceNotes", "buyerQuestions", "warnings"],
};

export const deliverablesSchema = {
  type: Type.OBJECT,
  properties: {
    seoTitle: { type: Type.STRING },
    shortTitle: { type: Type.STRING },
    slug: { type: Type.STRING },
    metaTitle: { type: Type.STRING },
    metaDescription: { type: Type.STRING },
    tagline: { type: Type.STRING },
    overview: { type: Type.STRING },
    focusKeywords: stringArray,
    tags: stringArray,
    highlights: stringArray,
    keyFeatures: { type: Type.ARRAY, items: featureItem },
    bullets: stringArray,
    whyChoose: stringArray,
    formattedHtml: { type: Type.STRING },
    plainText: { type: Type.STRING },
    specs: { type: Type.ARRAY, items: specItem },
    packageContents: stringArray,
    howToUse: stringArray,
    faq: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ["question", "answer"],
      },
    },
    imageAltText: { type: Type.STRING },
    social: {
      type: Type.OBJECT,
      properties: {
        facebook: { type: Type.STRING },
        instagram: { type: Type.STRING },
        whatsapp: { type: Type.STRING },
      },
      required: ["facebook", "instagram", "whatsapp"],
    },
  },
  required: [
    "seoTitle",
    "shortTitle",
    "slug",
    "metaTitle",
    "metaDescription",
    "tagline",
    "overview",
    "focusKeywords",
    "tags",
    "highlights",
    "keyFeatures",
    "bullets",
    "whyChoose",
    "formattedHtml",
    "plainText",
    "specs",
    "packageContents",
    "howToUse",
    "faq",
    "imageAltText",
    "social",
  ],
};

export const qcSchema = {
  type: Type.OBJECT,
  properties: {
    score: { type: Type.INTEGER },
    checks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          status: { type: Type.STRING, enum: ["pass", "warn", "fail"] },
          detail: { type: Type.STRING },
        },
        required: ["id", "label", "status", "detail"],
      },
    },
    notes: stringArray,
    summary: { type: Type.STRING },
  },
  required: ["score", "checks", "notes", "summary"],
};
