import { getSessionUser, type SessionUser } from "@/lib/auth";
import { fail } from "@/lib/validation";

export async function requireAdmin(): Promise<SessionUser> {
  const session = await getSessionUser();
  if (!session) fail(401, "Sign in as an admin to continue.");
  if (session.role !== "admin") fail(403, "Admin access only.");
  return session;
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSessionUser();
  if (!session) fail(401, "Sign in to continue.");
  return session;
}
