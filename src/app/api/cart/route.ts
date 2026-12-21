import { getDb, nextId } from "@/db";
import type { CartItemDoc, ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { PUBLIC_PRODUCT_PROJECTION, toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to sync your bag.");
    const db = await getDb();
    const rows = await db
      .collection<CartItemDoc>("cart_items")
      .find({ userId: session.id })
      .sort({ id: 1 })
      .toArray();
    const ids = rows.map((r) => r.productId);
    const productRows = ids.length
      ? await db
          .collection<ProductDoc>("products")
          .find({ id: { $in: ids } }, { projection: PUBLIC_PRODUCT_PROJECTION })
          .toArray()
      : [];
    const byId = new Map(productRows.map((p) => [p.id, toPublicProduct(p as ProductDoc)]));
    const items = rows
      .filter((r) => byId.has(r.productId) && !byId.get(r.productId)!.isSold)
      .map((r) => ({
        productId: r.productId,
        fulfillment: r.fulfillment,
        product: byId.get(r.productId)!,
      }));
    return Response.json({ items });
  } catch (error) {
    return errorResponse(error, "Could not load your bag.");
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to sync your bag.");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const productId = v.id(body.productId, "piece");
    const fulfillment = v.fulfillment(body.fulfillment);

    const db = await getDb();
    const product = await db
      .collection<ProductDoc>("products")
      .findOne({ id: productId }, { projection: { id: 1, isSold: 1 } });
    if (!product) fail(404, "That piece no longer exists.");
    if (product.isSold) fail(409, "That piece is already sold.");

    await db.collection<CartItemDoc>("cart_items").updateOne(
      { userId: session.id, productId },
      {
        $set: { fulfillment },
        $setOnInsert: { id: await nextId("cart_items"), createdAt: new Date() },
      },
      { upsert: true },
    );
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not update your bag.");
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to sync your bag.");
    const raw = new URL(request.url).searchParams.get("productId");
    const db = await getDb();
    if (raw) {
      const productId = v.id(raw, "piece");
      await db.collection("cart_items").deleteOne({ userId: session.id, productId });
    } else {
      await db.collection("cart_items").deleteMany({ userId: session.id });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not update your bag.");
  }
}
