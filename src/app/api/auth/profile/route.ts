import { getDb } from "@/db";
import type { UserDoc } from "@/db/schema";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";
import { errorResponse, fail, v } from "@/lib/validation";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) fail(401, "Sign in to update your profile.");
    const body = await request.json().catch(() => fail(400, "Invalid request body."));

    const patch: Partial<UserDoc> = {};
    if (body.name !== undefined) patch.name = v.string(body.name, "Name", { min: 2, max: 100 });
    if (body.handle !== undefined) patch.handle = v.handle(body.handle);

    const db = await getDb();
    const users = db.collection<UserDoc>("users");

    if (body.newPassword !== undefined && body.newPassword !== "") {
      const current = v.string(body.currentPassword, "Current password", { min: 1, max: 100 });
      const next = v.password(body.newPassword, "New password");
      if (typeof body.confirm === "string" && body.confirm !== next) {
        fail(400, "New passwords do not match.");
      }
      const row = await users.findOne({ id: session.id });
      if (!row || !verifyPassword(current, row.passwordHash)) {
        fail(400, "Current password is incorrect.");
      }
      patch.passwordHash = hashPassword(next);
    }

    if (Object.keys(patch).length === 0) fail(400, "Nothing to update.");
    const updated = await users.findOneAndUpdate(
      { id: session.id },
      { $set: patch },
      { returnDocument: "after" },
    );
    if (!updated) fail(404, "Account not found.");
    return Response.json({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        handle: updated.handle,
      },
    });
  } catch (error) {
    return errorResponse(error, "Could not update your profile.");
  }
}
