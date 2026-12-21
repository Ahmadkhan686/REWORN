import { getDb } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "product");
    const body = await request.json().catch(() => ({}));
    const delta = body.delta === -1 ? -1 : 1;

    const db = await getDb();
    const products = db.collection<ProductDoc>("products");
    const product = await products.findOne({ id }, { projection: { id: 1, likesCount: 1 } });
    if (!product) fail(404, "Piece not found.");
    const likesCount = Math.max(0, (product.likesCount ?? 0) + delta);
    await products.updateOne({ id }, { $set: { likesCount } });

    return Response.json({ id, likesCount });
  } catch (error) {
    return errorResponse(error, "Could not update save count.");
  }
}
