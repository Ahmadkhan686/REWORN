import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/auth-form";
import { getSessionUser } from "@/lib/auth";
import { serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in — REWORN." };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getSessionUser(), searchParams]);
  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : null;
  if (session) redirect(nextPath ?? (session.role === "admin" ? "/admin" : "/account"));

  return (
    <AuthForm
      storeName={serverConfig.storeName}
      nextPath={nextPath}
      demo={{
        admin: { email: serverConfig.demoAdmin.email, password: serverConfig.demoAdmin.password },
        customer: {
          email: serverConfig.demoCustomer.email,
          password: serverConfig.demoCustomer.password,
        },
      }}
    />
  );
}
