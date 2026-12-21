import { getDb } from "@/db";
import type { SubscriberDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const db = await getDb();
    const rows = await db
      .collection<SubscriberDoc>("subscribers")
      .find({})
      .sort({ id: -1 })
      .limit(500)
      .toArray();
    return Response.json({
      subscribers: rows.map((r) => ({
        id: r.id,
        email: r.email,
        interest: r.interest,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return errorResponse(error, "Could not load subscribers.");
  }
}
