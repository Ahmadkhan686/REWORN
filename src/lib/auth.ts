import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb, nextId } from "@/db";
import type { UserDoc } from "@/db/schema";
import { serverConfig } from "@/lib/config";

export type Role = "admin" | "customer";
export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  handle: string | null;
};

/* ── Password hashing (scrypt) ─────────────────────────────────────────── */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

/* ── Signed session cookie (HMAC-SHA256, stateless) ────────────────────── */
type SessionPayload = { u: number; r: Role; e: number };

function sign(payloadB64: string): string {
  return createHmac("sha256", serverConfig.authSecret).update(payloadB64).digest("base64url");
}

export function createSessionToken(userId: number, role: Role): string {
  const payload: SessionPayload = {
    u: userId,
    r: role,
    e: Date.now() + serverConfig.sessionTtlDays * 24 * 60 * 60 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${b64}.${sign(b64)}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  const expected = sign(b64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(b64, "base64url").toString()) as SessionPayload;
    if (!Number.isInteger(payload.u) || payload.e < Date.now()) return null;
    if (payload.r !== "admin" && payload.r !== "customer") return null;
    return payload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: number, role: Role) {
  const store = await cookies();
  store.set(serverConfig.sessionCookieName, createSessionToken(userId, role), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && serverConfig.siteUrl.startsWith("https"),
    path: "/",
    maxAge: serverConfig.sessionTtlDays * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(serverConfig.sessionCookieName, "", { httpOnly: true, path: "/", maxAge: 0 });
}

/** Reads + verifies the session, then loads the fresh user document. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const payload = verifySessionToken(store.get(serverConfig.sessionCookieName)?.value);
  if (!payload) return null;
  const db = await getDb();
  const row = await db.collection<UserDoc>("users").findOne({ id: payload.u });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role === "admin" ? "admin" : "customer",
    handle: row.handle,
  };
}

/* ── Demo users (seeded from .env on first boot) ───────────────────────── */
let demoSeed: Promise<void> | null = null;

export function ensureDemoUsers(): Promise<void> {
  if (!demoSeed) {
    demoSeed = (async () => {
      const db = await getDb();
      const users = db.collection<UserDoc>("users");
      for (const demo of [
        { ...serverConfig.demoAdmin, role: "admin" as const },
        { ...serverConfig.demoCustomer, role: "customer" as const },
      ]) {
        const existing = await users.findOne({ email: demo.email });
        if (!existing) {
          await users.updateOne(
            { email: demo.email },
            {
              $setOnInsert: {
                id: await nextId("users"),
                email: demo.email,
                name: demo.name,
                role: demo.role,
                handle: null,
                passwordHash: hashPassword(demo.password),
                createdAt: new Date(),
              },
            },
            { upsert: true },
          );
        }
      }
    })().catch((err) => {
      demoSeed = null;
      throw err;
    });
  }
  return demoSeed;
}
