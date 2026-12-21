import { getDb, nextId } from "@/db";
import type { OrderDoc, ProductDoc } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { computeBagTotals, type FulfillmentOption, type InquiryItem } from "@/lib/catalog";
import { serverConfig } from "@/lib/config";
import { toOrderRecord } from "@/lib/orders";
import { ensureSeeded } from "@/lib/store";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Shopper: list my orders (session required). */
export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to see your orders.");
    const db = await getDb();
    const rows = await db
      .collection<OrderDoc>("orders")
      .find({ $or: [{ userId: session.id }, { buyerEmail: session.email }] })
      .sort({ id: -1 })
      .toArray();
    return Response.json({ orders: rows.map(toOrderRecord) });
  } catch (error) {
    return errorResponse(error, "Could not load your orders.");
  }
}

/** Checkout: guests allowed (email required); signed-in users get userId + cart cleared. */
export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const session = await getSessionUser();
    const body = await request.json().catch(() => fail(400, "Invalid request body."));

    const buyerName = v.string(body.buyerName ?? session?.name, "Name", { min: 2, max: 100 });
    const buyerEmail = v.email(body.buyerEmail ?? session?.email);
    const buyerHandle = v.handle(body.buyerHandle ?? session?.handle);
    const note = v.string(body.note, "Note", { required: false, max: 600 });
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length < 1 || rawItems.length > 40) fail(400, "Your bag is empty.");

    const requested = new Map<number, FulfillmentOption>();
    for (const entry of rawItems) {
      const id = v.id(entry?.productId, "piece");
      requested.set(id, v.fulfillment(entry?.fulfillment));
    }

    const db = await getDb();
    const rows = await db
      .collection<ProductDoc>("products")
      .find(
        { id: { $in: Array.from(requested.keys()) } },
        { projection: { id: 1, name: 1, size: 1, priceCents: 1, isSold: 1, contactEmail: 1 } },
      )
      .toArray();

    const sold = rows.filter((r) => r.isSold);
    if (sold.length > 0) {
      fail(409, `Already sold: ${sold.map((s) => s.name).join(", ")}. Remove them to continue.`);
    }
    if (rows.length === 0) fail(404, "Those pieces are no longer available.");

    const totals = computeBagTotals(
      rows.map((r) => r.id),
      rows,
      { rate: serverConfig.bundleDiscountRate, min: serverConfig.bundleMinItems },
    );

    const items: InquiryItem[] = rows.map((row) => ({
      productId: row.id,
      name: row.name,
      size: row.size,
      priceCents: row.priceCents,
      fulfillment: requested.get(row.id) ?? "Ship it",
    }));

    const now = new Date();
    const doc: OrderDoc = {
      id: await nextId("orders"),
      userId: session?.id ?? null,
      buyerName,
      buyerEmail,
      buyerHandle,
      note: note || null,
      itemsJson: JSON.stringify(items),
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      totalCents: totals.totalCents,
      status: "pending",
      adminNote: null,
      statusUpdatedAt: now,
      createdAt: now,
    };
    await db.collection<OrderDoc>("orders").insertOne(doc);

    if (session) {
      await db.collection("cart_items").deleteMany({ userId: session.id });
    }

    const sellerEmails = Array.from(
      new Set(rows.map((r) => r.contactEmail).filter((e): e is string => Boolean(e))),
    );
    return Response.json({ ok: true, order: toOrderRecord(doc), sellerEmails }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not place your order. Please try again.");
  }
}
