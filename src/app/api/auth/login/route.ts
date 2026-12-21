import { getDb } from "@/db";
import type { UserDoc } from "@/db/schema";
import { ensureDemoUsers, setSessionCookie, verifyPassword } from "@/lib/auth";
import {
  checkLoginThrottle,
  clearLoginFailures,
  errorResponse,
  fail,
  recordLoginFailure,
  v,
} from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await ensureDemoUsers();
    const body = await request.json().catch(() => fail(400, "Invalid request body."));
    const email = v.email(body.email);
    const password = v.string(body.password, "Password", { min: 1, max: 100 });

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const key = `${email}|${ip}`;
    checkLoginThrottle(key);

    const db = await getDb();
    const row = await db.collection<UserDoc>("users").findOne({ email });
    if (!row || !verifyPassword(password, row.passwordHash)) {
      recordLoginFailure(key);
      fail(401, "Email or password is incorrect.");
    }
    clearLoginFailures(key);
    const role = row.role === "admin" ? "admin" : "customer";
    await setSessionCookie(row.id, role);
    return Response.json({
      user: { id: row.id, name: row.name, email: row.email, role, handle: row.handle },
    });
  } catch (error) {
    return errorResponse(error, "Could not sign in.");
  }
}
