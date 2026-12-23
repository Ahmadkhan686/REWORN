import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminDashboard from "@/components/admin-dashboard";
import { getSessionUser } from "@/lib/auth";
import { serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin Studio — REWORN." };

export default async function AdminPage() {
  const session = await getSessionUser();
  if (!session) redirect("/login?next=/admin");
  if (session.role !== "admin") redirect("/account");

  return (
    <AdminDashboard
      user={session}
      storeName={serverConfig.storeName}
      currency={serverConfig.currency}
      maxImageMb={serverConfig.maxImageMb}
    />
  );
}
