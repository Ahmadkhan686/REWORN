"use client";

import { ArrowRight, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Demo = { email: string; password: string };

export default function AuthForm({
  storeName,
  nextPath,
  demo,
}: {
  storeName: string;
  nextPath: string | null;
  demo: { admin: Demo; customer: Demo };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    const payload =
      mode === "login"
        ? { email: String(fd.get("email") || ""), password: String(fd.get("password") || "") }
        : {
            name: String(fd.get("name") || ""),
            email: String(fd.get("email") || ""),
            handle: String(fd.get("handle") || ""),
            password: String(fd.get("password") || ""),
            confirm: String(fd.get("confirm") || ""),
          };

    if (mode === "register") {
      const p = String(fd.get("password") || "");
      if (p.length < 8) return setError("Password must be at least 8 characters.");
      if (!/[a-zA-Z]/.test(p) || !/[0-9]/.test(p))
        return setError("Password needs at least one letter and one number.");
      if (p !== String(fd.get("confirm") || "")) return setError("Passwords do not match.");
    }

    setBusy(true);
    try {
      const res = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not sign in.");
      const target =
        nextPath ?? (data.user?.role === "admin" ? "/admin" : "/account");
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  function fill(creds: Demo) {
    setMode("login");
    setEmail(creds.email);
    setPassword(creds.password);
    setError("");
  }

  const brandBase = storeName.replace(/\.$/, "");

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link href="/" className="brand-word auth-brand">
          {brandBase}
          {storeName.endsWith(".") && <span className="brand-dot">.</span>}
        </Link>
        <span className="ui-kicker">ACCOUNT ACCESS</span>
        <h1 id="auth-title">{mode === "login" ? "Welcome back." : "Create your account."}</h1>
        <p className="auth-sub">
          {mode === "login"
            ? "Sign in to track orders, sync your bag across devices, and manage the shop."
            : "List thrifted pieces, post style looks, track orders, and sync your bag across devices."}
        </p>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "is-active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "is-active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label className="field">
              <span>Full name *</span>
              <input name="name" type="text" required minLength={2} maxLength={100} placeholder="Alex Rivera" autoComplete="name" />
            </label>
          )}
          <label className="field">
            <span>Email *</span>
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder="you@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {mode === "register" && (
            <label className="field">
              <span>Instagram handle (optional)</span>
              <input name="handle" type="text" maxLength={40} placeholder="@yourhandle" />
            </label>
          )}
          <label className="field">
            <span>Password *</span>
            <input
              name="password"
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              maxLength={100}
              placeholder={mode === "register" ? "8+ chars, letters + numbers" : "Your password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {mode === "register" && (
            <label className="field">
              <span>Confirm password *</span>
              <input name="confirm" type="password" required minLength={8} maxLength={100} autoComplete="new-password" />
            </label>
          )}

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <button className="btn-primary btn-full" type="submit" disabled={busy}>
            {busy ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <>
                {mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div className="auth-demo">
          <span className="auth-demo-label">
            <Lock size={12} /> Demo credentials (from .env)
          </span>
          <div className="auth-demo-grid">
            <button type="button" className="auth-demo-card" onClick={() => fill(demo.admin)}>
              <ShieldCheck size={16} strokeWidth={1.5} />
              <span>
                <strong>Admin</strong>
                <small>{demo.admin.email}</small>
                <code>{demo.admin.password}</code>
              </span>
            </button>
            <button type="button" className="auth-demo-card" onClick={() => fill(demo.customer)}>
              <User size={16} strokeWidth={1.5} />
              <span>
                <strong>Shopper</strong>
                <small>{demo.customer.email}</small>
                <code>{demo.customer.password}</code>
              </span>
            </button>
          </div>
          <p className="auth-demo-note">Tap a card to autofill, then press Sign in.</p>
        </div>

        <Link className="auth-back" href="/">
          ← Back to the shop
        </Link>
      </section>
    </main>
  );
}
