import { getDb } from "@/db";
import type { UserDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const db = await getDb();
    const rows = await db
      .collection<UserDoc>("users")
      .aggregate<UserDoc & { orderCount: number }>([
        { $sort: { id: -1 } },
        { $limit: 200 },
        {
          $lookup: {
            from: "orders",
            localField: "id",
            foreignField: "userId",
            as: "userOrders",
          },
        },
        { $addFields: { orderCount: { $size: "$userOrders" } } },
        { $project: { userOrders: 0, passwordHash: 0 } },
      ])
      .toArray();
    return Response.json({
      users: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        handle: r.handle,
        orderCount: Number(r.orderCount),
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return errorResponse(error, "Could not load users.");
  }
}
