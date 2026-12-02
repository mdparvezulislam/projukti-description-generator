import { AppError } from "./lib/errors";
import { createLogger } from "./lib/logger";

const log = createLogger("http");

export function jsonResponse(payload: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new AppError("BAD_REQUEST", "Could not read request body.");
  }
  if (!raw.trim()) return {} as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new AppError("BAD_REQUEST", "Malformed JSON body.");
  }
}

export function handleRouteError(request: Request, error: unknown): Response {
  const url = new URL(request.url);
  if (error instanceof AppError) {
    if (error.status >= 500) {
      log.error(`${request.method} ${url.pathname} → ${error.code}: ${error.message}`);
    } else {
      log.warn(`${request.method} ${url.pathname} → ${error.code}: ${error.message}`);
    }
    return jsonResponse(
      {
        ok: false,
        error: error.message,
        code: error.code,
        ...(error.detail ? { detail: error.detail } : {}),
      },
      error.status
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected server error.";
  log.error(`${request.method} ${url.pathname} → INTERNAL`, message);
  return jsonResponse({ ok: false, error: message, code: "INTERNAL" }, 500);
}
