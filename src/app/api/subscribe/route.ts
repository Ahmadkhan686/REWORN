import { getDb, nextId } from "@/db";
import type { SubscriberDoc } from "@/db/schema";
import { DROP_INTERESTS } from "@/lib/catalog";
import { getSubscriberCount } from "@/lib/store";
import { errorResponse, v } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = v.email(body.email);
    const interestRaw = String(body.interest || "All drops").trim();
    const interest = (DROP_INTERESTS as readonly string[]).includes(interestRaw)
      ? interestRaw
      : "All drops";

    const db = await getDb();
    await db.collection<SubscriberDoc>("subscribers").updateOne(
      { email },
      {
        $set: { interest },
        $setOnInsert: { id: await nextId("subscribers"), email, createdAt: new Date() },
      },
      { upsert: true },
    );

    const subscriberCount = await getSubscriberCount();
    return Response.json({ ok: true, subscriberCount });
  } catch (error) {
    return errorResponse(error, "Couldn't add you just yet. Try again.");
  }
}
