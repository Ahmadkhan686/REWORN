import { getDb } from "@/db";
import type { LookDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { ensureSeeded, toPublicLook } from "@/lib/store";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await ensureSeeded();
    const db = await getDb();
    const rows = await db
      .collection<LookDoc>("looks")
      .find({}, { projection: { imageData: 0, manageToken: 0 } })
      .sort({ sortOrder: 1, id: 1 })
      .toArray();
    return Response.json({ looks: rows.map((r) => toPublicLook(r as LookDoc)) });
  } catch (error) {
    return errorResponse(error, "Could not load looks.");
  }
}
