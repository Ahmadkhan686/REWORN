import { CATEGORIES, CONDITIONS, ERAS, FULFILLMENT_OPTIONS, PHOTO_STYLES } from "@/lib/catalog";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function fail(status: number, message: string): never {
  throw new ApiError(status, message);
}

export function errorResponse(error: unknown, fallback = "Something went wrong.") {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return Response.json({ error: fallback }, { status: 500 });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const v = {
  string(
    value: unknown,
    label: string,
    opts: { min?: number; max?: number; required?: boolean } = {},
  ): string {
    const s = typeof value === "string" ? value.trim() : "";
    const { min = 0, max = 500, required = true } = opts;
    if (!s) {
      if (required) fail(400, `${label} is required.`);
      return "";
    }
    if (s.length < min) fail(400, `${label} must be at least ${min} characters.`);
    if (s.length > max) fail(400, `${label} must be under ${max} characters.`);
    return s;
  },
  email(value: unknown, label = "Email"): string {
    const s = v.string(value, label, { min: 5, max: 254 }).toLowerCase();
    if (!EMAIL_RE.test(s)) fail(400, `Enter a valid ${label.toLowerCase()}.`);
    return s;
  },
  optionalEmail(value: unknown): string | null {
    const s = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (!s) return null;
    if (!EMAIL_RE.test(s) || s.length > 254) fail(400, "Enter a valid contact email.");
    return s;
  },
  password(value: unknown, label = "Password"): string {
    const s = typeof value === "string" ? value : "";
    if (s.length < 8) fail(400, `${label} must be at least 8 characters.`);
    if (s.length > 100) fail(400, `${label} must be under 100 characters.`);
    if (!/[a-zA-Z]/.test(s) || !/[0-9]/.test(s)) {
      fail(400, `${label} needs at least one letter and one number.`);
    }
    return s;
  },
  handle(value: unknown): string | null {
    const s = typeof value === "string" ? value.trim().replace(/^@+/, "") : "";
    if (!s) return null;
    if (!/^[a-zA-Z0-9._]{1,30}$/.test(s)) {
      fail(400, "Handle can only use letters, numbers, dots and underscores (max 30).");
    }
    return `@${s}`;
  },
  price(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 1 || n > 10000) {
      fail(400, "Price must be between $1 and $10,000.");
    }
    return Math.round(n * 100);
  },
  enum<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
    const s = typeof value === "string" ? value.trim() : "";
    if (!(allowed as readonly string[]).includes(s)) fail(400, `Choose a valid ${label}.`);
    return s as T;
  },
  optionalEnum<T extends string>(value: unknown, allowed: readonly T[]): T | null {
    const s = typeof value === "string" ? value.trim() : "";
    if (!s) return null;
    if (!(allowed as readonly string[]).includes(s)) return null;
    return s as T;
  },
  id(value: unknown, label = "Item"): number {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) fail(400, `Invalid ${label.toLowerCase()}.`);
    return n;
  },
  bool(value: unknown): boolean {
    return value === true || value === "true" || value === "on" || value === "1";
  },
  fulfillment(value: unknown) {
    return v.enum(value ?? "Ship it", FULFILLMENT_OPTIONS, "claim option");
  },
  category(value: unknown) {
    return v.enum(value, CATEGORIES, "category");
  },
  condition(value: unknown) {
    return v.enum(value, CONDITIONS, "condition");
  },
  era(value: unknown) {
    return v.optionalEnum(value, ERAS);
  },
  photoStyle(value: unknown) {
    return v.optionalEnum(value, PHOTO_STYLES) ?? "Flat-lay";
  },
  imageFile(value: unknown, maxMb: number, required = false): File | null {
    if (!(value instanceof File) || value.size === 0) {
      if (required) fail(400, "Add a photo.");
      return null;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(value.type)) {
      fail(400, "Photos must be JPG, PNG, or WebP.");
    }
    if (value.size > maxMb * 1024 * 1024) {
      fail(400, `Each photo must be under ${maxMb} MB.`);
    }
    return value;
  },
  requireImage(value: unknown, maxMb: number): File {
    const file = v.imageFile(value, maxMb, true);
    if (!file) fail(400, "Add a photo.");
    return file as File;
  },
  imageFiles(values: unknown[], maxMb: number, maxCount: number): File[] {
    const valid: File[] = [];
    const seen = new Set<File>();
    for (const entry of values) {
      if (!(entry instanceof File) || entry.size === 0 || seen.has(entry)) continue;
      seen.add(entry);
      valid.push(v.imageFile(entry, maxMb) as File);
      if (valid.length > maxCount) fail(400, `You can add up to ${maxCount + 1} photos per piece.`);
    }
    return valid;
  },
};

/** Very small in-memory login throttle (per email+ip). */
const attempts = new Map<string, { count: number; resetAt: number }>();
export function checkLoginThrottle(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt > now && entry.count >= 8) {
    fail(429, "Too many attempts. Try again in a few minutes.");
  }
}
export function recordLoginFailure(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}
export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
