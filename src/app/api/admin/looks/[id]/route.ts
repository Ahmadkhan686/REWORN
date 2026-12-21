import { getDb } from "@/db";
import type { LookDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { toPublicLook } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "look");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const patch: Partial<LookDoc> = {};

    if (body.name !== undefined) patch.name = v.string(body.name, "Look name", { min: 2, max: 60 });
    if (body.description !== undefined)
      patch.description = v.string(body.description, "Description", { min: 2, max: 220 });
    if (body.styledWith !== undefined)
      patch.styledWith = v.string(body.styledWith, "Styled with", { required: false, max: 200 }) || null;
    if (body.modelNote !== undefined)
      patch.modelNote = v.string(body.modelNote, "Model note", { required: false, max: 120 }) || null;
    if (body.stylingNote !== undefined)
      patch.stylingNote = v.string(body.stylingNote, "Styling tip", { required: false, max: 240 }) || null;
    if (body.sortOrder !== undefined) {
      const n = Number(body.sortOrder);
      if (!Number.isInteger(n) || n < 0 || n > 999) fail(400, "Sort order must be 0–999.");
      patch.sortOrder = n;
    }
    if (Object.keys(patch).length === 0) fail(400, "Nothing to update.");

    const db = await getDb();
    const updated = await db
      .collection<LookDoc>("looks")
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: "after" });
    if (!updated) fail(404, "Look not found.");
    return Response.json({ look: toPublicLook(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update this look.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "look");
    const db = await getDb();
    const deleted = await db.collection<LookDoc>("looks").findOneAndDelete({ id });
    if (!deleted) fail(404, "Look not found.");
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete this look.");
  }
}
