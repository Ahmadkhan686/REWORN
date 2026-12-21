"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Layers,
  Loader2,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { SessionUser } from "@/lib/auth";
import {
  CATEGORIES,
  CONDITIONS,
  ERAS,
  PHOTO_STYLES,
  formatPrice,
  type PublicLook,
  type PublicProduct,
} from "@/lib/catalog";
import type { OrderRecord } from "@/lib/orders";

type Tab = "overview" | "orders" | "products" | "looks" | "subscribers" | "users";

type Overview = {
  products: { total: number; sold: number; available: number; featured: number };
  looks: number;
  subscribers: number;
  users: { total: number; customers: number };
  orders: { total: number; byStatus: Record<string, number>; revenueCents: number };
  recentOrders: OrderRecord[];
};
type Subscriber = { id: number; email: string; interest: string; createdAt: string };
type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  handle: string | null;
  orderCount: number;
  createdAt: string;
};

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"] as const;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Request failed.");
  return data as T;
}

function StatusChip({ status }: { status: string }) {
  return <span className={`status-chip status-${status}`}>{status}</span>;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function AdminDashboard({
  user,
  storeName,
}: {
  user: SessionUser;
  storeName: string;
  currency: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [toast, setToast] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [looks, setLooks] = useState<PublicLook[]>([]);
  const [subs, setSubs] = useState<Subscriber[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null);
  const [productModal, setProductModal] = useState<{ mode: "new" } | { mode: "edit"; product: PublicProduct } | null>(null);
  const [lookModal, setLookModal] = useState<PublicLook | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [orderFilter, setOrderFilter] = useState<string>("all");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const load = useCallback(
    async (which: Tab) => {
      setLoading(true);
      try {
        if (which === "overview") setOverview(await api<Overview>("/api/admin/overview"));
        if (which === "orders") setOrders((await api<{ orders: OrderRecord[] }>("/api/admin/orders")).orders);
        if (which === "products") setProducts((await api<{ products: PublicProduct[] }>("/api/admin/products")).products);
        if (which === "looks") setLooks((await api<{ looks: PublicLook[] }>("/api/admin/looks")).looks);
        if (which === "subscribers") setSubs((await api<{ subscribers: Subscriber[] }>("/api/admin/subscribers")).subscribers);
        if (which === "users") setUsers((await api<{ users: AdminUser[] }>("/api/admin/users")).users);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not load data.");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    // Switching tabs is an intentional external-data sync; the async loader
    // owns its own loading flags rather than deriving state during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(tab);
  }, [tab, load]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.category} ${p.size} ${p.condition}`.toLowerCase().includes(q),
    );
  }, [products, productQuery]);

  const filteredOrders = useMemo(
    () => (orderFilter === "all" ? orders : orders.filter((o) => o.status === orderFilter)),
    [orders, orderFilter],
  );

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  }

  async function setOrderStatus(order: OrderRecord, status: string) {
    try {
      const data = await api<{ order: OrderRecord }>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
      showToast(`${order.number} → ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function saveOrderNote(order: OrderRecord, note: string) {
    try {
      const data = await api<{ order: OrderRecord }>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: note }),
      });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
      showToast("Note saved.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save note.");
    }
  }

  async function deleteOrder(order: OrderRecord) {
    if (!window.confirm(`Delete cancelled order ${order.number}? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/orders/${order.id}`, { method: "DELETE" });
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      showToast("Order deleted.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function quickPatchProduct(p: PublicProduct, patch: Record<string, string>) {
    const fd = new FormData();
    Object.entries(patch).forEach(([k, val]) => fd.set(k, val));
    try {
      const data = await api<{ product: PublicProduct }>(`/api/admin/products/${p.id}`, {
        method: "PATCH",
        body: fd,
      });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? data.product : x)));
      showToast("Product updated.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function deleteProduct(p: PublicProduct) {
    if (!window.confirm(`Delete "${p.name}"? It will be removed from the rack and any looks.`)) return;
    try {
      await api(`/api/admin/products/${p.id}`, { method: "DELETE" });
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      showToast("Product deleted.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function deleteLook(l: PublicLook) {
    if (!window.confirm(`Remove look "${l.name}" from the stage?`)) return;
    try {
      await api(`/api/admin/looks/${l.id}`, { method: "DELETE" });
      setLooks((prev) => prev.filter((x) => x.id !== l.id));
      showToast("Look removed.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function deleteSub(s: Subscriber) {
    if (!window.confirm(`Remove ${s.email} from the drop list?`)) return;
    try {
      await api(`/api/admin/subscribers/${s.id}`, { method: "DELETE" });
      setSubs((prev) => prev.filter((x) => x.id !== s.id));
      showToast("Subscriber removed.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function copySubsCsv() {
    const csv = ["email,interest,joined", ...subs.map((s) => `${s.email},${s.interest},${s.createdAt.slice(0, 10)}`)].join("\n");
    try {
      await navigator.clipboard.writeText(csv);
      showToast(`Copied ${subs.length} subscribers as CSV.`);
    } catch {
      showToast("Copy unavailable.");
    }
  }

  const brandBase = storeName.replace(/\.$/, "");

  return (
    <div className="dash-shell">
      <header className="dash-header">
        <Link href="/" className="brand-word dash-brand">
          {brandBase}
          {storeName.endsWith(".") && <span className="brand-dot">.</span>}
        </Link>
        <span className="dash-role-chip is-admin">Admin Studio</span>
        <nav className="dash-header-links">
          <a href="/" target="_blank" rel="noreferrer">
            View shop <ArrowUpRight size={13} />
          </a>
          <span className="dash-user-name">{user.name}</span>
          <button type="button" className="dash-signout" onClick={signOut}>
            <LogOut size={14} /> Sign out
          </button>
        </nav>
      </header>

      <div className="dash-body">
        <aside className="dash-side" role="tablist" aria-label="Admin sections">
          {(
            [
              ["overview", "Overview", Eye],
              ["orders", "Orders", ShoppingBag],
              ["products", "Products", Package],
              ["looks", "Styled looks", Layers],
              ["subscribers", "Drop list", Mail],
              ["users", "Customers", Users],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`dash-side-btn${tab === key ? " is-active" : ""}`}
              onClick={() => setTab(key)}
            >
              <Icon size={15} strokeWidth={1.6} /> {label}
              {key === "orders" && overview?.orders.byStatus.pending ? (
                <span className="dash-side-count">{overview.orders.byStatus.pending}</span>
              ) : null}
            </button>
          ))}
        </aside>

        <main className="dash-main">
          <div className="dash-main-head">
            <h1>
              {tab === "overview" && "Store overview"}
              {tab === "orders" && "Orders"}
              {tab === "products" && "Products & uploads"}
              {tab === "looks" && "Styled looks"}
              {tab === "subscribers" && "Drop-list subscribers"}
              {tab === "users" && "Accounts"}
            </h1>
            <div className="dash-main-actions">
              {tab === "products" && (
                <button type="button" className="btn-primary" onClick={() => setProductModal({ mode: "new" })}>
                  <Plus size={15} /> Add product
                </button>
              )}
              {tab === "subscribers" && subs.length > 0 && (
                <button type="button" className="btn-secondary" onClick={copySubsCsv}>
                  <Copy size={14} /> Copy CSV
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={() => load(tab)} aria-label="Refresh">
                <RefreshCw size={14} className={loading ? "spin" : ""} />
              </button>
            </div>
          </div>

          {loading && !overview && tab === "overview" ? (
            <div className="dash-loading"><Loader2 size={20} className="spin" /> Loading…</div>
          ) : null}

          {/* ── Overview ── */}
          {tab === "overview" && overview && (
            <>
              <div className="stat-grid">
                <div className="stat-card">
                  <span>Revenue (non-cancelled)</span>
                  <strong>{formatPrice(overview.orders.revenueCents)}</strong>
                  <small>{overview.orders.total} orders total</small>
                </div>
                <div className="stat-card">
                  <span>Products</span>
                  <strong>{overview.products.available} live</strong>
                  <small>{overview.products.sold} sold · {overview.products.featured} on 3D stage</small>
                </div>
                <div className="stat-card">
                  <span>Styled looks</span>
                  <strong>{overview.looks}</strong>
                  <small>On the runway carousel</small>
                </div>
                <div className="stat-card">
                  <span>Audience</span>
                  <strong>{overview.subscribers}</strong>
                  <small>drop-list · {overview.users.customers} shopper accounts</small>
                </div>
              </div>

              <div className="dash-status-row">
                {STATUSES.map((s) => (
                  <button key={s} type="button" className="dash-status-pill" onClick={() => { setOrderFilter(s); setTab("orders"); }}>
                    <StatusChip status={s} /> <b>{overview.orders.byStatus[s] ?? 0}</b>
                  </button>
                ))}
              </div>

              <h2 className="dash-section-title">Latest orders</h2>
              {overview.recentOrders.length === 0 ? (
                <p className="dash-empty">No orders yet. They appear here the moment a shopper claims a bag.</p>
              ) : (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead><tr><th>Order</th><th>Buyer</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
                    <tbody>
                      {overview.recentOrders.map((o) => (
                        <tr key={o.id} className="is-clickable" onClick={() => { setTab("orders"); setExpandedOrder(o.id); }}>
                          <td><b>{o.number}</b></td>
                          <td>{o.buyerName}</td>
                          <td>{o.items.length}</td>
                          <td>{formatPrice(o.totalCents)}</td>
                          <td><StatusChip status={o.status} /></td>
                          <td>{fmtDate(o.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ── Orders ── */}
          {tab === "orders" && (
            <>
              <div className="dash-filter-row">
                {["all", ...STATUSES].map((s) => (
                  <button key={s} type="button" className={`dash-filter-pill${orderFilter === s ? " is-active" : ""}`} onClick={() => setOrderFilter(s)}>
                    {s}
                  </button>
                ))}
              </div>
              {filteredOrders.length === 0 ? (
                <p className="dash-empty">No {orderFilter === "all" ? "" : orderFilter + " "}orders.</p>
              ) : (
                <div className="order-admin-list">
                  {filteredOrders.map((o) => (
                    <div key={o.id} className={`order-admin-card${expandedOrder === o.id ? " is-open" : ""}`}>
                      <button type="button" className="order-admin-head" onClick={() => setExpandedOrder(expandedOrder === o.id ? null : o.id)} aria-expanded={expandedOrder === o.id}>
                        <span className="order-admin-num"><b>{o.number}</b><small>{fmtDate(o.createdAt)}</small></span>
                        <span className="order-admin-buyer"><strong>{o.buyerName}</strong><small>{o.buyerEmail}{o.buyerHandle ? ` · ${o.buyerHandle}` : ""}</small></span>
                        <span className="order-admin-meta">{o.items.length} {o.items.length === 1 ? "piece" : "pieces"} · <b>{formatPrice(o.totalCents)}</b></span>
                        <StatusChip status={o.status} />
                        <ChevronDown size={15} className="order-admin-chevron" />
                      </button>

                      {expandedOrder === o.id && (
                        <div className="order-admin-body">
                          <ul className="order-items">
                            {o.items.map((it) => (
                              <li key={it.productId}>
                                <span>{it.name} <small>({it.size})</small></span>
                                <span className="order-item-fulfill">{it.fulfillment}</span>
                                <b>{formatPrice(it.priceCents)}</b>
                              </li>
                            ))}
                          </ul>
                          <div className="order-totals">
                            <span>Subtotal {formatPrice(o.subtotalCents)}</span>
                            {o.discountCents > 0 && <span className="is-discount">Bundle −{formatPrice(o.discountCents)}</span>}
                            <strong>Total {formatPrice(o.totalCents)}</strong>
                          </div>
                          {o.note && <p className="order-note"><b>Buyer note:</b> {o.note}</p>}

                          <div className="order-admin-controls">
                            <label className="field">
                              <span>Status</span>
                              <span className="select-wrap">
                                <select value={o.status} onChange={(e) => setOrderStatus(o, e.target.value)}>
                                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                                <ChevronDown size={14} />
                              </span>
                            </label>
                            <form
                              className="order-note-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const note = String(new FormData(e.currentTarget).get("adminNote") || "");
                                void saveOrderNote(o, note);
                              }}
                            >
                              <label className="field">
                                <span>Note to buyer (tracking, pickup details…)</span>
                                <input name="adminNote" defaultValue={o.adminNote ?? ""} maxLength={600} placeholder="e.g. Shipped via DHL · tracking 123…" />
                              </label>
                              <button type="submit" className="btn-secondary"><Check size={14} /> Save note</button>
                            </form>
                            <div className="order-admin-side-actions">
                              <a className="btn-secondary" href={`mailto:${o.buyerEmail}?subject=${encodeURIComponent(`Your ${storeName} order ${o.number}`)}`}>
                                <Mail size={14} /> Email buyer
                              </a>
                              {o.status === "cancelled" && (
                                <button type="button" className="btn-ghost is-danger" onClick={() => deleteOrder(o)}>
                                  <Trash2 size={13} /> Delete
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ── Products ── */}
          {tab === "products" && (
            <>
              <input
                type="search"
                className="dash-search"
                placeholder="Search products by name, category, size…"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                aria-label="Search products"
              />
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead><tr><th></th><th>Piece</th><th>Category</th><th>Price</th><th>Size</th><th>Flags</th><th>Actions</th></tr></thead>
                  <tbody>
                    {filteredProducts.map((p) => (
                      <tr key={p.id}>
                        <td><img className="dash-thumb" src={p.imageUrl} alt="" /></td>
                        <td><b>{p.name}</b><small className="dash-cell-sub">{p.condition}{p.era ? ` · ${p.era}` : ""}</small></td>
                        <td>{p.category}</td>
                        <td>{formatPrice(p.priceCents, false)}</td>
                        <td>{p.size}</td>
                        <td>
                          <span className="flag-row">
                            {p.isSold ? <StatusChip status="cancelled" /> : <span className="flag-chip is-live">live</span>}
                            {p.isFeatured && <span className="flag-chip is-feature"><Star size={10} /> 3D</span>}
                            {p.isSample && <span className="flag-chip">sample</span>}
                          </span>
                        </td>
                        <td>
                          <span className="row-actions">
                            <button type="button" title={p.isSold ? "Relist" : "Mark sold"} onClick={() => quickPatchProduct(p, { isSold: String(!p.isSold) })}>
                              {p.isSold ? <RefreshCw size={14} /> : <Check size={14} />}
                            </button>
                            <button type="button" title={p.isFeatured ? "Remove from 3D stage" : "Feature on 3D stage"} onClick={() => quickPatchProduct(p, { isFeatured: String(!p.isFeatured) })}>
                              <Star size={14} fill={p.isFeatured ? "currentColor" : "none"} />
                            </button>
                            <button type="button" title="Edit" onClick={() => setProductModal({ mode: "edit", product: p })}><Pencil size={14} /></button>
                            <button type="button" title="Delete" className="is-danger" onClick={() => deleteProduct(p)}><Trash2 size={14} /></button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ── Looks ── */}
          {tab === "looks" && (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead><tr><th></th><th>Look</th><th>Type</th><th>Pins</th><th>Order</th><th>Actions</th></tr></thead>
                <tbody>
                  {looks.map((l) => (
                    <tr key={l.id}>
                      <td><img className="dash-thumb is-tall" src={l.imageUrl} alt="" /></td>
                      <td><b>{l.name}</b><small className="dash-cell-sub">{l.description}</small></td>
                      <td>{l.lookType}</td>
                      <td>{l.pins.length}</td>
                      <td>{l.sortOrder}</td>
                      <td>
                        <span className="row-actions">
                          <button type="button" title="Edit" onClick={() => setLookModal(l)}><Pencil size={14} /></button>
                          <button type="button" title="Delete" className="is-danger" onClick={() => deleteLook(l)}><Trash2 size={14} /></button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="dash-hint"><Sparkles size={13} /> New looks can also be published from the shop&apos;s Fit Builder or “Post a try-on”.</p>
            </div>
          )}

          {/* ── Subscribers ── */}
          {tab === "subscribers" && (
            subs.length === 0 ? <p className="dash-empty">No drop-list signups yet.</p> : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead><tr><th>Email</th><th>Interest</th><th>Joined</th><th></th></tr></thead>
                  <tbody>
                    {subs.map((s) => (
                      <tr key={s.id}>
                        <td><b>{s.email}</b></td>
                        <td>{s.interest}</td>
                        <td>{fmtDate(s.createdAt)}</td>
                        <td><span className="row-actions"><button type="button" className="is-danger" title="Remove" onClick={() => deleteSub(s)}><Trash2 size={14} /></button></span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* ── Users ── */}
          {tab === "users" && (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Orders</th><th>Joined</th></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td><b>{u.name}</b>{u.handle && <small className="dash-cell-sub">{u.handle}</small>}</td>
                      <td>{u.email}</td>
                      <td><span className={`role-chip${u.role === "admin" ? " is-admin" : ""}`}>{u.role}</span></td>
                      <td>{u.orderCount}</td>
                      <td>{fmtDate(u.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      {productModal && (
        <ProductFormModal
          mode={productModal.mode}
          product={productModal.mode === "edit" ? productModal.product : null}
          onClose={() => setProductModal(null)}
          onSaved={(p, isNew) => {
            setProducts((prev) => (isNew ? [p, ...prev] : prev.map((x) => (x.id === p.id ? p : x))));
            setProductModal(null);
            showToast(isNew ? "Product published to the storefront." : "Product updated.");
          }}
        />
      )}

      {lookModal && (
        <LookFormModal
          look={lookModal}
          onClose={() => setLookModal(null)}
          onSaved={(l) => {
            setLooks((prev) => prev.map((x) => (x.id === l.id ? l : x)));
            setLookModal(null);
            showToast("Look updated.");
          }}
        />
      )}

      <div id="bag-status" className={toast ? "is-on" : ""} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}

/* ── Product create/edit modal ─────────────────────────────────────────── */
function ProductFormModal({
  mode,
  product,
  onClose,
  onSaved,
}: {
  mode: "new" | "edit";
  product: PublicProduct | null;
  onClose: () => void;
  onSaved: (p: PublicProduct, isNew: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(product?.imageUrl ?? null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    if (mode === "new" && !(fd.get("image") instanceof File && (fd.get("image") as File).size > 0)) {
      return setError("Add a primary photo.");
    }
    const second = fd.get("secondaryImage");
    if (second instanceof File && second.size === 0) fd.delete("secondaryImage");
    const img = fd.get("image");
    if (img instanceof File && img.size === 0) fd.delete("image");
    if (!fd.has("isFeatured")) fd.set("isFeatured", "false");
    if (!fd.has("isCutout")) fd.set("isCutout", "false");
    if (!fd.has("isSold")) fd.set("isSold", "false");

    setBusy(true);
    try {
      const data = await api<{ product: PublicProduct }>(
        mode === "new" ? "/api/admin/products" : `/api/admin/products/${product!.id}`,
        { method: mode === "new" ? "POST" : "PATCH", body: fd },
      );
      onSaved(data.product, mode === "new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setBusy(false);
    }
  }

  return (
    <div className="ui-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="ui-modal admin-form-modal" role="dialog" aria-modal="true" aria-labelledby="pf-title">
        <button className="ui-close" type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        <span className="ui-kicker">{mode === "new" ? "NEW LISTING" : `EDIT · #${product!.id}`}</span>
        <h2 id="pf-title">{mode === "new" ? "Add a product." : product!.name}</h2>

        <form className="admin-product-form" onSubmit={submit}>
          <div className="admin-form-media">
            <label className={`admin-photo-drop${preview ? " has-img" : ""}`}>
              {preview ? <img src={preview} alt="Product preview" /> : <span><Plus size={20} /> Primary photo{mode === "new" ? " *" : " (replace)"}</span>}
              <input
                type="file"
                name="image"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPreview(URL.createObjectURL(f));
                }}
              />
            </label>
            <label className="admin-second-photo">
              <Plus size={13} /> Second photo (optional)
              <input type="file" name="secondaryImage" accept="image/jpeg,image/png,image/webp" />
            </label>
            <label className="check-row"><input type="checkbox" name="isFeatured" value="true" defaultChecked={product?.isFeatured ?? true} /><span>Feature on 3D Solo Stage</span></label>
            <label className="check-row"><input type="checkbox" name="isCutout" value="true" defaultChecked={product?.isCutout ?? false} /><span>Transparent cut-out image</span></label>
            {mode === "edit" && (
              <label className="check-row"><input type="checkbox" name="isSold" value="true" defaultChecked={product!.isSold} /><span>Mark as sold</span></label>
            )}
          </div>

          <div className="admin-form-fields">
            <label className="field"><span>Name *</span><input name="name" required minLength={3} maxLength={120} defaultValue={product?.name} placeholder="90s Faded Hoodie" /></label>
            <div className="field-row">
              <label className="field"><span>Category *</span>
                <span className="select-wrap"><select name="category" required defaultValue={product?.category ?? ""}><option value="" disabled>Choose…</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select><ChevronDown size={14} /></span>
              </label>
              <label className="field"><span>Price (USD) *</span><input name="price" type="number" step="0.01" min="1" max="10000" required defaultValue={product ? (product.priceCents / 100).toFixed(2) : ""} placeholder="38" /></label>
            </div>
            <div className="field-row">
              <label className="field"><span>Size *</span><input name="size" required maxLength={40} defaultValue={product?.size} placeholder="L / W32 L30 / US 10" /></label>
              <label className="field"><span>Condition *</span>
                <span className="select-wrap"><select name="condition" required defaultValue={product?.condition ?? ""}><option value="" disabled>Choose…</option>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select><ChevronDown size={14} /></span>
              </label>
            </div>
            <div className="field-row">
              <label className="field"><span>Era</span>
                <span className="select-wrap"><select name="era" defaultValue={product?.era ?? "1990s"}><option value="">Not sure</option>{ERAS.map((e2) => <option key={e2}>{e2}</option>)}</select><ChevronDown size={14} /></span>
              </label>
              <label className="field"><span>Photo style</span>
                <span className="select-wrap"><select name="photoStyle" defaultValue={product?.photoStyle ?? "Flat-lay"}>{PHOTO_STYLES.map((s) => <option key={s}>{s}</option>)}</select><ChevronDown size={14} /></span>
              </label>
            </div>
            <div className="field-row">
              <label className="field"><span>Brand</span><input name="brand" maxLength={80} defaultValue={product?.brand ?? ""} /></label>
              <label className="field"><span>Tag</span>
                <span className="select-wrap"><select name="tag" defaultValue={product?.tag ?? ""}><option value="">None</option><option>New</option><option>Rare</option></select><ChevronDown size={14} /></span>
              </label>
            </div>
            <label className="field"><span>Measurements</span><input name="measurements" maxLength={160} defaultValue={product?.measurements ?? ""} placeholder='Pit-to-pit 23" · Length 27"' /></label>
            <div className="field-row">
              <label className="field"><span>Fit note</span><input name="fitNote" maxLength={120} defaultValue={product?.fitNote ?? ""} /></label>
              <label className="field"><span>Styling tip</span><input name="stylingNote" maxLength={240} defaultValue={product?.stylingNote ?? ""} /></label>
            </div>
            <label className="field"><span>Description *</span><textarea name="description" rows={3} required minLength={12} maxLength={1000} defaultValue={product?.description} /></label>
            <div className="field-row">
              <label className="field"><span>Contact email</span><input name="contactEmail" type="email" maxLength={254} defaultValue={product?.contactEmail ?? ""} placeholder="defaults to shop email" /></label>
              <label className="field"><span>Instagram</span><input name="instagramHandle" maxLength={40} defaultValue={product?.instagramHandle ?? ""} /></label>
            </div>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button className="btn-primary btn-full" type="submit" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <>{mode === "new" ? "Publish product" : "Save changes"} <ArrowUpRight size={16} /></>}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/* ── Look edit modal ───────────────────────────────────────────────────── */
function LookFormModal({
  look,
  onClose,
  onSaved,
}: {
  look: PublicLook;
  onClose: () => void;
  onSaved: (l: PublicLook) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const data = await api<{ look: PublicLook }>(`/api/admin/looks/${look.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(fd.get("name") || ""),
          description: String(fd.get("description") || ""),
          styledWith: String(fd.get("styledWith") || ""),
          modelNote: String(fd.get("modelNote") || ""),
          stylingNote: String(fd.get("stylingNote") || ""),
          sortOrder: Number(fd.get("sortOrder") || 0),
        }),
      });
      onSaved(data.look);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setBusy(false);
    }
  }

  return (
    <div className="ui-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="ui-modal admin-form-modal is-narrow" role="dialog" aria-modal="true" aria-labelledby="lf-title">
        <button className="ui-close" type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        <span className="ui-kicker">EDIT LOOK · {look.pins.length} PINS</span>
        <h2 id="lf-title">{look.name}</h2>
        <form className="admin-look-form" onSubmit={submit}>
          <div className="field-row">
            <label className="field"><span>Name *</span><input name="name" required minLength={2} maxLength={60} defaultValue={look.name} /></label>
            <label className="field"><span>Stage order</span><input name="sortOrder" type="number" min="0" max="999" defaultValue={look.sortOrder} /></label>
          </div>
          <label className="field"><span>Description *</span><input name="description" required minLength={2} maxLength={220} defaultValue={look.description} /></label>
          <label className="field"><span>Not for sale / styled with</span><input name="styledWith" maxLength={200} defaultValue={look.styledWith ?? ""} /></label>
          <div className="field-row">
            <label className="field"><span>Model note</span><input name="modelNote" maxLength={120} defaultValue={look.modelNote ?? ""} /></label>
            <label className="field"><span>Styling tip</span><input name="stylingNote" maxLength={240} defaultValue={look.stylingNote ?? ""} /></label>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="btn-primary btn-full" type="submit" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <>Save look <Check size={16} /></>}
          </button>
        </form>
      </section>
    </div>
  );
}
