import { pingDb } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await pingDb();
    return Response.json({ ok: true, db: "mongodb" });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
