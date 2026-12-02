import { deleteLibraryItem, getLibraryItem, updateLibraryItem } from "@/src/db/repository";
import { handleRouteError, jsonResponse, readJsonBody } from "@/src/server/http";
import { AppError } from "@/src/server/lib/errors";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

async function resolveId(context: RouteContext): Promise<string> {
  const params = await context.params;
  return decodeURIComponent(params.id || "");
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const id = await resolveId(context);
    const item = await getLibraryItem(id);
    if (!item) throw new AppError("NOT_FOUND", "That saved listing no longer exists.");
    return jsonResponse({ ok: true, item });
  } catch (error) {
    return handleRouteError(request, error);
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    const id = await resolveId(context);
    const body = await readJsonBody<{ brand?: unknown; title?: unknown }>(request);
    const brand = typeof body?.brand === "string" ? body.brand : undefined;
    const title = typeof body?.title === "string" ? body.title : undefined;
    if (!brand && !title) throw new AppError("BAD_REQUEST", "Provide a brand or title to update.");
    const item = await updateLibraryItem(id, { brand, title });
    if (!item) throw new AppError("NOT_FOUND", "That saved listing no longer exists.");
    return jsonResponse({ ok: true, item });
  } catch (error) {
    return handleRouteError(request, error);
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    const id = await resolveId(context);
    const deleted = await deleteLibraryItem(id);
    if (!deleted) throw new AppError("NOT_FOUND", "That saved listing no longer exists.");
    return jsonResponse({ ok: true, id });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
