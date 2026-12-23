export const CATEGORIES = [
  "T-Shirts",
  "Jackets",
  "Hoodies",
  "Shoes",
  "Denim",
  "Pants",
  "Knitwear",
  "Accessories",
  "Other",
] as const;

export const CONDITIONS = ["Like new", "Excellent", "Good", "Well loved"] as const;

export const CONDITION_GUIDE: Record<(typeof CONDITIONS)[number], string> = {
  "Like new": "Unworn or barely worn, zero visible flaws.",
  Excellent: "Light natural wear, crisp shape, no stains or tears.",
  Good: "Broken-in vintage character with minor, noted wear.",
  "Well loved": "Authentic fading or patina that tells its story.",
};

export const ERAS = [
  "1980s",
  "1990s",
  "Y2K",
  "2000s",
  "Modern vintage",
] as const;

export const PHOTO_STYLES = [
  "Flat-lay",
  "On hanger",
  "Try-on",
  "Mannequin",
] as const;

export type PhotoStyle = (typeof PHOTO_STYLES)[number];

export const LOOK_TYPES = ["model", "tryon", "flatlay"] as const;
export type LookType = (typeof LOOK_TYPES)[number];

export const FULFILLMENT_OPTIONS = [
  "Ship it",
  "Local pickup",
  "24h hold",
] as const;

export type FulfillmentOption = (typeof FULFILLMENT_OPTIONS)[number];

export const DROP_INTERESTS = [
  "All drops",
  "Jackets",
  "T-Shirts",
  "Hoodies",
  "Shoes",
  "Denim & Pants",
] as const;

export type FitSlotKey = "top" | "outer" | "bottom" | "shoes" | "accessory";

export const FIT_SLOTS: {
  key: FitSlotKey;
  label: string;
  shortLabel: string;
  placeholder: string;
  categories: readonly string[];
}[] = [
  {
    key: "outer",
    label: "Jacket / Layer",
    shortLabel: "Outer",
    placeholder: "Optional jacket",
    categories: ["Jackets"],
  },
  {
    key: "top",
    label: "Tee / Hoodie / Knit",
    shortLabel: "Top",
    placeholder: "Your own tee or pick one",
    categories: ["T-Shirts", "Hoodies", "Knitwear"],
  },
  {
    key: "bottom",
    label: "Jeans / Pants",
    shortLabel: "Bottom",
    placeholder: "Your own jeans or pick one",
    categories: ["Denim", "Pants"],
  },
  {
    key: "shoes",
    label: "Shoes",
    shortLabel: "Shoes",
    placeholder: "Your own shoes or pick one",
    categories: ["Shoes"],
  },
  {
    key: "accessory",
    label: "Bag / Cap",
    shortLabel: "Extra",
    placeholder: "Optional bag or cap",
    categories: ["Accessories", "Other"],
  },
];

export function slotForCategory(category: string): FitSlotKey {
  for (const slot of FIT_SLOTS) {
    if (slot.categories.includes(category)) return slot.key;
  }
  return "accessory";
}

export function measurementPlaceholder(category: string): string {
  switch (category) {
    case "Denim":
    case "Pants":
      return 'e.g. Waist 32" · Inseam 30" · Rise 11.5"';
    case "Shoes":
      return "e.g. Insole 28 cm · Fits true to size";
    case "Accessories":
      return 'e.g. 12" W × 9" H · Adjustable strap';
    default:
      return 'e.g. Pit-to-pit 23" · Length 27" · Sleeve 25"';
  }
}

export type PublicProduct = {
  id: number;
  slug: string;
  name: string;
  category: string;
  priceCents: number;
  size: string;
  condition: string;
  era: string | null;
  brand: string | null;
  measurements: string | null;
  fitNote: string | null;
  stylingNote: string | null;
  photoStyle: string;
  isCutout: boolean;
  isFeatured: boolean;
  tag: string | null;
  description: string;
  imageUrl: string;
  secondaryImageUrl: string | null;
  /** Every photo for this piece in display order (primary first). */
  imageUrls: string[];
  contactEmail: string | null;
  instagramHandle: string | null;
  likesCount: number;
  isSample: boolean;
  isSold: boolean;
  createdAt: string;
};

export type LookPin = {
  productId: number;
  x: number;
  y: number;
};

export type PublicLook = {
  id: number;
  slug: string;
  name: string;
  description: string;
  lookType: LookType;
  styledWith: string | null;
  modelNote: string | null;
  stylingNote: string | null;
  sortOrder: number;
  imageUrl: string;
  imageLgUrl: string;
  isCutout: boolean;
  pins: LookPin[];
  isSample: boolean;
  createdAt: string;
};

export type BagEntry = {
  productId: number;
  fulfillment: FulfillmentOption;
};

export type InquiryItem = {
  productId: number;
  name: string;
  size: string;
  priceCents: number;
  fulfillment: string;
};

export type SellerInquiry = {
  id: number;
  buyerName: string;
  buyerEmail: string;
  buyerHandle: string | null;
  note: string | null;
  items: InquiryItem[];
  totalCents: number;
  createdAt: string;
};

export const BUNDLE_MIN_ITEMS = 2;
export const BUNDLE_DISCOUNT_RATE = 0.1;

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

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "REWORN.",
  tagline: "One-of-a-kind secondhand, sold solo or styled together.",
  currency: "USD",
  bundleDiscountRate: BUNDLE_DISCOUNT_RATE,
  bundleMinItems: BUNDLE_MIN_ITEMS,
  autoplayMs: 5000,
  maxImageMb: 5,
  contactEmail: null,
  instagramHandle: null,
};

export const FEATURED_SAMPLE_ORDER = [
  "90s-leather-bomber",
  "rust-ridge-graphic-tee",
  "forest-heavyweight-hoodie",
  "washed-straight-denim",
  "suede-retro-runners",
  "olive-striped-cardigan",
] as const;

export function formatPrice(cents: number, exact = true) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: exact ? 2 : cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: exact ? 2 : cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/**
 * Real-world thrift mix-and-match bundle discount:
 * Since thrifted pieces are 1-of-1 and rarely come in matched pairs,
 * combining ANY 2+ unique pieces in the bag automatically saves 10%.
 */
export function computeBagTotals(
  productIds: number[],
  products: Pick<PublicProduct, "id" | "priceCents">[],
  opts?: { rate?: number; min?: number },
) {
  const rate = opts?.rate ?? BUNDLE_DISCOUNT_RATE;
  const minItems = opts?.min ?? BUNDLE_MIN_ITEMS;
  const byId = new Map(products.map((p) => [p.id, p]));
  const inBag = new Set<number>();
  let subtotalCents = 0;

  for (const id of productIds) {
    const item = byId.get(id);
    if (item && !inBag.has(id)) {
      inBag.add(id);
      subtotalCents += item.priceCents;
    }
  }

  const count = inBag.size;
  const bundleApplied = count >= minItems;
  const discountCents = bundleApplied ? Math.round(subtotalCents * rate) : 0;

  return {
    count,
    subtotalCents,
    discountCents,
    totalCents: Math.max(0, subtotalCents - discountCents),
    bundleApplied,
    itemsUntilBundle: Math.max(0, minItems - count),
  };
}

const PAIR_PRIORITY: Record<FitSlotKey, FitSlotKey[]> = {
  outer: ["top", "bottom", "shoes", "accessory"],
  top: ["bottom", "outer", "shoes", "accessory"],
  bottom: ["top", "outer", "shoes", "accessory"],
  shoes: ["bottom", "top", "outer", "accessory"],
  accessory: ["outer", "top", "bottom", "shoes"],
};

/**
 * Suggests complementary available 1-of-1 pieces from the rack to pair with
 * a single piece (or partial 1–2 piece look). Always deterministic per seedId.
 */
export function getSuggestedPairings(
  anchors: PublicProduct[],
  allProducts: PublicProduct[],
  limit = 2,
): PublicProduct[] {
  if (anchors.length === 0 || limit <= 0) return [];
  const excludeIds = new Set(anchors.map((a) => a.id));
  const usedSlots = new Set(anchors.map((a) => slotForCategory(a.category)));
  const primary = anchors[0];
  const primarySlot = slotForCategory(primary.category);
  const desiredSlots = PAIR_PRIORITY[primarySlot].filter((slot) => !usedSlots.has(slot));

  const available = allProducts.filter((p) => !p.isSold && !excludeIds.has(p.id));
  const picked: PublicProduct[] = [];
  const seed = anchors.reduce((acc, a) => acc + a.id, 0);

  for (const slot of desiredSlots) {
    if (picked.length >= limit) break;
    const pool = available
      .filter((p) => slotForCategory(p.category) === slot)
      .sort((a, b) => b.likesCount - a.likesCount || b.id - a.id);
    if (pool.length === 0) continue;
    const choice = pool[seed % pool.length];
    picked.push(choice);
    excludeIds.add(choice.id);
  }

  if (picked.length < limit) {
    const rest = available
      .filter((p) => !excludeIds.has(p.id))
      .sort((a, b) => b.likesCount - a.likesCount || b.id - a.id);
    for (const item of rest) {
      if (picked.length >= limit) break;
      picked.push(item);
    }
  }

  return picked;
}

export function buildSocialCaption(product: PublicProduct, origin: string) {
  const url = `${origin}/?piece=${encodeURIComponent(product.slug)}`;
  const tagSlug = product.category.toLowerCase().replace(/[^a-z0-9]/g, "");
  const eraTag = product.era ? ` #${product.era.toLowerCase().replace(/[^a-z0-9]/g, "")}vintage` : "";
  const lines = [
    `JUST DROPPED — ${product.name} (1 of 1)`,
    `${formatPrice(product.priceCents, false)} · Size ${product.size} · ${product.condition}${product.era ? ` · ${product.era}` : ""}`,
    product.measurements ? `Measurements: ${product.measurements}` : null,
    product.stylingNote ? `How to wear it: ${product.stylingNote}` : null,
    "",
    product.description,
    "",
    `Bundle any 2+ pieces for 10% off · Claim it: ${url}`,
    `#reworn #thriftfinds #vintage${tagSlug}${eraTag} #secondhandfashion #thriftdrop`,
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}

export function slugify(value: string, fallback = "thrift-find") {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100) || fallback
  );
}
