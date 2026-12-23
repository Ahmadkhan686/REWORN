import { randomBytes } from "node:crypto";
import { getDb, nextId } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { slugify } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { MAX_EXTRA_PHOTOS, readProductPhotos } from "@/lib/product-images";
import { ensureSeeded, toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await ensureSeeded();
    const db = await getDb();
    const rows = await db
      .collection<ProductDoc>("products")
      .find({}, { projection: { imageData: 0, secondaryImageData: 0, extraImages: 0 } })
      .sort({ id: -1 })
      .limit(300)
      .toArray();
    return Response.json({ products: rows.map((r) => toPublicProduct(r as ProductDoc)) });
  } catch (error) {
    return errorResponse(error, "Could not load products.");
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const mb = serverConfig.maxImageMb;
    const len = Number(request.headers.get("content-length") || 0);
    if (len > mb * 1024 * 1024 * (MAX_EXTRA_PHOTOS + 1) + 250_000) {
      fail(413, `Each photo must be under ${mb} MB (up to ${MAX_EXTRA_PHOTOS + 1} photos).`);
    }

    const form = await request.formData();
    const name = v.string(form.get("name"), "Piece name", { min: 3, max: 120 });
    const category = v.category(form.get("category"));
    const priceCents = v.price(form.get("price"));
    const size = v.string(form.get("size"), "Size", { min: 1, max: 40 });
    const condition = v.condition(form.get("condition"));
    const era = v.era(form.get("era"));
    const brand = v.string(form.get("brand"), "Brand", { required: false, max: 80 }) || null;
    const measurements =
      v.string(form.get("measurements"), "Measurements", { required: false, max: 160 }) || null;
    const fitNote = v.string(form.get("fitNote"), "Fit note", { required: false, max: 120 }) || null;
    const stylingNote =
      v.string(form.get("stylingNote"), "Styling tip", { required: false, max: 240 }) || null;
    const photoStyle = v.photoStyle(form.get("photoStyle"));
    const description = v.string(form.get("description"), "Description", { min: 12, max: 1000 });
    const contactEmail =
      v.optionalEmail(form.get("contactEmail")) ?? serverConfig.contactEmail ?? admin.email;
    const instagramHandle = v.handle(form.get("instagramHandle")) ?? serverConfig.instagram;
    const tagRaw = v.string(form.get("tag"), "Tag", { required: false, max: 24 });
    const tag = tagRaw === "New" || tagRaw === "Rare" ? tagRaw : null;
    const isFeatured = v.bool(form.get("isFeatured"));
    const isCutout = v.bool(form.get("isCutout"));

    const photos = await readProductPhotos(form, mb);

    const db = await getDb();
    const doc: ProductDoc = {
      id: await nextId("products"),
      slug: `${slugify(name)}-${randomBytes(4).toString("hex")}`,
      name,
      category,
      priceCents,
      size,
      condition,
      era,
      brand,
      measurements,
      fitNote,
      stylingNote,
      photoStyle,
      isCutout,
      isFeatured,
      tag,
      description,
      imageUrl: null,
      imageData: photos.primary.data,
      imageMime: photos.primary.mime,
      secondaryImageUrl: null,
      secondaryImageData: photos.secondary?.data ?? null,
      secondaryImageMime: photos.secondary?.mime ?? null,
      extraImages: photos.extraImages,
      userId: admin.id,
      contactEmail,
      instagramHandle,
      manageToken: randomBytes(24).toString("hex"),
      likesCount: 0,
      isSample: false,
      isSold: false,
      createdAt: new Date(),
    };
    await db.collection<ProductDoc>("products").insertOne(doc);

    return Response.json({ product: toPublicProduct(doc) }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not add this product.");
  }
}
