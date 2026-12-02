import {
  buildAppConfig,
  clearApiKey,
  disableApiKey,
  resolveKeyInfo,
  setApiKey,
  validateApiKeyFormat,
} from "@/src/server/config";
import {
  catalogSize,
  invalidateCatalog,
  listAvailableModels,
  resolveModel,
  testConnection,
  verifyCandidateApiKey,
} from "@/src/server/gemini";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";

export const dynamic = "force-dynamic";

function friendlyKeyError(raw: string): string {
  if (/api key not valid|API_KEY_INVALID|invalid api key|UNAUTHENTICATED/i.test(raw)) {
    return "Google rejected that API key (invalid or deleted). Check the key at aistudio.google.com/apikey.";
  }
  if (/permission|403|PERMISSION_DENIED/i.test(raw)) {
    return "That key works but cannot access the Gemini Developer API. Enable the Generative Language API for its Google Cloud project.";
  }
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return "That key is valid, but every tested Gemini model reported quota exhaustion right now.";
  }
  return raw.replace(/\s+/g, " ").slice(0, 240);
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody<{ key?: unknown; action?: unknown }>(request);

    // Re-activate the server environment secret (`GEMINI_API_KEY`) without typing it again.
    if (body?.action === "use-env") {
      await clearApiKey();
      invalidateCatalog();
      const tested = await testConnection().catch(() => null);
      const config = await buildAppConfig({ listAvailableModels, resolveModel, catalogSize });
      return jsonResponse({
        ok: true,
        message: tested
          ? `Server default key active (${tested.model} · ${tested.latencyMs}ms).`
          : "Reverted to server default API key.",
        model: tested?.model,
        latencyMs: tested?.latencyMs,
        config,
      });
    }

    const rawKey = typeof body?.key === "string" ? body.key.trim() : "";
    if (!rawKey) throw new AppError("BAD_REQUEST", "Paste a Gemini API key first.");

    let normalizedKey: string;
    try {
      normalizedKey = validateApiKeyFormat(rawKey);
    } catch (error) {
      throw new AppError("BAD_REQUEST", error instanceof Error ? error.message : "Invalid API key format.");
    }

    // Verify the candidate key BEFORE overwriting any previously active key!
    let tested: { model: string; latencyMs: number };
    try {
      tested = await verifyCandidateApiKey(normalizedKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The key could not be verified.";
      throw new AppError("BAD_REQUEST", `That key did not work. ${friendlyKeyError(message)}`);
    }

    await setApiKey(normalizedKey);
    invalidateCatalog();
    const config = await buildAppConfig({ listAvailableModels, resolveModel, catalogSize });
    return jsonResponse({
      ok: true,
      message: `Key verified & saved (${tested.model} · ${tested.latencyMs}ms).`,
      model: tested.model,
      latencyMs: tested.latencyMs,
      config,
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode");
    const current = await resolveKeyInfo();

    if (mode === "disable" || (mode !== "revert" && current.source === "env")) {
      await disableApiKey();
      invalidateCatalog();
      const config = await buildAppConfig({ listAvailableModels, resolveModel, catalogSize });
      return jsonResponse({
        ok: true,
        message: "Disconnected from Gemini. Running in offline demo mode until you reconnect or paste a new key.",
        config,
      });
    }

    await clearApiKey();
    invalidateCatalog();
    const config = await buildAppConfig({ listAvailableModels, resolveModel, catalogSize });
    return jsonResponse({
      ok: true,
      message: config.hasApiKey
        ? "Custom key removed — server default Gemini key is active again."
        : "Saved API key removed. The app is now in demo mode.",
      config,
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
