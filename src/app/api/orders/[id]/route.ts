import { getDb } from "@/db";
import type { OrderDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { toOrderRecord } from "@/lib/orders";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

async function loadOwned(id: number) {
  const session = await getSessionUser();
  if (!session) fail(401, "Sign in to view this order.");
  const db = await getDb();
  const row = await db.collection<OrderDoc>("orders").findOne({ id });
  if (!row) fail(404, "Order not found.");
  const owns =
    session.role === "admin" || row.userId === session.id || row.buyerEmail === session.email;
  if (!owns) fail(403, "This order belongs to another account.");
  return { row, session };
}

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const id = v.id((await params).id, "order");
    const { row } = await loadOwned(id);
    return Response.json({ order: toOrderRecord(row) });
  } catch (error) {
    return errorResponse(error, "Could not load this order.");
  }
}

/** Shopper cancel (only while pending). */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const id = v.id((await params).id, "order");
    const { row } = await loadOwned(id);
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    if (body.action !== "cancel") fail(400, "Unsupported action.");
    if (row.status !== "pending") {
      fail(409, "Only pending orders can be cancelled. Contact the shop for help.");
    }
    const db = await getDb();
    const updated = await db
      .collection<OrderDoc>("orders")
      .findOneAndUpdate(
        { id },
        { $set: { status: "cancelled", statusUpdatedAt: new Date() } },
        { returnDocument: "after" },
      );
    if (!updated) fail(404, "Order not found.");
    return Response.json({ order: toOrderRecord(updated) });
  } catch (error) {
    return errorResponse(error, "Could not cancel this order.");
  }
}
