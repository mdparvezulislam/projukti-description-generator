import { clearLibrary } from "@/src/db/repository";
import { handleRouteError, jsonResponse } from "@/src/server/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const removed = await clearLibrary();
    return jsonResponse({ ok: true, removed });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
