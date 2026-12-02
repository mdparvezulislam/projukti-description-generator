export type ErrorCode =
  | "BAD_REQUEST"
  | "NO_API_KEY"
  | "UPSTREAM_UNAVAILABLE"
  | "UPSTREAM_INVALID"
  | "TIMEOUT"
  | "ABORTED"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "FETCH_BLOCKED"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  NO_API_KEY: 412,
  UPSTREAM_UNAVAILABLE: 503,
  UPSTREAM_INVALID: 502,
  TIMEOUT: 504,
  ABORTED: 499,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  FETCH_BLOCKED: 400,
  INTERNAL: 500,
};

export class AppError extends Error {
  code: ErrorCode;
  status: number;
  detail?: string;

  constructor(code: ErrorCode, message: string, detail?: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.detail = detail;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    ((error as { name?: string }).name === "AbortError" ||
      (error as { code?: string }).code === "ABORT_ERR")
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown error";
  }
}

/** Classify a Gemini SDK / network failure so the fallback chain can react. */
export function classifyUpstreamError(error: unknown): {
  retryable: boolean;
  retryAfterMs: number;
  code: ErrorCode;
  message: string;
} {
  const raw = errorMessage(error);
  const lower = raw.toLowerCase();
  const status = (error as { status?: number; code?: number } | null)?.status;
  const has429 = status === 429 || lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota");
  const has503 =
    status === 503 ||
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded");
  const has500 = status === 500 || lower.includes("500") || lower.includes("internal");
  const timeout = lower.includes("timed out") || lower.includes("timeout") || lower.includes("etimedout");
  const aborted = lower.includes("aborted") || lower.includes("canceled") || lower.includes("cancelled");
  const badRequest =
    status === 400 ||
    lower.includes("400") ||
    lower.includes("invalid_argument") ||
    lower.includes("api key") ||
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("not found") ||
    lower.includes("404");

  if (aborted) return { retryable: false, retryAfterMs: 0, code: "ABORTED", message: raw };
  if (timeout) return { retryable: true, retryAfterMs: 0, code: "TIMEOUT", message: raw };
  if (has429) return { retryable: true, retryAfterMs: 1500, code: "UPSTREAM_UNAVAILABLE", message: raw };
  if (has503 || has500) return { retryable: true, retryAfterMs: 700, code: "UPSTREAM_UNAVAILABLE", message: raw };
  if (badRequest) return { retryable: false, retryAfterMs: 0, code: "UPSTREAM_INVALID", message: raw };
  return { retryable: true, retryAfterMs: 400, code: "UPSTREAM_UNAVAILABLE", message: raw };
}
