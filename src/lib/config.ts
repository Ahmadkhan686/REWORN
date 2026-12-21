/**
 * Central env-driven configuration. Every tunable lives in `.env`;
 * this module is the single place that reads process.env for app settings.
 */

function num(key: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[key]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, raw));
}

function str(key: string, fallback: string): string {
  const raw = process.env[key];
  return raw && raw.trim() ? raw.trim() : fallback;
}

export const serverConfig = {
  get mongodbUri() {
    return str("MONGODB_URI", "mongodb://127.0.0.1:27017");
  },
  get mongodbDb() {
    return str("MONGODB_DB", "reworn");
  },
  get authSecret() {
    return str("AUTH_SECRET", "reworn-insecure-dev-secret");
  },
  get sessionCookieName() {
    return str("SESSION_COOKIE_NAME", "reworn_session");
  },
  get sessionTtlDays() {
    return num("SESSION_TTL_DAYS", 7, 1, 30);
  },
  get siteUrl() {
    return str(
      "SITE_URL",
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000",
    );
  },
  get storeName() {
    return str("STORE_NAME", "REWORN.");
  },
  get storeTagline() {
    return str("STORE_TAGLINE", "One-of-a-kind secondhand, sold solo or styled together.");
  },
  get contactEmail() {
    const v = str("SHOP_CONTACT_EMAIL", "");
    return v || null;
  },
  get instagram() {
    const v = str("SHOP_INSTAGRAM", "");
    return v ? (v.startsWith("@") ? v : `@${v}`) : null;
  },
  get bundleDiscountRate() {
    return num("BUNDLE_DISCOUNT_RATE", 0.1, 0, 0.5);
  },
  get bundleMinItems() {
    return Math.round(num("BUNDLE_MIN_ITEMS", 2, 2, 5));
  },
  get autoplayMs() {
    return Math.round(num("AUTOPLAY_MS", 5000, 2000, 20000));
  },
  get maxImageMb() {
    return num("MAX_IMAGE_MB", 5, 1, 10);
  },
  get currency() {
    return str("CURRENCY", "USD");
  },
  get demoAdmin() {
    return {
      email: str("ADMIN_EMAIL", "admin@reworn.shop").toLowerCase(),
      password: str("ADMIN_PASSWORD", "Admin@1234"),
      name: str("ADMIN_NAME", "Store Admin"),
    };
  },
  get demoCustomer() {
    return {
      email: str("CUSTOMER_EMAIL", "user@reworn.shop").toLowerCase(),
      password: str("CUSTOMER_PASSWORD", "User@1234"),
      name: str("CUSTOMER_NAME", "Demo Shopper"),
    };
  },
};

export type StoreSettings = {
  storeName: string;
  tagline: string;
  currency: string;
  bundleDiscountRate: number;
  bundleMinItems: number;
  autoplayMs: number;
  maxImageMb: number;
  contactEmail: string | null;
  instagramHandle: string | null;
};

export function getPublicSettings(): StoreSettings {
  return {
    storeName: serverConfig.storeName,
    tagline: serverConfig.storeTagline,
    currency: serverConfig.currency,
    bundleDiscountRate: serverConfig.bundleDiscountRate,
    bundleMinItems: serverConfig.bundleMinItems,
    autoplayMs: serverConfig.autoplayMs,
    maxImageMb: serverConfig.maxImageMb,
    contactEmail: serverConfig.contactEmail,
    instagramHandle: serverConfig.instagram,
  };
}
