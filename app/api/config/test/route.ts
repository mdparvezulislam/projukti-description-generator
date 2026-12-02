import type { KeyTestResult } from "@/src/types";
import { getApiKey } from "@/src/server/config";
import { testConnection } from "@/src/server/gemini";
import { handleRouteError, jsonResponse } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    if (!(await getApiKey())) {
      throw new AppError("NO_API_KEY", "Add a Gemini API key before testing.");
    }
    const tested = await testConnection();
    const result: KeyTestResult = {
      ok: true,
      model: tested.model,
      latencyMs: tested.latencyMs,
      message: `${tested.model} answered in ${tested.latencyMs}ms.`,
    };
    return jsonResponse({ ok: true, result });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
