import { enforceRateLimit } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";
import { fetchImageAsData, fetchProductPage } from "@/src/server/lib/safeFetch";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    await enforceRateLimit(request, {
      scope: "import-url",
      windowMs: 5 * 60 * 1000,
      max: 40,
      label: "URL imports",
    });
    const body = await readJsonBody<{ url?: unknown }>(request);
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) throw new AppError("BAD_REQUEST", "Paste a product page URL.");
    if (url.length > 2000) throw new AppError("BAD_REQUEST", "That URL is too long.");

    const page = await fetchProductPage(url, { timeoutMs: 15_000, signal: request.signal });
    let image: { mimeType: string; data: string; previewUrl: string } | undefined;
    let notice: string | undefined;
    if (page.images[0]) {
      try {
        image = await fetchImageAsData(page.images[0], { signal: request.signal });
      } catch {
        notice = "The page imported, but its main image could not be downloaded — you can upload one manually.";
      }
    } else {
      notice = "No product image was found on that page — add one manually for vision analysis.";
    }

    return jsonResponse({
      ok: true,
      data: {
        url: page.url,
        title: page.structuredName || page.title || "",
        description: page.description || page.text.slice(0, 1200),
        price: page.price,
        siteName: page.siteName,
        image,
        notice,
      },
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
