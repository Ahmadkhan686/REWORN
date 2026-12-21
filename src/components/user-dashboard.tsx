"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Heart,
  Loader2,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SessionUser } from "@/lib/auth";
import {
  FULFILLMENT_OPTIONS,
  computeBagTotals,
  formatPrice,
  type FulfillmentOption,
  type PublicProduct,
  type StoreSettings,
} from "@/lib/catalog";
import type { OrderRecord } from "@/lib/orders";

type Tab = "orders" | "bag" | "saved" | "profile";
type CartRow = { productId: number; fulfillment: string; product: PublicProduct };

const FLOW = ["pending", "confirmed", "shipped", "delivered"] as const;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Request failed.");
  return data as T;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function Timeline({ status }: { status: string }) {
  if (status === "cancelled") {
    return <div className="order-timeline is-cancelled"><span className="step is-done is-cancel">Cancelled</span></div>;
  }
  const idx = FLOW.indexOf(status as (typeof FLOW)[number]);
  return (
    <div className="order-timeline">
      {FLOW.map((s, i) => (
        <span key={s} className={`step${i <= idx ? " is-done" : ""}${i === idx ? " is-current" : ""}`}>
          <i /> {s}
        </span>
      ))}
    </div>
  );
}

export default function UserDashboard({
  user,
  settings,
}: {
  user: SessionUser;
  settings: StoreSettings;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("orders");
  const [toast, setToast] = useState("");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [catalog, setCatalog] = useState<PublicProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(user);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const loadOrders = useCallback(async () => {
    const data = await api<{ orders: OrderRecord[] }>("/api/orders");
    setOrders(data.orders);
  }, []);
  const loadCart = useCallback(async () => {
    const data = await api<{ items: CartRow[] }>("/api/cart");
    setCart(data.items);
  }, []);
  const loadSaved = useCallback(async () => {
    const [s, c] = await Promise.all([
      api<{ ids: number[] }>("/api/saved"),
      catalog.length ? Promise.resolve({ products: catalog }) : api<{ products: PublicProduct[] }>("/api/products"),
    ]);
    setSavedIds(s.ids);
    if (!catalog.length) setCatalog(c.products);
  }, [catalog]);

  const load = useCallback(
    async (which: Tab) => {
      setLoading(true);
      setError("");
      try {
        if (which === "orders") await loadOrders();
        if (which === "bag") await loadCart();
        if (which === "saved") await loadSaved();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not load.");
      } finally {
        setLoading(false);
      }
    },
    [loadOrders, loadCart, loadSaved, showToast],
  );

  useEffect(() => {
    // Switching tabs is an intentional external-data sync via the async loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const totals = computeBagTotals(
    cart.map((c) => c.productId),
    cart.map((c) => c.product),
    { rate: settings.bundleDiscountRate, min: settings.bundleMinItems },
  );
  const pct = Math.round(settings.bundleDiscountRate * 100);
  const savedProducts = catalog.filter((p) => savedIds.includes(p.id));

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  }

  async function removeFromCart(productId: number) {
    try {
      await api(`/api/cart?productId=${productId}`, { method: "DELETE" });
      setCart((prev) => prev.filter((c) => c.productId !== productId));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove.");
    }
  }

  async function setFulfillment(productId: number, fulfillment: string) {
    try {
      await api("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, fulfillment }),
      });
      setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, fulfillment } : c)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update.");
    }
  }

  async function cancelOrder(o: OrderRecord) {
    if (!window.confirm(`Cancel order ${o.number}?`)) return;
    try {
      const data = await api<{ order: OrderRecord }>(`/api/orders/${o.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      setOrders((prev) => prev.map((x) => (x.id === o.id ? data.order : x)));
      showToast("Order cancelled.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel.");
    }
  }

  async function submitCheckout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const data = await api<{ order: OrderRecord }>("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName: String(fd.get("buyerName") || ""),
          buyerEmail: String(fd.get("buyerEmail") || ""),
          buyerHandle: String(fd.get("buyerHandle") || ""),
          note: String(fd.get("note") || ""),
          items: cart.map((c) => ({ productId: c.productId, fulfillment: c.fulfillment })),
        }),
      });
      setCart([]);
      setCheckoutOpen(false);
      showToast(`Order ${data.order.number} placed!`);
      setTab("orders");
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place order.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSaved(productId: number) {
    try {
      const data = await api<{ saved: boolean }>("/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      setSavedIds((prev) => (data.saved ? [...prev, productId] : prev.filter((x) => x !== productId)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update.");
    }
  }

  async function moveToBag(product: PublicProduct) {
    try {
      await api("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, fulfillment: "Ship it" }),
      });
      showToast(`${product.name} added to bag.`);
      await loadCart();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add.");
    }
  }

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const data = await api<{ user: SessionUser }>("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: String(fd.get("name") || ""), handle: String(fd.get("handle") || "") }),
      });
      setProfile(data.user);
      showToast("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const next = String(fd.get("newPassword") || "");
    if (next.length < 8 || !/[a-zA-Z]/.test(next) || !/[0-9]/.test(next)) {
      return setError("New password: 8+ characters with letters and numbers.");
    }
    if (next !== String(fd.get("confirm") || "")) return setError("New passwords do not match.");
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: String(fd.get("currentPassword") || ""),
          newPassword: next,
          confirm: String(fd.get("confirm") || ""),
        }),
      });
      form.reset();
      showToast("Password updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  }

  const brandBase = settings.storeName.replace(/\.$/, "");

  return (
    <div className="dash-shell">
      <header className="dash-header">
        <Link href="/" className="brand-word dash-brand">
          {brandBase}
          {settings.storeName.endsWith(".") && <span className="brand-dot">.</span>}
        </Link>
        <span className="dash-role-chip">My account</span>
        <nav className="dash-header-links">
          <Link href="/">Continue shopping <ArrowUpRight size={13} /></Link>
          <span className="dash-user-name">{profile.name}</span>
          <button type="button" className="dash-signout" onClick={signOut}><LogOut size={14} /> Sign out</button>
        </nav>
      </header>

      <div className="dash-body">
        <aside className="dash-side" role="tablist" aria-label="Account sections">
          {(
            [
              ["orders", "My orders", Package],
              ["bag", "My bag", ShoppingBag],
              ["saved", "Saved finds", Heart],
              ["profile", "Profile", User],
            ] as const
          ).map(([key, label, Icon]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key}
              className={`dash-side-btn${tab === key ? " is-active" : ""}`} onClick={() => { setTab(key); setCheckoutOpen(false); setError(""); }}>
              <Icon size={15} strokeWidth={1.6} /> {label}
              {key === "bag" && cart.length > 0 && <span className="dash-side-count">{cart.length}</span>}
            </button>
          ))}
        </aside>

        <main className="dash-main">
          <div className="dash-main-head">
            <h1>
              {tab === "orders" && "My orders"}
              {tab === "bag" && "My bag"}
              {tab === "saved" && "Saved finds"}
              {tab === "profile" && "Profile & security"}
            </h1>
            <div className="dash-main-actions">
              <button type="button" className="btn-secondary" onClick={() => load(tab)} aria-label="Refresh">
                <RefreshCw size={14} className={loading ? "spin" : ""} />
              </button>
            </div>
          </div>

          {/* Orders */}
          {tab === "orders" && (
            orders.length === 0 ? (
              <div className="dash-empty-card">
                <Package size={26} strokeWidth={1.3} />
                <h3>No orders yet.</h3>
                <p>Add pieces to your bag and place a claim — your orders and their live status appear here.</p>
                <Link className="btn-primary" href="/">Browse the rack <ArrowRight size={15} /></Link>
              </div>
            ) : (
              <div className="order-user-list">
                {orders.map((o) => (
                  <article key={o.id} className="order-user-card">
                    <div className="order-user-head">
                      <div><b>{o.number}</b><small>Placed {fmtDate(o.createdAt)}</small></div>
                      <span className={`status-chip status-${o.status}`}>{o.status}</span>
                    </div>
                    <Timeline status={o.status} />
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
                    {o.adminNote && <p className="order-note is-admin"><b>Shop update:</b> {o.adminNote}</p>}
                    {o.note && <p className="order-note"><b>Your note:</b> {o.note}</p>}
                    {o.status === "pending" && (
                      <button type="button" className="btn-ghost is-danger" onClick={() => cancelOrder(o)}>
                        <X size={13} /> Cancel order
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )
          )}

          {/* Bag */}
          {tab === "bag" && (
            cart.length === 0 ? (
              <div className="dash-empty-card">
                <ShoppingBag size={26} strokeWidth={1.3} />
                <h3>Your bag is empty.</h3>
                <p>Your bag syncs here from any device when you&apos;re signed in.</p>
                <Link className="btn-primary" href="/">Find your next piece <ArrowRight size={15} /></Link>
              </div>
            ) : (
              <>
                {totals.itemsUntilBundle > 0 && (
                  <p className="bag-perk">Add {totals.itemsUntilBundle} more piece to unlock {pct}% off your whole bag.</p>
                )}
                <div className="account-cart-list">
                  {cart.map((row) => (
                    <div key={row.productId} className="account-cart-row">
                      <a href={`/?piece=${encodeURIComponent(row.product.slug)}`} className="account-cart-thumb">
                        <img src={row.product.imageUrl} alt={row.product.name} />
                      </a>
                      <div className="account-cart-info">
                        <a href={`/?piece=${encodeURIComponent(row.product.slug)}`}><b>{row.product.name}</b></a>
                        <small>Size {row.product.size} · {row.product.condition} · {formatPrice(row.product.priceCents)}</small>
                        <select
                          className="bag-fulfill"
                          value={row.fulfillment}
                          aria-label={`Claim option for ${row.product.name}`}
                          onChange={(e) => setFulfillment(row.productId, e.target.value)}
                        >
                          {FULFILLMENT_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                        </select>
                      </div>
                      <button type="button" className="bag-remove" aria-label={`Remove ${row.product.name}`} onClick={() => removeFromCart(row.productId)}>×</button>
                    </div>
                  ))}
                </div>
                <div className="bag-totals">
                  <div className="bag-total-line"><span>Subtotal ({cart.length})</span><span>{formatPrice(totals.subtotalCents)}</span></div>
                  {totals.bundleApplied && (
                    <div className="bag-total-line is-discount"><span>Mix &amp; match (−{pct}%)</span><span>−{formatPrice(totals.discountCents)}</span></div>
                  )}
                  <div className="bag-total-line is-grand"><span>Estimated total</span><strong>{formatPrice(totals.totalCents)}</strong></div>
                </div>

                {checkoutOpen ? (
                  <form className="claim-form account-checkout" onSubmit={submitCheckout}>
                    <div className="field-row">
                      <label className="field"><span>Name *</span><input name="buyerName" required minLength={2} maxLength={100} defaultValue={profile.name} /></label>
                      <label className="field"><span>Email *</span><input name="buyerEmail" type="email" required maxLength={254} defaultValue={profile.email} /></label>
                    </div>
                    <label className="field"><span>Instagram / WhatsApp</span><input name="buyerHandle" maxLength={40} defaultValue={profile.handle ?? ""} /></label>
                    <label className="field"><span>Note for the shop</span><textarea name="note" rows={2} maxLength={600} placeholder="Shipping city, pickup timing, fit questions…" /></label>
                    {error && <p className="field-error" role="alert">{error}</p>}
                    <div className="claim-actions">
                      <button className="btn-primary btn-full" type="submit" disabled={busy}>
                        {busy ? <Loader2 size={15} className="spin" /> : <>Place order — {formatPrice(totals.totalCents)} <ArrowUpRight size={15} /></>}
                      </button>
                      <button className="btn-ghost" type="button" onClick={() => setCheckoutOpen(false)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <button className="btn-primary btn-full" type="button" onClick={() => setCheckoutOpen(true)}>
                    Checkout · place order <ArrowUpRight size={16} />
                  </button>
                )}
              </>
            )
          )}

          {/* Saved */}
          {tab === "saved" && (
            savedProducts.length === 0 ? (
              <div className="dash-empty-card">
                <Heart size={26} strokeWidth={1.3} />
                <h3>Nothing saved yet.</h3>
                <p>Tap the heart on any piece to keep it here across devices.</p>
                <Link className="btn-primary" href="/">Explore the drop <ArrowRight size={15} /></Link>
              </div>
            ) : (
              <div className="account-saved-grid">
                {savedProducts.map((p) => (
                  <article key={p.id} className="account-saved-card">
                    <a href={`/?piece=${encodeURIComponent(p.slug)}`} className="account-saved-img">
                      <img src={p.imageUrl} alt={p.name} />
                      {p.isSold && <span className="card-badge is-sold">SOLD</span>}
                    </a>
                    <div className="account-saved-meta">
                      <a href={`/?piece=${encodeURIComponent(p.slug)}`}><b>{p.name}</b></a>
                      <small>{formatPrice(p.priceCents, false)} · Size {p.size}</small>
                    </div>
                    <div className="account-saved-actions">
                      {!p.isSold && (
                        <button type="button" className="btn-secondary" onClick={() => moveToBag(p)}>
                          <Plus size={13} /> Bag
                        </button>
                      )}
                      <button type="button" className="btn-ghost is-danger" onClick={() => toggleSaved(p.id)} aria-label={`Remove ${p.name} from saved`}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {/* Profile */}
          {tab === "profile" && (
            <div className="account-profile-grid">
              <form className="account-profile-card" onSubmit={saveProfile}>
                <h2>Details</h2>
                <label className="field"><span>Name *</span><input name="name" required minLength={2} maxLength={100} defaultValue={profile.name} /></label>
                <label className="field"><span>Email</span><input value={profile.email} disabled /></label>
                <label className="field"><span>Instagram handle</span><input name="handle" maxLength={40} defaultValue={profile.handle ?? ""} placeholder="@yourhandle" /></label>
                <button className="btn-primary" type="submit" disabled={busy}>
                  {busy ? <Loader2 size={15} className="spin" /> : <><Check size={15} /> Save details</>}
                </button>
              </form>
              <form className="account-profile-card" onSubmit={changePassword}>
                <h2>Change password</h2>
                <label className="field"><span>Current password *</span><input name="currentPassword" type="password" required autoComplete="current-password" /></label>
                <label className="field"><span>New password *</span><input name="newPassword" type="password" required minLength={8} autoComplete="new-password" placeholder="8+ chars, letters + numbers" /></label>
                <label className="field"><span>Confirm new password *</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
                <button className="btn-secondary" type="submit" disabled={busy}>
                  {busy ? <Loader2 size={15} className="spin" /> : "Update password"}
                </button>
              </form>
              {error && <p className="field-error" role="alert">{error}</p>}
            </div>
          )}
        </main>
      </div>

      <div id="bag-status" className={toast ? "is-on" : ""} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
