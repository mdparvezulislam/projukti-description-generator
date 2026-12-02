import type { StreamEvent } from "@/src/types";
import { enforceRateLimit } from "@/src/db/repository";
import { handleRouteError, readJsonBody } from "@/src/server/http";
import { AppError, isAbortError } from "@/src/server/lib/errors";
import { createLogger } from "@/src/server/lib/logger";
import { parseGenerationBody } from "@/src/server/parseGeneration";
import { runGeneration } from "@/src/server/pipeline";

export const dynamic = "force-dynamic";

const log = createLogger("sse");

export async function POST(request: Request): Promise<Response> {
  let parsedBody: ReturnType<typeof parseGenerationBody>;
  try {
    await enforceRateLimit(request, {
      scope: "generate",
      windowMs: 10 * 60 * 1000,
      max: 80,
      label: "generation requests",
    });
    const body = await readJsonBody(request);
    parsedBody = parseGenerationBody(body);
  } catch (error) {
    return handleRouteError(request, error);
  }

  const encoder = new TextEncoder();
  const controller = new AbortController();
  const onRequestAbort = () => controller.abort();
  request.signal?.addEventListener("abort", onRequestAbort, { once: true });

  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(streamController) {
      const send = (event: StreamEvent) => {
        if (closed) return;
        try {
          streamController.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          streamController.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          closed = true;
        }
      }, 15_000);

      try {
        const result = await runGeneration({
          request: parsedBody.request,
          image: parsedBody.image,
          signal: controller.signal,
          refresh: parsedBody.request.refresh,
          onProgress: (event) => send({ type: "stage", ...event, at: Date.now() }),
        });
        send({ type: "result", result });
      } catch (error) {
        if (isAbortError(error) || controller.signal.aborted) {
          log.info("Generation SSE stream aborted by client.");
        } else {
          const appError =
            error instanceof AppError
              ? error
              : new AppError("INTERNAL", error instanceof Error ? error.message : "Generation failed.");
          log.error("Generation SSE stream failed", appError.message);
          send({ type: "error", message: appError.message, code: appError.code, at: Date.now() });
        }
      } finally {
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        request.signal?.removeEventListener("abort", onRequestAbort);
        try {
          streamController.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      controller.abort();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
