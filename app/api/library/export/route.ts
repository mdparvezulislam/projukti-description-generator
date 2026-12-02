import { exportAllLibraryItems } from "@/src/db/repository";
import { handleRouteError } from "@/src/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const items = await exportAllLibraryItems();
    const filename = `projukti-library-${new Date().toISOString().slice(0, 10)}.json`;
    return new Response(
      JSON.stringify({ exportedAt: new Date().toISOString(), version: 3, items }, null, 2),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return handleRouteError(request, error);
  }
}
