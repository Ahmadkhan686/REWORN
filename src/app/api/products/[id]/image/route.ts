import { getDb } from "@/db";
import type { ProductDoc } from "@/db/schema";
import { v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "product");
    const isSecondary = new URL(request.url).searchParams.get("slot") === "2";

    const db = await getDb();
    const product = await db.collection<ProductDoc>("products").findOne(
      { id },
      { projection: { imageData: 1, imageMime: 1, secondaryImageData: 1, secondaryImageMime: 1 } },
    );
    const data = isSecondary ? product?.secondaryImageData : product?.imageData;
    const mime = isSecondary ? product?.secondaryImageMime : product?.imageMime;
    if (!data || !mime) return new Response("Not found", { status: 404 });

    const image = new Uint8Array(Buffer.from(data, "base64"));
    return new Response(image, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 500 });
  }
}
