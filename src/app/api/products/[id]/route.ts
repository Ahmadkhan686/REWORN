import { getDb } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { CATEGORIES, CONDITIONS, ERAS, PHOTO_STYLES } from "@/lib/catalog";
import { parsePins, toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "listing");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const token = typeof body.manageToken === "string" ? body.manageToken : "";
    if (token.length !== 48) fail(400, "Invalid listing update.");

    const patch: Partial<ProductDoc> = {};
    if (typeof body.isSold === "boolean") patch.isSold = body.isSold;
    if (typeof body.isFeatured === "boolean") patch.isFeatured = body.isFeatured;
    if (typeof body.isCutout === "boolean") patch.isCutout = body.isCutout;
    if (typeof body.name === "string") patch.name = v.string(body.name, "Name", { min: 3, max: 120 });
    if (body.price !== undefined) patch.priceCents = v.price(body.price);
    if (typeof body.category === "string") patch.category = v.enum(body.category, CATEGORIES, "category");
    if (typeof body.size === "string") patch.size = v.string(body.size, "Size", { min: 1, max: 40 });
    if (typeof body.condition === "string") patch.condition = v.enum(body.condition, CONDITIONS, "condition");
    if (typeof body.photoStyle === "string") {
      if ((PHOTO_STYLES as readonly string[]).includes(body.photoStyle)) patch.photoStyle = body.photoStyle;
    }
    if (typeof body.era === "string") {
      const era = body.era.trim();
      patch.era = era && (ERAS as readonly string[]).includes(era) ? era : null;
    }
    if (typeof body.measurements === "string")
      patch.measurements = v.string(body.measurements, "Measurements", { required: false, max: 160 }) || null;
    if (typeof body.fitNote === "string")
      patch.fitNote = v.string(body.fitNote, "Fit note", { required: false, max: 120 }) || null;
    if (typeof body.stylingNote === "string")
      patch.stylingNote = v.string(body.stylingNote, "Styling tip", { required: false, max: 240 }) || null;
    if (typeof body.description === "string")
      patch.description = v.string(body.description, "Description", { min: 12, max: 1000 });

    if (Object.keys(patch).length === 0) fail(400, "No changes provided.");

    const db = await getDb();
    const updated = await db
      .collection<ProductDoc>("products")
      .findOneAndUpdate({ id, manageToken: token }, { $set: patch }, { returnDocument: "after" });
    if (!updated) fail(403, "This listing cannot be managed from this browser.");
    return Response.json({ product: toPublicProduct(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update this listing.");
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "listing");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const token = typeof body.manageToken === "string" ? body.manageToken : "";
    if (token.length !== 48) fail(400, "Invalid listing request.");

    const db = await getDb();
    const deleted = await db.collection<ProductDoc>("products").findOneAndDelete({ id, manageToken: token });
    if (!deleted) fail(403, "This listing cannot be managed from this browser.");

    const customLooks = await db
      .collection<LookDoc>("looks")
      .find({ isSample: false }, { projection: { id: 1, pinsJson: 1 } })
      .toArray();
    for (const look of customLooks) {
      const pins = parsePins(look.pinsJson);
      const filtered = pins.filter((pin) => pin.productId !== id);
      if (filtered.length !== pins.length) {
        await db
          .collection<LookDoc>("looks")
          .updateOne({ id: look.id }, { $set: { pinsJson: JSON.stringify(filtered) } });
      }
    }
    await db.collection("cart_items").deleteMany({ productId: id });
    await db.collection("saved_items").deleteMany({ productId: id });

    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not remove this listing.");
  }
}
