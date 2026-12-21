import type { OrderStatus } from "@/db/schema";
import type { InquiryItem } from "@/lib/catalog";

export type OrderRecord = {
  id: number;
  number: string;
  userId: number | null;
  buyerName: string;
  buyerEmail: string;
  buyerHandle: string | null;
  note: string | null;
  items: InquiryItem[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  status: OrderStatus;
  adminNote: string | null;
  statusUpdatedAt: string;
  createdAt: string;
};

type OrderRow = {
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

const VALID: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

export function toOrderRecord(row: OrderRow): OrderRecord {
  let items: InquiryItem[] = [];
  try {
    const parsed = JSON.parse(row.itemsJson);
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  return {
    id: row.id,
    number: `RW-${1000 + row.id}`,
    userId: row.userId,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    buyerHandle: row.buyerHandle,
    note: row.note,
    items,
    subtotalCents: row.subtotalCents,
    discountCents: row.discountCents,
    totalCents: row.totalCents,
    status: (VALID as string[]).includes(row.status) ? (row.status as OrderStatus) : "pending",
    adminNote: row.adminNote,
    statusUpdatedAt: row.statusUpdatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
