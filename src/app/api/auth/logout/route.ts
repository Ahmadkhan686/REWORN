import { clearSessionCookie } from "@/lib/auth";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST() {
  try {
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not sign out.");
  }
}
