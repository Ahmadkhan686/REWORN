import { getDb } from "@/db";
import type { LookDoc } from "@/db/schema";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "look");
    const body = await request.json().catch(() => ({}));
    const token = typeof body.manageToken === "string" ? body.manageToken : "";
    if (token.length !== 48) fail(400, "Invalid look request.");

    const db = await getDb();
    const deleted = await db
      .collection<LookDoc>("looks")
      .findOneAndDelete({ id, manageToken: token, isSample: false });
    if (!deleted) fail(403, "This look cannot be removed from this browser.");
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not remove this look.");
  }
}
