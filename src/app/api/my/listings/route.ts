import { getDb } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { PUBLIC_PRODUCT_PROJECTION, toPublicLook, toPublicProduct } from "@/lib/store";
import { errorResponse, fail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to view your listings.");
    const db = await getDb();
    const [products, looks] = await Promise.all([
      db
        .collection<ProductDoc>("products")
        .find({ userId: session.id }, { projection: PUBLIC_PRODUCT_PROJECTION })
        .sort({ id: -1 })
        .limit(100)
        .toArray(),
      db
        .collection<LookDoc>("looks")
        .find({ userId: session.id }, { projection: { imageData: 0, manageToken: 0 } })
        .sort({ id: -1 })
        .limit(100)
        .toArray(),
    ]);
    return Response.json({
      products: products.map((r) => toPublicProduct(r as ProductDoc)),
      looks: looks.map((r) => toPublicLook(r as LookDoc)),
    });
  } catch (error) {
    return errorResponse(error, "Could not load your listings.");
  }
}
