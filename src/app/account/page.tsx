import type { Metadata } from "next";
import { redirect } from "next/navigation";
import UserDashboard from "@/components/user-dashboard";
import { getSessionUser } from "@/lib/auth";
import { getPublicSettings } from "@/lib/config";
import { ensureSeeded } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Account — REWORN." };

export default async function AccountPage() {
  await ensureSeeded();
  const session = await getSessionUser();
  if (!session) redirect("/login?next=/account");
  if (session.role === "admin") redirect("/admin");

  return <UserDashboard user={session} settings={getPublicSettings()} />;
}
