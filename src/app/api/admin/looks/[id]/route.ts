import { getDb } from "@/db";
import type { LookDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { LOOK_TYPES, type LookPin, type LookType } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { toPublicLook } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "look");
    const isForm = (request.headers.get("content-type") || "").includes("multipart/form-data");
    const source: Record<string, unknown> = isForm
      ? Object.fromEntries(await request.formData())
      : ((await request.json().catch(() => fail(400, "Invalid request body."))) as Record<string, unknown>);
    const patch: Partial<LookDoc> = {};

    if (source.name !== undefined)
      patch.name = v.string(source.name, "Look name", { min: 2, max: 60 });
    if (source.description !== undefined)
      patch.description = v.string(source.description, "Description", { min: 2, max: 220 });
    if (source.styledWith !== undefined)
      patch.styledWith = v.string(source.styledWith, "Styled with", { required: false, max: 200 }) || null;
    if (source.modelNote !== undefined)
      patch.modelNote = v.string(source.modelNote, "Model note", { required: false, max: 120 }) || null;
    if (source.stylingNote !== undefined)
      patch.stylingNote = v.string(source.stylingNote, "Styling tip", { required: false, max: 240 }) || null;
    if (source.lookType !== undefined) {
      const raw = String(source.lookType);
      patch.lookType = (LOOK_TYPES as readonly string[]).includes(raw) ? (raw as LookType) : "model";
    }
    if (source.isCutout !== undefined) patch.isCutout = v.bool(source.isCutout);
    if (source.sortOrder !== undefined) {
      const n = Number(source.sortOrder);
      if (!Number.isInteger(n) || n < 0 || n > 999) fail(400, "Sort order must be 0–999.");
      patch.sortOrder = n;
    }
    if (source.pins !== undefined) {
      let parsed: unknown;
      try {
        parsed = typeof source.pins === "string" ? JSON.parse(source.pins) : source.pins;
      } catch {
        fail(400, "Invalid pin selection.");
      }
      if (!Array.isArray(parsed) || parsed.length > 4) fail(400, "Tag up to 4 pieces.");
      const cleanPins: LookPin[] = [];
      const seen = new Set<number>();
      for (const entry of parsed) {
        const productId = v.id(entry?.productId, "pin piece");
        const x = Number(entry?.x ?? 50);
        const y = Number(entry?.y ?? 50);
        if (!Number.isFinite(x) || !Number.isFinite(y)) fail(400, "Invalid pin position.");
        if (seen.has(productId)) continue;
        seen.add(productId);
        cleanPins.push({
          productId,
          x: Math.min(92, Math.max(8, Number(x.toFixed(1)))),
          y: Math.min(94, Math.max(8, Number(y.toFixed(1)))),
        });
      }
      patch.pinsJson = JSON.stringify(cleanPins);
    }

    if (isForm) {
      const image = v.imageFile((source as { image?: unknown }).image, serverConfig.maxImageMb);
      if (image) {
        patch.imageData = Buffer.from(await image.arrayBuffer()).toString("base64");
        patch.imageMime = image.type;
        patch.imageUrl = null;
        patch.imageLgUrl = null;
      }
    }

    if (Object.keys(patch).length === 0) fail(400, "Nothing to update.");

    const db = await getDb();
    const updated = await db
      .collection<LookDoc>("looks")
      .findOneAndUpdate({ id }, { $set: patch }, { returnDocument: "after" });
    if (!updated) fail(404, "Look not found.");
    return Response.json({ look: toPublicLook(updated) });
  } catch (error) {
    return errorResponse(error, "Could not update this look.");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = v.id((await params).id, "look");
    const db = await getDb();
    const deleted = await db.collection<LookDoc>("looks").findOneAndDelete({ id });
    if (!deleted) fail(404, "Look not found.");
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete this look.");
  }
}
