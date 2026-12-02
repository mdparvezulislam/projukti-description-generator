import type { GenerationRequest } from "../types";
import { AppError } from "./lib/errors";

const ALLOWED_MIME = /^image\/(png|jpe?g|webp|gif|heic|heif)$/i;
const MAX_IMAGE_BASE64 = 9_000_000;

export function parseGenerationBody(body: unknown): {
  request: GenerationRequest;
  image?: { mimeType: string; data: string };
} {
  if (!body || typeof body !== "object") {
    throw new AppError("BAD_REQUEST", "Request body must be a JSON object.");
  }
  const raw = body as GenerationRequest & { image?: { mimeType?: unknown; data?: unknown } };
  const request: GenerationRequest = {
    productContent: typeof raw.productContent === "string" ? raw.productContent : "",
    productUrl: typeof raw.productUrl === "string" ? raw.productUrl : undefined,
    category: typeof raw.category === "string" ? raw.category : undefined,
    brand: typeof raw.brand === "string" ? raw.brand : undefined,
    tone: raw.tone,
    length: raw.length,
    languageMix: raw.languageMix,
    layoutStyle: raw.layoutStyle,
    keywordsInclude: typeof raw.keywordsInclude === "string" ? raw.keywordsInclude : undefined,
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
    deepResearch: raw.deepResearch !== false,
    refresh: raw.refresh === true,
  };

  let image: { mimeType: string; data: string } | undefined;
  if (raw.image && typeof raw.image === "object") {
    const mimeType = typeof raw.image.mimeType === "string" ? raw.image.mimeType : "";
    const rawData = typeof raw.image.data === "string" ? raw.image.data : "";
    const data = rawData.replace(/^data:[^;]+;base64,/, "");
    if (!ALLOWED_MIME.test(mimeType)) {
      throw new AppError("BAD_REQUEST", "Unsupported image type. Use PNG, JPG or WEBP.");
    }
    if (!data || data.length > MAX_IMAGE_BASE64) {
      throw new AppError("BAD_REQUEST", "That image is too large. Please use an image under ~6 MB.");
    }
    if (!/^[A-Za-z0-9+/=\s]+$/.test(data.slice(0, 400))) {
      throw new AppError("BAD_REQUEST", "The image payload is not valid base64.");
    }
    image = { mimeType, data };
  }

  if (!request.productContent?.trim() && !request.productUrl?.trim() && !image) {
    throw new AppError("BAD_REQUEST", "Add a product photo, a product link, or a few product details first.");
  }
  return { request, image };
}
