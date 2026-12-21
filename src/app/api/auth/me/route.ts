import { ensureDemoUsers, getSessionUser } from "@/lib/auth";
import { errorResponse } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDemoUsers();
    const user = await getSessionUser();
    return Response.json({ user });
  } catch (error) {
    return errorResponse(error, "Could not load session.");
  }
}
