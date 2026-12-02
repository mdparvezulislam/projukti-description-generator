import { enforceRateLimit } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { parseGenerationBody } from "@/src/server/parseGeneration";
import { runGeneration } from "@/src/server/pipeline";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    await enforceRateLimit(request, {
      scope: "generate",
      windowMs: 10 * 60 * 1000,
      max: 80,
      label: "generation requests",
    });
    const body = await readJsonBody(request);
    const { request: genReq, image } = parseGenerationBody(body);
    const result = await runGeneration({
      request: genReq,
      image,
      signal: request.signal,
      refresh: genReq.refresh,
    });
    return jsonResponse({ ok: true, result });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
