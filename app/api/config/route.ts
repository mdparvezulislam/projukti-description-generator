import { buildAppConfig } from "@/src/server/config";
import { catalogSize, listAvailableModels, resolveModel } from "@/src/server/gemini";
import { handleRouteError, jsonResponse } from "@/src/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const config = await buildAppConfig({ listAvailableModels, resolveModel, catalogSize });
    return jsonResponse({ ok: true, config });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
