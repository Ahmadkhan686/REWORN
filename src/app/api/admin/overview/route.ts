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
    const [productTotal, soldTotal, featuredTotal, lookCount, subCount, userCount, customerCount, recent, statusRows, revenueRows] =
      await Promise.all([
        db.collection("products").countDocuments(),
        db.collection("products").countDocuments({ isSold: true }),
        db.collection("products").countDocuments({ isFeatured: true }),
        db.collection("looks").countDocuments(),
        db.collection("subscribers").countDocuments(),
        db.collection("users").countDocuments(),
        db.collection("users").countDocuments({ role: "customer" }),
        db.collection<OrderDoc>("orders").find({}).sort({ id: -1 }).limit(6).toArray(),
        db
          .collection("orders")
          .aggregate<{ _id: string; total: number }>([
            { $group: { _id: "$status", total: { $sum: 1 } } },
          ])
          .toArray(),
        db
          .collection("orders")
          .aggregate<{ _id: null; total: number }>([
            { $match: { status: { $ne: "cancelled" } } },
            { $group: { _id: null, total: { $sum: "$totalCents" } } },
          ])
          .toArray(),
      ]);

    const byStatus: Record<string, number> = {};
    for (const row of statusRows) byStatus[row._id] = Number(row.total);

    return Response.json({
      products: {
        total: productTotal,
        sold: soldTotal,
        available: productTotal - soldTotal,
        featured: featuredTotal,
      },
      looks: lookCount,
      subscribers: subCount,
      users: { total: userCount, customers: customerCount },
      orders: {
        total: statusRows.reduce((sum, r) => sum + Number(r.total), 0),
        byStatus,
        revenueCents: Number(revenueRows[0]?.total ?? 0),
      },
      recentOrders: recent.map(toOrderRecord),
    });
  } catch (error) {
    return errorResponse(error, "Could not load the overview.");
  }
}
