"use client";

import { LayoutDashboard, LogOut, ShieldCheck, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type MenuUser = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "customer";
  handle: string | null;
} | null;

export default function AuthMenu({
  user,
  onSignedOut,
}: {
  user: MenuUser;
  onSignedOut: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network error; still clear locally.
    }
    setOpen(false);
    onSignedOut();
    router.push("/");
    router.refresh();
  }

  if (!user) {
    return (
      <a className="header-icon-btn auth-signin" href="/login" aria-label="Sign in">
        <User size={20} strokeWidth={1.35} />
        <span className="auth-signin-label">Sign in</span>
      </a>
    );
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || "U";

  return (
    <div className="auth-menu" ref={ref}>
      <button
        type="button"
        className={`auth-avatar${user.role === "admin" ? " is-admin" : ""}`}
        aria-label={`Account menu for ${user.name}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {initial}
      </button>
      {open && (
        <div className="auth-dropdown" role="menu">
          <div className="auth-dropdown-head">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            <span className={`role-chip${user.role === "admin" ? " is-admin" : ""}`}>
              {user.role === "admin" ? "Admin" : "Shopper"}
            </span>
          </div>
          <a href="/account" role="menuitem">
            <LayoutDashboard size={14} /> My dashboard
          </a>
          {user.role === "admin" && (
            <a href="/admin" role="menuitem">
              <ShieldCheck size={14} /> Admin studio
            </a>
          )}
          <button type="button" role="menuitem" onClick={signOut}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
