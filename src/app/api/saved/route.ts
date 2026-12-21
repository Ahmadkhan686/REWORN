import { getDb, nextId } from "@/db";
import type { ProductDoc, SavedItemDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to sync saved finds.");
    const db = await getDb();
    const rows = await db
      .collection<SavedItemDoc>("saved_items")
      .find({ userId: session.id })
      .sort({ id: 1 })
      .toArray();
    return Response.json({ ids: rows.map((r) => r.productId) });
  } catch (error) {
    return errorResponse(error, "Could not load saved finds.");
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to sync saved finds.");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const productId = v.id(body.productId, "piece");

    const db = await getDb();
    const products = db.collection<ProductDoc>("products");
    const product = await products.findOne({ id: productId }, { projection: { id: 1, likesCount: 1 } });
    if (!product) fail(404, "That piece no longer exists.");

    const savedCol = db.collection<SavedItemDoc>("saved_items");
    const existing = await savedCol.findOne({ userId: session.id, productId });
    const saved = !existing;
    if (existing) {
      await savedCol.deleteOne({ id: existing.id });
    } else {
      await savedCol.updateOne(
        { userId: session.id, productId },
        { $setOnInsert: { id: await nextId("saved_items"), createdAt: new Date() } },
        { upsert: true },
      );
    }
    const nextLikes = Math.max(0, (product.likesCount ?? 0) + (saved ? 1 : -1));
    await products.updateOne({ id: productId }, { $set: { likesCount: nextLikes } });

    return Response.json({ saved, likesCount: nextLikes });
  } catch (error) {
    return errorResponse(error, "Could not update saved finds.");
  }
}
