import { getDb } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { serverConfig } from "@/lib/config";
import { appendProductPhotos } from "@/lib/product-images";
import { parsePins, toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "product");
    const mb = serverConfig.maxImageMb;
    const form = await request.formData();
    const patch: Partial<ProductDoc> = {};

    const has = (key: string) => form.has(key);
    if (has("name")) patch.name = v.string(form.get("name"), "Piece name", { min: 3, max: 120 });
    if (has("category")) patch.category = v.category(form.get("category"));
    if (has("price")) patch.priceCents = v.price(form.get("price"));
    if (has("size")) patch.size = v.string(form.get("size"), "Size", { min: 1, max: 40 });
    if (has("condition")) patch.condition = v.condition(form.get("condition"));
    if (has("era")) patch.era = v.era(form.get("era"));
    if (has("brand")) patch.brand = v.string(form.get("brand"), "Brand", { required: false, max: 80 }) || null;
    if (has("measurements"))
      patch.measurements = v.string(form.get("measurements"), "Measurements", { required: false, max: 160 }) || null;
    if (has("fitNote")) patch.fitNote = v.string(form.get("fitNote"), "Fit note", { required: false, max: 120 }) || null;
    if (has("stylingNote"))
      patch.stylingNote = v.string(form.get("stylingNote"), "Styling tip", { required: false, max: 240 }) || null;
    if (has("photoStyle")) patch.photoStyle = v.photoStyle(form.get("photoStyle"));
    if (has("description"))
      patch.description = v.string(form.get("description"), "Description", { min: 12, max: 1000 });
    if (has("contactEmail")) patch.contactEmail = v.optionalEmail(form.get("contactEmail"));
    if (has("instagramHandle")) patch.instagramHandle = v.handle(form.get("instagramHandle"));
    if (has("tag")) {
      const t = v.string(form.get("tag"), "Tag", { required: false, max: 24 });
      patch.tag = t === "New" || t === "Rare" ? t : null;
    }
    if (has("isFeatured")) patch.isFeatured = v.bool(form.get("isFeatured"));
    if (has("isCutout")) patch.isCutout = v.bool(form.get("isCutout"));
    if (has("isSold")) patch.isSold = v.bool(form.get("isSold"));

    const image = v.imageFile(form.get("image"), mb);
    if (image) {
      patch.imageData = Buffer.from(await image.arrayBuffer()).toString("base64");
      patch.imageMime = image.type;
      patch.imageUrl = null;
    }

    const db = await getDb();
    if (
      form.has("photos") ||
      form.has("secondaryImage") ||
      form.has("removeSecondary") ||
      form.has("clearExtraPhotos")
    ) {
      const existing = await db.collection<ProductDoc>("products").findOne(
        { id },
        { projection: { secondaryImageUrl: 1, secondaryImageData: 1, secondaryImageMime: 1, extraImages: 1 } },
      );
      if (existing) {
        Object.assign(patch, await appendProductPhotos(form, existing, mb));
      }
    }

    if (Object.keys(patch).length === 0) fail(400, "Nothing to update.");
    const updated = await db
      .collection<ProductDoc>("products")
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: "after" });
    if (!updated) fail(404, "Product not found.");
    if (patch.isSold === true) {
      await db.collection("cart_items").deleteMany({ productId: id });
    }
    return Response.json({ product: toPublicProduct(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update this product.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "product");
    const db = await getDb();
    const deleted = await db.collection<ProductDoc>("products").findOneAndDelete({ id });
    if (!deleted) fail(404, "Product not found.");

    const allLooks = await db
      .collection<LookDoc>("looks")
      .find({}, { projection: { id: 1, pinsJson: 1 } })
      .toArray();
    for (const look of allLooks) {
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
    return errorResponse(error, "Could not delete this product.");
  }
}
