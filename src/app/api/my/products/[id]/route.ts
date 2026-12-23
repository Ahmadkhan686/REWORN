import { getDb } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to manage your listings.");
    const id = v.id((await params).id, "product");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    if (typeof body.isSold !== "boolean") fail(400, "Nothing to update.");

    const db = await getDb();
    const updated = await db
      .collection<ProductDoc>("products")
      .findOneAndUpdate(
        { id, userId: session.id },
        { $set: { isSold: body.isSold } },
        { returnDocument: "after" },
      );
    if (!updated) fail(404, "Listing not found.");
    if (body.isSold) await db.collection("cart_items").deleteMany({ productId: id });
    return Response.json({ product: toPublicProduct(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update your listing.");
  }
}
