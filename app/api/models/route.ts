import type { ModelBinding, TaskKind } from "@/src/types";
import { listAvailableModels, resolveModel } from "@/src/server/gemini";
import { handleRouteError, jsonResponse } from "@/src/server/http";

export const dynamic = "force-dynamic";

const TASKS: TaskKind[] = ["analyze", "research", "write", "qc", "refine"];

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const force = url.searchParams.get("refresh") === "1";
    const available = await listAvailableModels(force).catch(() => null);
    const bindings: ModelBinding[] = await Promise.all(
      TASKS.map(async (task) => {
        const resolved = await resolveModel(task, available);
        return { task, model: resolved.model, source: resolved.source };
      })
    );
    return jsonResponse({
      ok: true,
      available: available || [],
      catalogAvailable: Boolean(available?.length),
      bindings,
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
