/**
 * MongoDB collection document shapes.
 * Numeric auto-increment `id` fields (via the `counters` collection) keep the
 * public API identical to the previous relational schema, so the frontend,
 * pins, order numbers and manage tokens all work unchanged.
 */

export const COLLECTIONS = {
  users: "users",
  products: "products",
  looks: "looks",
  cartItems: "cart_items",
  savedItems: "saved_items",
  orders: "orders",
  subscribers: "subscribers",
  counters: "counters",
} as const;

export type UserDoc = {
  id: number;
  email: string;
  name: string;
  role: "admin" | "customer";
  handle: string | null;
  passwordHash: string;
  createdAt: Date;
};

export type ProductDoc = {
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
  imageUrl: string | null;
  imageData: string | null;
  imageMime: string | null;
  secondaryImageUrl: string | null;
  secondaryImageData: string | null;
  secondaryImageMime: string | null;
  /** Additional photos after the primary + legacy secondary slot. */
  extraImages?: { data: string; mime: string }[] | null;
  /** Owner account (set when uploaded by a signed-in user). */
  userId?: number | null;
  contactEmail: string | null;
  instagramHandle: string | null;
  manageToken: string | null;
  likesCount: number;
  isSample: boolean;
  isSold: boolean;
  createdAt: Date;
};

export type LookDoc = {
  id: number;
  slug: string;
  name: string;
  description: string;
  lookType: string;
  styledWith: string | null;
  modelNote: string | null;
  stylingNote: string | null;
  sortOrder: number;
  imageUrl: string | null;
  imageLgUrl: string | null;
  imageData: string | null;
  imageMime: string | null;
  isCutout: boolean;
  pinsJson: string;
  manageToken: string | null;
  userId?: number | null;
  isSample: boolean;
  createdAt: Date;
};

export type CartItemDoc = {
  id: number;
  userId: number;
  productId: number;
  fulfillment: string;
  createdAt: Date;
};

export type SavedItemDoc = {
  id: number;
  userId: number;
  productId: number;
  createdAt: Date;
};

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderDoc = {
  id: number;
  userId: number | null;
  buyerName: string;
  buyerEmail: string;
  buyerHandle: string | null;
  note: string | null;
  itemsJson: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  status: string;
  adminNote: string | null;
  statusUpdatedAt: Date;
  createdAt: Date;
};

export type SubscriberDoc = {
  id: number;
  email: string;
  interest: string;
  createdAt: Date;
};
