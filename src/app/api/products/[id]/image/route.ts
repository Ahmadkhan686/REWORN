import { getDb } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "product");
    const slotRaw = new URL(request.url).searchParams.get("slot") ?? "1";
    const slot = Number(slotRaw);
    if (!Number.isInteger(slot) || slot < 1 || slot > 6) fail(404, "Photo not found.");

    const db = await getDb();
    const product = await db.collection<ProductDoc>("products").findOne(
      { id },
      {
        projection: {
          imageData: 1,
          imageMime: 1,
          secondaryImageData: 1,
          secondaryImageMime: 1,
          extraImages: 1,
        },
      },
    );
    const image =
      slot === 1
        ? { data: product?.imageData, mime: product?.imageMime }
        : slot === 2
          ? { data: product?.secondaryImageData, mime: product?.secondaryImageMime }
          : product?.extraImages?.[slot - 3];
    if (!image?.data || !image?.mime) return new Response("Not found", { status: 404 });

    const bytes = new Uint8Array(Buffer.from(image.data, "base64"));
    return new Response(bytes, {
      headers: {
        "Content-Type": image.mime,
        "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 500 });
  }
}
