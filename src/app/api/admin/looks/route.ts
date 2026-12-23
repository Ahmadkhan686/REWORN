import { randomBytes } from "node:crypto";
import { getDb, nextId } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-guard";
import { LOOK_TYPES, slugify, type LookPin, type LookType } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { ensureSeeded, toPublicLook } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await ensureSeeded();
    const db = await getDb();
    const rows = await db
      .collection<LookDoc>("looks")
      .find({}, { projection: { imageData: 0, manageToken: 0 } })
      .sort({ sortOrder: 1, id: 1 })
      .toArray();
    return Response.json({ looks: rows.map((r) => toPublicLook(r as LookDoc)) });
  } catch (error) {
    return errorResponse(error, "Could not load looks.");
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const mb = serverConfig.maxImageMb;
    const len = Number(request.headers.get("content-length") || 0);
    if (len > mb * 1024 * 1024 + 150_000) {
      fail(413, `Your look photo must be under ${mb} MB.`);
    }

    const form = await request.formData();
    const name = v.string(form.get("name"), "Look name", { min: 2, max: 60 });
    const description = v.string(form.get("description"), "Look note", { required: false, max: 220 });
    const lookTypeRaw = String(form.get("lookType") || "model").trim();
    const lookType: LookType = (LOOK_TYPES as readonly string[]).includes(lookTypeRaw)
      ? (lookTypeRaw as LookType)
      : "model";
    const styledWith = v.string(form.get("styledWith"), "Styled with", { required: false, max: 200 });
    const modelNote = v.string(form.get("modelNote"), "Model note", { required: false, max: 120 });
    const stylingNote = v.string(form.get("stylingNote"), "Styling tip", { required: false, max: 240 });
    const isCutout = v.bool(form.get("isCutout"));
    const sortOrderRaw = form.get("sortOrder");
    const image = v.requireImage(form.get("image"), mb);

    let parsedPins: unknown;
    try {
      parsedPins = JSON.parse(String(form.get("pins") || "[]"));
    } catch {
      fail(400, "Invalid pin selection.");
    }
    if (!Array.isArray(parsedPins) || parsedPins.length > 4) {
      fail(400, "Tag up to 4 pieces from your rack.");
    }

    const cleanPins: LookPin[] = [];
    const seen = new Set<number>();
    for (const entry of parsedPins) {
      const productId = v.id(entry?.productId, "pin piece");
      const x = Number(entry?.x ?? 50);
      const y = Number(entry?.y ?? 50);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        fail(400, "Each tagged piece needs a valid pin position.");
      }
      if (seen.has(productId)) continue;
      seen.add(productId);
      cleanPins.push({
        productId,
        x: Math.min(92, Math.max(8, Number(x.toFixed(1)))),
        y: Math.min(94, Math.max(8, Number(y.toFixed(1)))),
      });
    }

    const db = await getDb();
    if (cleanPins.length > 0) {
      const found = await db
        .collection<ProductDoc>("products")
        .countDocuments({ id: { $in: cleanPins.map((p) => p.productId) } });
      if (found !== cleanPins.length) fail(400, "One or more tagged pieces no longer exist.");
    }

    const maxRow = await db
      .collection<LookDoc>("looks")
      .find({}, { projection: { sortOrder: 1 } })
      .sort({ sortOrder: -1 })
      .limit(1)
      .toArray();
    const sortOrder = sortOrderRaw ? Math.max(0, Math.min(999, Number(sortOrderRaw) || 0)) : (maxRow[0]?.sortOrder ?? 0) + 1;

    const doc: LookDoc = {
      id: await nextId("looks"),
      slug: `${slugify(name, "look")}-${randomBytes(4).toString("hex")}`,
      name,
      description:
        description ||
        (cleanPins.length
          ? `${cleanPins.length} thrifted ${cleanPins.length === 1 ? "piece" : "pieces"} styled together.`
          : "A styled thrift look from the REWORN. archive."),
      lookType,
      styledWith: styledWith || null,
      modelNote: modelNote || null,
      stylingNote: stylingNote || null,
      sortOrder,
      imageUrl: null,
      imageLgUrl: null,
      imageData: Buffer.from(await image.arrayBuffer()).toString("base64"),
      imageMime: image.type,
      isCutout,
      pinsJson: JSON.stringify(cleanPins),
      manageToken: randomBytes(24).toString("hex"),
      userId: admin.id,
      isSample: false,
      createdAt: new Date(),
    };
    await db.collection<LookDoc>("looks").insertOne(doc);

    return Response.json({ look: toPublicLook(doc) }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not add this look.");
  }
}
