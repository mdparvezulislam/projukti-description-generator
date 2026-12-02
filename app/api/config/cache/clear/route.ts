import { clearAllCachedResults } from "@/src/db/repository";
import { handleRouteError, jsonResponse } from "@/src/server/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const cleared = await clearAllCachedResults();
    return jsonResponse({ ok: true, cleared });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
