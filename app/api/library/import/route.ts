import { importLibraryItems } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody<{ items?: unknown }>(request);
    if (!Array.isArray(body?.items)) {
      throw new AppError("BAD_REQUEST", "Expected an array of saved listings.");
    }
    const { added, skipped } = await importLibraryItems(body.items);
    return jsonResponse({ ok: true, added, skipped });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
