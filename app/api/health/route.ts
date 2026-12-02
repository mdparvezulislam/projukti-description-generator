import { probeDatabaseStatus } from "@/src/db/client";
import { APP_VERSION, isDemoMode } from "@/src/server/config";
import { handleRouteError, jsonResponse } from "@/src/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const [demoMode, database] = await Promise.all([isDemoMode(), probeDatabaseStatus()]);
    return jsonResponse({
      ok: true,
      status: "ok",
      version: APP_VERSION,
      demoMode,
      database,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return handleRouteError(request, error);
  }
}
