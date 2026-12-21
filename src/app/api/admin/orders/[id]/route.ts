import { getDb } from "@/db";
import { ORDER_STATUSES, type OrderDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { toOrderRecord } from "@/lib/orders";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "order");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));

    const patch: Partial<OrderDoc> = { statusUpdatedAt: new Date() };
    if (body.status !== undefined) patch.status = v.enum(body.status, ORDER_STATUSES, "status");
    if (body.adminNote !== undefined) {
      patch.adminNote = v.string(body.adminNote, "Admin note", { required: false, max: 600 }) || null;
    }
    if (patch.status === undefined && patch.adminNote === undefined) fail(400, "Nothing to update.");

    const db = await getDb();
    const updated = await db
      .collection<OrderDoc>("orders")
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: "after" });
    if (!updated) fail(404, "Order not found.");
    return Response.json({ order: toOrderRecord(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update this order.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "order");
    const db = await getDb();
    const row = await db.collection<OrderDoc>("orders").findOne({ id }, { projection: { status: 1 } });
    if (!row) fail(404, "Order not found.");
    if (row.status !== "cancelled") fail(409, "Only cancelled orders can be deleted.");
    await db.collection("orders").deleteOne({ id });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete this order.");
  }
}
