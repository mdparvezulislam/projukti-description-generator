import type { GenerationResult } from "@/src/types";
import { libraryStats, listLibrary, saveToLibrary, summaryOf } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const [items, stats] = await Promise.all([listLibrary(), libraryStats()]);
    return jsonResponse({ ok: true, items, stats });
  } catch (error) {
    return handleRouteError(request, error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody<{ result?: GenerationResult; thumbnailUrl?: unknown }>(request);
    const result = body?.result;
    const thumbnailUrl = typeof body?.thumbnailUrl === "string" ? body.thumbnailUrl : undefined;
    if (!result?.id || !result?.deliverables?.formattedHtml || !result.identity || !result.input) {
      throw new AppError("BAD_REQUEST", "Nothing to save: the listing is incomplete.");
    }
    const item = await saveToLibrary({ result, thumbnailUrl });
    return jsonResponse({ ok: true, item, summary: summaryOf(item) });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
