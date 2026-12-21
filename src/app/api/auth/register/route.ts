import { getDb, nextId } from "@/db";
import type { UserDoc } from "@/db/schema";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const name = v.string(body.name, "Name", { min: 2, max: 100 });
    const email = v.email(body.email);
    const password = v.password(body.password);
    if (typeof body.confirm === "string" && body.confirm !== password) {
      fail(400, "Passwords do not match.");
    }
    const handle = v.handle(body.handle);

    const db = await getDb();
    const users = db.collection<UserDoc>("users");
    const existing = await users.findOne({ email });
    if (existing) fail(409, "An account with this email already exists. Sign in instead.");

    const id = await nextId("users");
    await users.insertOne({
      id,
      name,
      email,
      handle,
      role: "customer",
      passwordHash: hashPassword(password),
      createdAt: new Date(),
    });

    await setSessionCookie(id, "customer");
    return Response.json(
      { user: { id, name, email, role: "customer", handle } },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error, "Could not create your account.");
  }
}
