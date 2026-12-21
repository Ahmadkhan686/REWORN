import { getDb } from "@/db";
import type { OrderDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { toOrderRecord } from "@/lib/orders";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const db = await getDb();
    const rows = await db.collection<OrderDoc>("orders").find({}).sort({ id: -1 }).limit(200).toArray();
    return Response.json({ orders: rows.map(toOrderRecord) });
  } catch (error) {
    return errorResponse(error, "Could not load orders.");
  }
}
