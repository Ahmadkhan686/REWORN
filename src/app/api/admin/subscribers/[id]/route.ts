import { getDb } from "@/db";
import { requireAdmin } from "@/lib/admin-guard";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "subscriber");
    const db = await getDb();
    const result = await db.collection("subscribers").deleteOne({ id });
    if (result.deletedCount === 0) fail(404, "Subscriber not found.");
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not remove this subscriber.");
  }
}
