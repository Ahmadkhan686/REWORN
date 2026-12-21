import { getDb } from "@/db";
import type { OrderDoc, ProductDoc } from "@/db/schema";
import type { InquiryItem, SellerInquiry } from "@/lib/catalog";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";

/** Legacy token-based seller inbox (guest uploads from this browser). */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawOwned = Array.isArray(body.owned) ? body.owned.slice(0, 100) : [];
    const tokenById = new Map<number, string>();
    for (const entry of rawOwned) {
      const id = Number(entry?.id);
      const token = typeof entry?.token === "string" ? entry.token : "";
      if (Number.isInteger(id) && id > 0 && token.length === 48) tokenById.set(id, token);
    }
    if (tokenById.size === 0) return Response.json({ inquiries: [] });

    const db = await getDb();
    const ownedRows = await db
      .collection<ProductDoc>("products")
      .find({ id: { $in: Array.from(tokenById.keys()) } }, { projection: { id: 1, manageToken: 1 } })
      .toArray();
    const verifiedIds = new Set(
      ownedRows
        .filter((row) => row.manageToken && row.manageToken === tokenById.get(row.id))
        .map((row) => row.id),
    );
    if (verifiedIds.size === 0) return Response.json({ inquiries: [] });

    const recent = await db.collection<OrderDoc>("orders").find({}).sort({ id: -1 }).limit(100).toArray();
    const matched: SellerInquiry[] = [];
    for (const row of recent) {
      let items: InquiryItem[] = [];
      try {
        const parsed = JSON.parse(row.itemsJson);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        continue;
      }
      const sellerItems = items.filter((item) => verifiedIds.has(item.productId));
      if (sellerItems.length === 0) continue;
      matched.push({
        id: row.id,
        buyerName: row.buyerName,
        buyerEmail: row.buyerEmail,
        buyerHandle: row.buyerHandle,
        note: row.note,
        items: sellerItems,
        totalCents: sellerItems.reduce((sum, item) => sum + (Number(item.priceCents) || 0), 0),
        createdAt: row.createdAt.toISOString(),
      });
    }
    return Response.json({ inquiries: matched });
  } catch (error) {
    return errorResponse(error, "Could not load claim requests.");
  }
}
