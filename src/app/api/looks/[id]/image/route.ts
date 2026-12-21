import { getDb } from "@/db";
import type { LookDoc } from "@/db/schema";
import { v } from "@/lib/validation";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const id = v.id((await params).id, "look");
    const db = await getDb();
    const look = await db
      .collection<LookDoc>("looks")
      .findOne({ id }, { projection: { imageData: 1, imageMime: 1 } });
    if (!look?.imageData || !look.imageMime) return new Response("Not found", { status: 404 });

    const bytes = new Uint8Array(Buffer.from(look.imageData, "base64"));
    return new Response(bytes, {
      headers: {
        "Content-Type": look.imageMime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 500 });
  }
}
