import { randomBytes } from "node:crypto";
import { getDb, nextId } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { slugify } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { MAX_EXTRA_PHOTOS, readProductPhotos } from "@/lib/product-images";
import { getStoreData, toPublicProduct } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getStoreData();
    return Response.json(data);
  } catch (error) {
    return errorResponse(error, "Could not load the collection.");
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Create an account and sign in before listing a piece.");

    const mb = serverConfig.maxImageMb;
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > mb * 1024 * 1024 * (MAX_EXTRA_PHOTOS + 1) + 250_000) {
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
    const isCutout = v.bool(form.get("isCutout"));
    const isFeatured = v.bool(form.get("isFeatured"));
    const description = v.string(form.get("description"), "Description", { min: 12, max: 1000 });
    const contactEmail =
      v.optionalEmail(form.get("contactEmail")) ?? session.email ?? serverConfig.contactEmail;
    const instagramHandle = v.handle(form.get("instagramHandle")) ?? session.handle;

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
      tag: "New",
      description,
      imageUrl: null,
      imageData: photos.primary.data,
      imageMime: photos.primary.mime,
      secondaryImageUrl: null,
      secondaryImageData: photos.secondary?.data ?? null,
      secondaryImageMime: photos.secondary?.mime ?? null,
      extraImages: photos.extraImages,
      userId: session.id,
      contactEmail,
      instagramHandle,
      manageToken: randomBytes(24).toString("hex"),
      likesCount: 0,
      isSample: false,
      isSold: false,
      createdAt: new Date(),
    };
    await db.collection<ProductDoc>("products").insertOne(doc);

    return Response.json(
      { product: toPublicProduct(doc), manageToken: doc.manageToken },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error, "We couldn't publish this piece. Please try again.");
  }
}
