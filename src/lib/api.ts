import type {
  AppConfig,
  GenerationRequest,
  GenerationResult,
  KeyTestResult,
  LibraryItem,
  LibrarySummary,
  ModelBinding,
  StreamEvent,
} from "../types";

export class ApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function readError(response: Response): Promise<ApiError> {
  let message = `Request failed with HTTP ${response.status}.`;
  let code: string | undefined;
  try {
    const json = (await response.json()) as { error?: string; code?: string };
    if (json.error) message = json.error;
    code = json.code;
  } catch {
    /* non-JSON error */
  }
  return new ApiError(message, response.status, code);
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(
      "The app server is not responding. Is `pnpm dev` still running?",
      0,
      "NETWORK"
    );
  }
  if (!response.ok) throw await readError(response);
  return (await response.json()) as T;
}

/* ── Config ──────────────────────────────────────────────────────────── */

export function getConfig(): Promise<{ ok: true; config: AppConfig }> {
  return requestJson("/api/config");
}

export function saveApiKey(key: string): Promise<{
  ok: true;
  message: string;
  model?: string;
  latencyMs?: number;
  config: AppConfig;
}> {
  return requestJson("/api/config/key", { method: "POST", body: JSON.stringify({ key }) });
}

export function restoreServerApiKey(): Promise<{
  ok: true;
  message: string;
  model?: string;
  latencyMs?: number;
  config: AppConfig;
}> {
  return requestJson("/api/config/key", { method: "POST", body: JSON.stringify({ action: "use-env" }) });
}

export function removeApiKey(mode?: "revert" | "disable"): Promise<{ ok: true; message: string; config: AppConfig }> {
  const qs = mode ? `?mode=${encodeURIComponent(mode)}` : "";
  return requestJson(`/api/config/key${qs}`, { method: "DELETE" });
}

export function testApiKey(): Promise<{ ok: true; result: KeyTestResult }> {
  return requestJson("/api/config/test", { method: "POST", body: JSON.stringify({}) });
}

export function getModels(refresh = false): Promise<{
  ok: true;
  available: string[];
  catalogAvailable: boolean;
  bindings: ModelBinding[];
}> {
  return requestJson(`/api/models${refresh ? "?refresh=1" : ""}`);
}

export function clearGenerationCache(): Promise<{ ok: true; cleared: number }> {
  return requestJson("/api/config/cache/clear", { method: "POST", body: JSON.stringify({}) });
}

/* ── Generation ──────────────────────────────────────────────────────── */

export function generate(request: GenerationRequest): Promise<{ ok: true; result: GenerationResult }> {
  return requestJson("/api/generate", { method: "POST", body: JSON.stringify(request) });
}

export interface StreamHandlers {
  onStage?: (event: Extract<StreamEvent, { type: "stage" }>) => void;
  onResult?: (result: GenerationResult) => void;
}

/**
 * POST + Server-Sent-Events consumer. EventSource cannot POST, so we read the
 * stream manually and parse `data:` frames.
 */
export async function streamGeneration(
  request: GenerationRequest,
  handlers: StreamHandlers,
  signal: AbortSignal
): Promise<GenerationResult> {
  let response: Response;
  try {
    response = await fetch("/api/generate/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError("Could not reach the generation server.", 0, "NETWORK");
  }
  if (!response.ok) throw await readError(response);
  if (!response.body) throw new ApiError("Streaming is not supported by this browser.", 0, "STREAM");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: GenerationResult | null = null;
  let streamError: ApiError | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");

      for (const line of frame.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        let event: StreamEvent;
        try {
          event = JSON.parse(payload) as StreamEvent;
        } catch {
          continue;
        }
        if (event.type === "stage") handlers.onStage?.(event);
        else if (event.type === "result") {
          result = event.result;
          handlers.onResult?.(event.result);
        } else if (event.type === "error") {
          streamError = new ApiError(event.message, 500, event.code);
        }
      }
    }
  }

  if (streamError) throw streamError;
  if (!result) throw new ApiError("The generation stream ended without a result. Please retry.", 0, "STREAM");
  return result;
}

export function refineListing(
  result: GenerationResult,
  instruction: string
): Promise<{ ok: true; result: GenerationResult; message: string }> {
  return requestJson("/api/refine", {
    method: "POST",
    body: JSON.stringify({ result, instruction }),
  });
}

/* ── URL import ──────────────────────────────────────────────────────── */

export function importProductUrl(url: string): Promise<{
  ok: true;
  data: {
    url: string;
    title: string;
    description: string;
    price: string | null;
    siteName: string | null;
    image?: { mimeType: string; data: string; previewUrl: string };
    notice?: string;
  };
}> {
  return requestJson("/api/import-url", { method: "POST", body: JSON.stringify({ url }) });
}

/* ── Library ─────────────────────────────────────────────────────────── */

export function listLibrary(): Promise<{
  ok: true;
  items: LibrarySummary[];
  stats: { count: number; bytes: number };
}> {
  return requestJson("/api/library");
}

export function saveLibraryItem(
  result: GenerationResult,
  thumbnailUrl?: string
): Promise<{ ok: true; item: LibraryItem; summary: LibrarySummary }> {
  return requestJson("/api/library", {
    method: "POST",
    body: JSON.stringify({ result, thumbnailUrl }),
  });
}

export function getLibraryItem(id: string): Promise<{ ok: true; item: LibraryItem }> {
  return requestJson(`/api/library/${encodeURIComponent(id)}`);
}

export function updateLibraryItem(
  id: string,
  patch: { brand?: string; title?: string }
): Promise<{ ok: true; item: LibraryItem }> {
  return requestJson(`/api/library/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function deleteLibraryItem(id: string): Promise<{ ok: true; id: string }> {
  return requestJson(`/api/library/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function clearLibrary(): Promise<{ ok: true; removed: number }> {
  return requestJson("/api/library/clear", { method: "POST", body: JSON.stringify({}) });
}

export function importLibrary(items: unknown[]): Promise<{ ok: true; added: number; skipped: number }> {
  return requestJson("/api/library/import", { method: "POST", body: JSON.stringify({ items }) });
}
