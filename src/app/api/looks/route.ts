import { randomBytes } from "node:crypto";
import { getDb, nextId } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { LOOK_TYPES, slugify, type LookPin, type LookType } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { getPublicLooks, toPublicLook } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ looks: await getPublicLooks() });
  } catch (error) {
    return errorResponse(error, "Could not load runway looks.");
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Create an account and sign in before posting a style look.");

    const mb = serverConfig.maxImageMb;
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > mb * 1024 * 1024 + 150_000) {
      fail(413, `Your outfit photo must be under ${mb} MB.`);
    }

    const form = await request.formData();
    const name = v.string(form.get("name"), "Look name", { min: 2, max: 60 });
    const description = v.string(form.get("description"), "Look note", { required: false, max: 220 });
    const lookTypeRaw = String(form.get("lookType") || "tryon").trim();
    const lookType: LookType = (LOOK_TYPES as readonly string[]).includes(lookTypeRaw)
      ? (lookTypeRaw as LookType)
      : "tryon";
    const styledWith = v.string(form.get("styledWith"), "Styled with", { required: false, max: 200 });
    const modelNote = v.string(form.get("modelNote"), "Model note", { required: false, max: 120 });
    const stylingNote = v.string(form.get("stylingNote"), "Styling tip", { required: false, max: 240 });
    const isCutout = v.bool(form.get("isCutout"));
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

    const seen = new Set<number>();
    const cleanPins: LookPin[] = [];
    for (const entry of parsedPins) {
      const productId = v.id(entry?.productId, "pin piece");
      const x = Number(entry?.x);
      const y = Number(entry?.y);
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

    const doc: LookDoc = {
      id: await nextId("looks"),
      slug: `${slugify(name, "look")}-${randomBytes(4).toString("hex")}`,
      name,
      description:
        description ||
        (cleanPins.length === 1
          ? "A solo 1-of-1 thrifted piece styled for fit."
          : cleanPins.length > 1
            ? "A mix-and-match thrift edit from the rack."
            : "A styled thrift look from the REWORN. archive."),
      lookType,
      styledWith: styledWith || null,
      modelNote: modelNote || null,
      stylingNote: stylingNote || null,
      sortOrder: (maxRow[0]?.sortOrder ?? 0) + 1,
      imageUrl: null,
      imageLgUrl: null,
      imageData: Buffer.from(await image.arrayBuffer()).toString("base64"),
      imageMime: image.type,
      isCutout,
      pinsJson: JSON.stringify(cleanPins),
      manageToken: randomBytes(24).toString("hex"),
      userId: session.id,
      isSample: false,
      createdAt: new Date(),
    };
    await db.collection<LookDoc>("looks").insertOne(doc);

    return Response.json({ look: toPublicLook(doc), manageToken: doc.manageToken }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not publish this look.");
  }
}
