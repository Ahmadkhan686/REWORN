"use client";

// Product detail, bag/checkout, saved drawer, and token-based seller studio.
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Heart,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Ruler,
  Share2,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CONDITIONS,
  CONDITION_GUIDE,
  FULFILLMENT_OPTIONS,
  buildSocialCaption,
  computeBagTotals,
  formatPrice,
  getSuggestedPairings,
  type BagEntry,
  type FulfillmentOption,
  type PublicLook,
  type PublicProduct,
  type SellerInquiry,
  type StoreSettings,
} from "@/lib/catalog";

export type OwnedRecord = { id: number; token: string };

/* ---------------- Piece Detail Modal ---------------- */
export function ProductDetailModal({
  product,
  allProducts,
  featuredLook,
  isSaved,
  bagIds,
  onClose,
  onToggleSave,
  onAddToBag,
  onOpenBag,
  onOpenProduct,
  onOpenFitBuilder,
  onJumpToLook,
  onShare,
  onToast,
}: {
  product: PublicProduct | null;
  allProducts: PublicProduct[];
  featuredLook: { look: PublicLook; index: number } | null;
  isSaved: boolean;
  bagIds: Set<number>;
  onClose: () => void;
  onToggleSave: (id: number) => void;
  onAddToBag: (productId: number, fulfillment: FulfillmentOption) => void;
  onOpenBag: () => void;
  onOpenProduct: (product: PublicProduct) => void;
  onOpenFitBuilder: (seed: PublicProduct) => void;
  onJumpToLook: (index: number) => void;
  onShare: (url: string, title: string) => void;
  onToast: (msg: string) => void;
}) {
  const [fulfillment, setFulfillment] = useState<FulfillmentOption>("Ship it");
  const [photoTab, setPhotoTab] = useState<string>("main");

  useEffect(() => {
    // Reset the per-product claim form when a different product is inspected.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFulfillment("Ship it");
    setPhotoTab("main");
  }, [product?.id]);

  const pairings = useMemo(
    () => (product ? getSuggestedPairings([product], allProducts, 2) : []),
    [product, allProducts],
  );

  if (!product) return null;

  const inBag = bagIds.has(product.id);
  const guide =
    CONDITION_GUIDE[product.condition as (typeof CONDITIONS)[number]] ??
    "Inspected and described honestly.";

  const photos = product.imageUrls?.length
    ? product.imageUrls
    : [product.imageUrl, ...(product.secondaryImageUrl ? [product.secondaryImageUrl] : [])];
  const views: { key: string; label: string; src: string; contain: boolean }[] = photos.map(
    (src, idx) => ({
      key: idx === 0 ? "main" : `photo-${idx + 1}`,
      label: idx === 0 ? product.photoStyle || "Piece" : `Photo ${idx + 1}`,
      src,
      contain: idx === 0 && product.isCutout,
    }),
  );
  if (featuredLook) {
    views.push({
      key: "look",
      label: featuredLook.look.lookType === "flatlay" ? "Flat-lay fit" : "On model",
      src: featuredLook.look.imageLgUrl,
      contain: true,
    });
  }
  const activeView = views.find((v) => v.key === photoTab) ?? views[0];

  function emailSeller() {
    if (!product?.contactEmail) return;
    const url = `${window.location.origin}/?piece=${encodeURIComponent(product.slug)}`;
    const subject = `Interested in ${product.name} (${formatPrice(product.priceCents, false)}) on REWORN.`;
    const body = `Hi! I'd love to claim "${product.name}" (Size ${product.size}, ${formatPrice(product.priceCents)} — ${fulfillment}). Is it still available?\n\n${url}`;
    window.location.href = `mailto:${product.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async function copyCaption() {
    if (!product) return;
    try {
      await navigator.clipboard.writeText(buildSocialCaption(product, window.location.origin));
      onToast("IG / TikTok caption copied.");
    } catch {
      onToast("Copy isn't available in this browser.");
    }
  }

  return (
    <div
      className="ui-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="ui-modal detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
      >
        <button className="ui-close" type="button" aria-label="Close piece details" onClick={onClose}>
          <X size={20} strokeWidth={1.5} />
        </button>

        <div
          className={`detail-media${product.isSold ? " is-sold" : ""}${
            activeView.contain ? " is-contain" : ""
          }`}
        >
          <img src={activeView.src} alt={`${product.name} — ${activeView.label}`} />
          <span className="detail-badge">
            {product.isSold
              ? "SOLD"
              : !product.isSample
                ? "JUST LISTED"
                : product.tag?.toUpperCase() || "1 OF 1"}
          </span>

          {views.length > 1 && (
            <div className="detail-views" role="tablist" aria-label="Photo views">
              {views.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  role="tab"
                  aria-selected={activeView.key === v.key}
                  className={activeView.key === v.key ? "is-active" : ""}
                  onClick={() => setPhotoTab(v.key)}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}

          {activeView.key === "look" && featuredLook && (
            <p className="detail-view-caption">
              {featuredLook.look.name} · Only this piece selected
            </p>
          )}
        </div>

        <div className="detail-body">
          <span className="ui-kicker">
            {product.category}
            {product.brand ? ` · ${product.brand}` : ""} · {product.photoStyle} · 1 of 1
          </span>
          <h2 id="detail-title">{product.name}</h2>
          <div className="detail-price-row">
            <strong>{product.isSold ? "Sold" : formatPrice(product.priceCents)}</strong>
            {product.instagramHandle && (
              <span className="detail-handle">{product.instagramHandle}</span>
            )}
          </div>

          <div className="detail-specs">
            <div>
              <span>SIZE</span>
              <strong>{product.size}</strong>
            </div>
            <div>
              <span>CONDITION</span>
              <strong>{product.condition}</strong>
            </div>
            <div>
              <span>ERA</span>
              <strong>{product.era || "Vintage"}</strong>
            </div>
            <div>
              <span>SAVED</span>
              <strong>{product.likesCount}</strong>
            </div>
          </div>

          {(product.measurements || product.fitNote) && (
            <div className="detail-measure">
              <Ruler size={15} strokeWidth={1.5} />
              <div>
                {product.measurements && <span>{product.measurements}</span>}
                {product.fitNote && <small>{product.fitNote}</small>}
              </div>
            </div>
          )}

          <p className="detail-desc">{product.description}</p>
          <p className="detail-grade">
            <strong>{product.condition}:</strong> {guide}
          </p>

          {product.stylingNote && (
            <p className="detail-styling">
              <strong>How to wear it:</strong> {product.stylingNote}
            </p>
          )}

          {!product.isSold && !inBag && (
            <div className="detail-opt">
              <span className="detail-opt-label">How to claim</span>
              <div className="rw__values">
                {FULFILLMENT_OPTIONS.map((opt) => (
                  <label className="rw__pill" key={opt}>
                    <input
                      type="radio"
                      name="detail-fulfillment"
                      value={opt}
                      checked={fulfillment === opt}
                      onChange={() => setFulfillment(opt)}
                    />
                    <span className="rw__pill-label">{opt}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="detail-cta-row">
            {product.isSold ? (
              <button className="btn-primary btn-full" type="button" disabled>
                Already claimed (1 of 1)
              </button>
            ) : inBag ? (
              <button
                className="btn-primary btn-full"
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBag();
                }}
              >
                <Check size={16} /> In your bag — View bag
              </button>
            ) : (
              <button
                className="btn-primary btn-full"
                type="button"
                onClick={() => onAddToBag(product.id, fulfillment)}
              >
                Add to bag — {formatPrice(product.priceCents)} <ArrowUpRight size={17} />
              </button>
            )}
            <button
              className={`detail-heart${isSaved ? " is-saved" : ""}`}
              type="button"
              aria-label={isSaved ? "Remove from saved" : "Save this piece"}
              aria-pressed={isSaved}
              onClick={() => onToggleSave(product.id)}
            >
              <Heart size={19} strokeWidth={1.5} fill={isSaved ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="detail-links">
            {!product.isSold && (
              <button
                type="button"
                onClick={() => {
                  const p = product;
                  onClose();
                  onOpenFitBuilder(p);
                }}
              >
                <Layers size={14} /> Style a fit
              </button>
            )}
            {featuredLook && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToLook(featuredLook.index);
                }}
              >
                <Sparkles size={14} /> Look {String(featuredLook.index + 1).padStart(2, "0")}
              </button>
            )}
            {product.contactEmail && !product.isSold && (
              <button type="button" onClick={emailSeller}>
                <Mail size={14} /> Email seller
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onShare(
                  `${window.location.origin}/?piece=${encodeURIComponent(product.slug)}`,
                  `${product.name} — REWORN.`,
                )
              }
            >
              <Share2 size={14} /> Share
            </button>
            <button type="button" onClick={copyCaption}>
              <Copy size={14} /> Copy caption
            </button>
          </div>

          {pairings.length > 0 && (
            <div className="detail-pairs">
              <div className="detail-pairs-head">
                <span>Pair it with</span>
                <small>Bundle discount on 2+ pieces</small>
              </div>
              <div className="detail-pairs-grid">
                {pairings.map((pair) => {
                  const pInBag = bagIds.has(pair.id);
                  return (
                    <div className="detail-pair-card" key={pair.id}>
                      <button
                        type="button"
                        className="detail-pair-img"
                        onClick={() => onOpenProduct(pair)}
                        aria-label={`View ${pair.name}`}
                      >
                        <img src={pair.imageUrl} alt={pair.name} />
                      </button>
                      <div className="detail-pair-info">
                        <button type="button" onClick={() => onOpenProduct(pair)}>
                          {pair.name}
                        </button>
                        <small>
                          {formatPrice(pair.priceCents, false)} · {pair.size}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={`rw__pair-add${pInBag ? " is-added" : ""}`}
                        aria-label={pInBag ? `In bag: ${pair.name}` : `Add ${pair.name}`}
                        onClick={() =>
                          pInBag ? onOpenBag() : onAddToBag(pair.id, "Ship it")
                        }
                      >
                        {pInBag ? <Check size={13} /> : <Plus size={13} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ---------------- Bag & Claim Dialog ---------------- */
export function BagModal({
  open,
  entries,
  products,
  settings,
  user,
  onClose,
  onRemove,
  onUpdateFulfillment,
  onClearBag,
  onOpenProduct,
  onToast,
}: {
  open: boolean;
  entries: BagEntry[];
  products: PublicProduct[];
  settings: StoreSettings;
  user?: { name: string; email: string; handle: string | null } | null;
  onClose: () => void;
  onRemove: (productId: number) => void;
  onUpdateFulfillment: (productId: number, fulfillment: FulfillmentOption) => void;
  onClearBag: () => void;
  onOpenProduct: (product: PublicProduct) => void;
  onToast: (msg: string) => void;
}) {
  const [claimOpen, setClaimOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<{
    number: string;
    totalCents: number;
    sellerEmails: string[];
    summary: string;
  } | null>(null);
  const pct = Math.round(settings.bundleDiscountRate * 100);

  useEffect(() => {
    if (!open) {
      // Clear transient checkout state when the bag modal closes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setClaimOpen(false);
      setError("");
      setSubmitted(null);
    }
  }, [open]);

  if (!open) return null;

  const byId = new Map(products.map((p) => [p.id, p]));
  const rows = entries
    .map((entry) => ({ entry, product: byId.get(entry.productId) }))
    .filter((r): r is { entry: BagEntry; product: PublicProduct } => Boolean(r.product));

  const totals = computeBagTotals(
    rows.map((r) => r.product.id),
    products,
    { rate: settings.bundleDiscountRate, min: settings.bundleMinItems },
  );

  function buildSummaryText() {
    const origin = window.location.origin;
    const parts = [
      "REWORN. — THRIFT BAG",
      "Every piece is 1 of 1. No payment has been charged online.",
      "",
      ...rows.map(
        ({ entry, product }) =>
          `• ${product.name} — Size ${product.size} · ${product.condition} · ${entry.fulfillment} · ${formatPrice(product.priceCents)}\n  ${origin}/?piece=${encodeURIComponent(product.slug)}`,
      ),
      "",
      `Subtotal: ${formatPrice(totals.subtotalCents)}`,
      ...(totals.discountCents > 0
        ? [`Mix & match bundle (${settings.bundleMinItems}+ pieces, ${pct}% off): -${formatPrice(totals.discountCents)}`]
        : []),
      `Estimated total: ${formatPrice(totals.totalCents)}`,
    ];
    return parts.join("\n");
  }

  function downloadShortlist() {
    if (!rows.length) return;
    const blob = new Blob([buildSummaryText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reworn-shortlist.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast("Shortlist downloaded.");
  }

  async function copyDmSummary() {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      onToast("Bag copied — paste into an IG or WhatsApp DM.");
    } catch {
      onToast("Copy isn't available in this browser.");
    }
  }

  async function handleClaimSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const summary = buildSummaryText();
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName: String(fd.get("buyerName") || ""),
          buyerEmail: String(fd.get("buyerEmail") || ""),
          buyerHandle: String(fd.get("buyerHandle") || ""),
          note: String(fd.get("note") || ""),
          items: rows.map(({ entry }) => entry),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send claim request.");
      setSubmitted({
        number: data.order?.number ?? `RW-${1000 + (data.order?.id ?? 0)}`,
        totalCents: data.order?.totalCents ?? 0,
        sellerEmails: data.sellerEmails || [],
        summary,
      });
      onClearBag();
      onToast("Order placed!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="ui-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        id="bag-dialog"
        className="ui-modal bag-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bag-title"
      >
        <div className="bag-heading">
          <div>
            <span className="ui-kicker">1-OF-1 SHORTLIST</span>
            <h2 id="bag-title">Your thrift bag</h2>
          </div>
          <button
            className="ui-close ui-close--inline"
            type="button"
            aria-label="Close bag"
            onClick={onClose}
          >
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>

        {submitted ? (
          <div className="bag-confirmed">
            <span className="success-badge">
              <Check size={24} strokeWidth={1.6} />
            </span>
            <h3>Order {submitted.number} placed.</h3>
            <p>
              Your order for <strong>{formatPrice(submitted.totalCents)}</strong> is now pending.
              Track its live status in <a href="/account">My account → Orders</a>. No online payment is collected.
            </p>
            <div className="bag-confirmed-actions">
              {submitted.sellerEmails.length > 0 && (
                <a
                  className="btn-primary"
                  href={`mailto:${submitted.sellerEmails.join(",")}?subject=${encodeURIComponent(
                    `Your ${settings.storeName} order ${submitted.number}`,
                  )}&body=${encodeURIComponent(submitted.summary)}`}
                >
                  <Mail size={15} /> Email seller directly
                </a>
              )}
              <button className="btn-secondary" type="button" onClick={onClose}>
                Continue browsing
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="bag-note">
              Every piece is 1 of 1 — buy a single item, or mix &amp; match{" "}
              <strong>any {settings.bundleMinItems}+ pieces</strong> from anywhere on the rack for an automatic {pct}% off.
            </p>

            {rows.length === 0 ? (
              <div className="bag-empty">
                <p>Your bag is empty. Add any single piece or styled look to start your shortlist.</p>
              </div>
            ) : (
              <>
                {totals.itemsUntilBundle > 0 && (
                  <p className="bag-perk">
                    Add {totals.itemsUntilBundle} more piece to unlock {pct}% off your whole bag.
                  </p>
                )}

                <div className="bag-list">
                  {rows.map(({ entry, product }) => (
                    <div className="bag-row" key={product.id}>
                      <button
                        className="bag-thumb"
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProduct(product);
                        }}
                      >
                        <img src={product.imageUrl} alt={product.name} />
                      </button>
                      <div className="bag-info">
                        <button
                          className="bag-name"
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(product);
                          }}
                        >
                          {product.name}
                        </button>
                        <p>
                          Size {product.size} · {product.condition} ·{" "}
                          {product.isSold ? "Sold" : formatPrice(product.priceCents)}
                        </p>
                        <select
                          className="bag-fulfill"
                          aria-label={`Claim option for ${product.name}`}
                          value={entry.fulfillment}
                          onChange={(e) =>
                            onUpdateFulfillment(product.id, e.target.value as FulfillmentOption)
                          }
                        >
                          {FULFILLMENT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        className="bag-remove"
                        type="button"
                        aria-label={`Remove ${product.name}`}
                        onClick={() => onRemove(product.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <div className="bag-totals">
                  <div className="bag-total-line">
                    <span>
                      Subtotal ({rows.length} {rows.length === 1 ? "piece" : "pieces"})
                    </span>
                    <span>{formatPrice(totals.subtotalCents)}</span>
                  </div>
                  {totals.bundleApplied && (
                    <div className="bag-total-line is-discount">
                      <span>Mix &amp; match bundle (−{pct}%)</span>
                      <span>−{formatPrice(totals.discountCents)}</span>
                    </div>
                  )}
                  <div className="bag-total-line is-grand" id="bag-total">
                    <span>Estimated total</span>
                    <strong>{formatPrice(totals.totalCents)}</strong>
                  </div>
                </div>

                {claimOpen ? (
                  <form className="claim-form" onSubmit={handleClaimSubmit}>
                    <div className="field-row">
                      <label className="field">
                        <span>Your name *</span>
                        <input
                          name="buyerName"
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          placeholder="Alex Rivera"
                          defaultValue={user?.name ?? ""}
                        />
                      </label>
                      <label className="field">
                        <span>Email *</span>
                        <input
                          name="buyerEmail"
                          type="email"
                          required
                          maxLength={254}
                          placeholder="you@example.com"
                          defaultValue={user?.email ?? ""}
                        />
                      </label>
                    </div>
                    <label className="field">
                      <span>Instagram / WhatsApp (optional)</span>
                      <input name="buyerHandle" type="text" maxLength={40} placeholder="@yourhandle" defaultValue={user?.handle ?? ""} />
                    </label>
                    <label className="field">
                      <span>Note for the seller</span>
                      <textarea
                        name="note"
                        rows={2}
                        maxLength={600}
                        placeholder="City for shipping, pickup timing, or fit questions."
                      />
                    </label>
                    {error && (
                      <p className="field-error" role="alert">
                        {error}
                      </p>
                    )}
                    <div className="claim-actions">
                      <button className="btn-primary btn-full" type="submit" disabled={busy}>
                        {busy ? (
                          <>
                            Sending request <Loader2 size={15} className="spin" />
                          </>
                        ) : (
                          <>Place order — {formatPrice(totals.totalCents)}</>
                        )}
                      </button>
                      <button
                        className="btn-ghost"
                        type="button"
                        onClick={() => setClaimOpen(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="bag-actions">
                    <button
                      className="btn-primary btn-full"
                      type="button"
                      onClick={() => setClaimOpen(true)}
                    >
                      Checkout · place order <ArrowUpRight size={16} />
                    </button>
                    <div className="bag-sub-actions">
                      <button className="btn-secondary" type="button" onClick={copyDmSummary}>
                        <MessageSquare size={14} /> Copy for DM
                      </button>
                      <button className="btn-secondary" type="button" onClick={downloadShortlist}>
                        <Download size={14} /> Download shortlist
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/* ---------------- Saved Finds Drawer ---------------- */
export function SavedDrawer({
  open,
  products,
  bagIds,
  onClose,
  onToggleSave,
  onAddToBag,
  onOpenProduct,
}: {
  open: boolean;
  products: PublicProduct[];
  bagIds: Set<number>;
  onClose: () => void;
  onToggleSave: (id: number) => void;
  onAddToBag: (id: number) => void;
  onOpenProduct: (product: PublicProduct) => void;
}) {
  if (!open) return null;
  return (
    <div
      className="ui-backdrop ui-backdrop--drawer"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="ui-drawer" role="dialog" aria-modal="true" aria-labelledby="saved-title">
        <div className="drawer-head">
          <div>
            <span className="ui-kicker">WISHLIST</span>
            <h2 id="saved-title">Saved finds ({products.length})</h2>
          </div>
          <button
            className="ui-close ui-close--inline"
            type="button"
            aria-label="Close saved finds"
            onClick={onClose}
          >
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>

        {products.length === 0 ? (
          <div className="drawer-empty">
            <Heart size={30} strokeWidth={1.25} />
            <h3>Nothing saved yet.</h3>
            <p>Tap the heart on any thrifted piece to keep a shortlist before it gets claimed.</p>
          </div>
        ) : (
          <div className="drawer-list">
            {products.map((item) => {
              const inBag = bagIds.has(item.id);
              return (
                <div className="drawer-row" key={item.id}>
                  <button
                    className="drawer-thumb"
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProduct(item);
                    }}
                  >
                    <img src={item.imageUrl} alt={item.name} />
                  </button>
                  <div className="drawer-info">
                    <span className="ui-kicker">
                      {item.category} · Size {item.size}
                    </span>
                    <button
                      className="drawer-name"
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProduct(item);
                      }}
                    >
                      {item.name}
                    </button>
                    <strong>{item.isSold ? "Sold" : formatPrice(item.priceCents)}</strong>
                    {!item.isSold && (
                      <button
                        className="drawer-add"
                        type="button"
                        disabled={inBag}
                        onClick={() => onAddToBag(item.id)}
                      >
                        {inBag ? "✓ In bag" : "+ Move to bag"}
                      </button>
                    )}
                  </div>
                  <button
                    className="bag-remove"
                    type="button"
                    aria-label={`Remove ${item.name} from saved`}
                    onClick={() => onToggleSave(item.id)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}

/* ---------------- Seller Hub / My Listings Modal ---------------- */
export function ManageModal({
  open,
  products,
  looks,
  ownedProducts,
  ownedLooks,
  onClose,
  onOpenUpload,
  onOpenFitBuilder,
  onProductUpdated,
  onProductDeleted,
  onLookDeleted,
  onViewLook,
  onToast,
}: {
  open: boolean;
  products: PublicProduct[];
  looks: PublicLook[];
  ownedProducts: OwnedRecord[];
  ownedLooks: OwnedRecord[];
  onClose: () => void;
  onOpenUpload: (tab: "piece" | "look") => void;
  onOpenFitBuilder: () => void;
  onProductUpdated: (product: PublicProduct) => void;
  onProductDeleted: (id: number) => void;
  onLookDeleted: (id: number) => void;
  onViewLook: (look: PublicLook) => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<"pieces" | "looks" | "inquiries">("pieces");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [inquiries, setInquiries] = useState<SellerInquiry[]>([]);
  const [loadingInq, setLoadingInq] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Reset the seller studio form, then fetch this seller's inquiries.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError("");
    setEditingId(null);
    if (ownedProducts.length === 0) {
      setInquiries([]);
      return;
    }
    let cancelled = false;
    setLoadingInq(true);
    fetch("/api/orders/seller", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owned: ownedProducts }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.inquiries)) setInquiries(data.inquiries);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingInq(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, ownedProducts]);

  if (!open) return null;

  const myProducts = ownedProducts
    .map((rec) => ({ rec, product: products.find((p) => p.id === rec.id) }))
    .filter((x): x is { rec: OwnedRecord; product: PublicProduct } => Boolean(x.product));

  const myLooks = ownedLooks
    .map((rec) => ({ rec, look: looks.find((l) => l.id === rec.id) }))
    .filter((x): x is { rec: OwnedRecord; look: PublicLook } => Boolean(x.look));

  async function patchProduct(
    product: PublicProduct,
    token: string,
    payload: Record<string, unknown>,
    toastMsg: string,
  ) {
    setBusyKey(`p-${product.id}`);
    setError("");
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manageToken: token, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update listing.");
      onProductUpdated(data.product);
      onToast(toastMsg);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  async function saveEdit(e: FormEvent<HTMLFormElement>, product: PublicProduct, token: string) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await patchProduct(
      product,
      token,
      {
        name: String(fd.get("name") || ""),
        price: Number(fd.get("price")),
        size: String(fd.get("size") || ""),
        condition: String(fd.get("condition") || ""),
        measurements: String(fd.get("measurements") || ""),
        fitNote: String(fd.get("fitNote") || ""),
        stylingNote: String(fd.get("stylingNote") || ""),
        description: String(fd.get("description") || ""),
      },
      "Listing updated.",
    );
    if (ok) setEditingId(null);
  }

  async function removeProduct(product: PublicProduct, token: string) {
    if (!window.confirm(`Remove "${product.name}" from the rack? This cannot be undone.`)) return;
    setBusyKey(`p-${product.id}`);
    setError("");
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manageToken: token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove listing.");
      onProductDeleted(product.id);
      onToast("Listing removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setBusyKey(null);
    }
  }

  async function removeLook(look: PublicLook, token: string) {
    if (!window.confirm(`Remove "${look.name}" from Styled Looks?`)) return;
    setBusyKey(`l-${look.id}`);
    setError("");
    try {
      const res = await fetch(`/api/looks/${look.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manageToken: token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove look.");
      onLookDeleted(look.id);
      onToast("Look removed from stage.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div
      className="ui-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="ui-modal manage-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-title"
      >
        <button className="ui-close" type="button" aria-label="Close my listings" onClick={onClose}>
          <X size={20} strokeWidth={1.5} />
        </button>

        <span className="ui-kicker">SELLER STUDIO</span>
        <h2 id="manage-title">My listings.</h2>
        <p className="manage-sub">
          Toggle single pieces onto the 3D Solo Stage, edit details, mark sold, copy captions, and
          read buyer claim requests for items uploaded from this browser.
        </p>

        <div className="upload-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pieces"}
            className={tab === "pieces" ? "is-active" : ""}
            onClick={() => setTab("pieces")}
          >
            Pieces ({myProducts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "looks"}
            className={tab === "looks" ? "is-active" : ""}
            onClick={() => setTab("looks")}
          >
            Styled looks ({myLooks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "inquiries"}
            className={tab === "inquiries" ? "is-active" : ""}
            onClick={() => setTab("inquiries")}
          >
            Claim requests ({inquiries.length})
          </button>
        </div>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}

        {tab === "pieces" &&
          (myProducts.length === 0 ? (
            <div className="manage-empty">
              <Package size={30} strokeWidth={1.25} />
              <h3>No uploaded pieces yet.</h3>
              <p>
                List a single tee, jacket, hoodie, pair of jeans, or shoes — no model or matching
                pair required.
              </p>
              <button className="btn-primary" type="button" onClick={() => onOpenUpload("piece")}>
                List a piece <ArrowUpRight size={15} />
              </button>
            </div>
          ) : (
            <div className="manage-list">
              {myProducts.map(({ rec, product }) => {
                const isBusy = busyKey === `p-${product.id}`;
                const isEditing = editingId === product.id;
                return (
                  <div className="manage-row" key={product.id}>
                    <img src={product.imageUrl} alt={product.name} />
                    <div className="manage-info">
                      {isEditing ? (
                        <form
                          className="manage-edit"
                          onSubmit={(e) => saveEdit(e, product, rec.token)}
                        >
                          <div className="field-row">
                            <input
                              name="name"
                              defaultValue={product.name}
                              required
                              minLength={3}
                              aria-label="Name"
                            />
                            <input
                              name="price"
                              type="number"
                              step="0.01"
                              min="1"
                              max="10000"
                              defaultValue={(product.priceCents / 100).toFixed(2)}
                              required
                              aria-label="Price"
                            />
                          </div>
                          <div className="field-row">
                            <input name="size" defaultValue={product.size} required aria-label="Size" />
                            <select
                              name="condition"
                              defaultValue={product.condition}
                              aria-label="Condition"
                            >
                              {CONDITIONS.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field-row">
                            <input
                              name="measurements"
                              defaultValue={product.measurements || ""}
                              placeholder="Measurements"
                              aria-label="Measurements"
                            />
                            <input
                              name="fitNote"
                              defaultValue={product.fitNote || ""}
                              placeholder="Fit note"
                              aria-label="Fit note"
                            />
                          </div>
                          <input
                            name="stylingNote"
                            defaultValue={product.stylingNote || ""}
                            placeholder="How to wear it"
                            aria-label="Styling tip"
                          />
                          <textarea
                            name="description"
                            rows={2}
                            defaultValue={product.description}
                            required
                            minLength={12}
                            aria-label="Description"
                          />
                          <div className="manage-actions">
                            <button type="submit" disabled={isBusy}>
                              <Check size={13} /> Save
                            </button>
                            <button type="button" onClick={() => setEditingId(null)}>
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <span className={`manage-status${product.isSold ? " is-sold" : ""}`}>
                            {product.isSold ? "SOLD" : "LIVE"}
                            {product.isFeatured && !product.isSold ? " · ON 3D STAGE" : ""} ·{" "}
                            {product.photoStyle.toUpperCase()} · {product.likesCount} saved
                          </span>
                          <strong>{product.name}</strong>
                          <small>
                            {formatPrice(product.priceCents)} · {product.category} · Size{" "}
                            {product.size} · {product.condition}
                          </small>
                          <div className="manage-actions">
                            {!product.isSold && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  patchProduct(
                                    product,
                                    rec.token,
                                    { isFeatured: !product.isFeatured },
                                    product.isFeatured
                                      ? "Removed from 3D Solo Stage."
                                      : "Featured on 3D Solo Stage!",
                                  )
                                }
                              >
                                <Star
                                  size={13}
                                  fill={product.isFeatured ? "currentColor" : "none"}
                                />
                                {product.isFeatured ? "On 3D stage" : "Feature on 3D"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                patchProduct(
                                  product,
                                  rec.token,
                                  { isSold: !product.isSold },
                                  product.isSold ? "Piece is live again." : "Marked as sold.",
                                )
                              }
                            >
                              {product.isSold ? <RotateCcw size={13} /> : <Check size={13} />}
                              {product.isSold ? "Relist" : "Mark sold"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingId(product.id)}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    buildSocialCaption(product, window.location.origin),
                                  );
                                  onToast("Caption copied.");
                                } catch {
                                  onToast("Copy unavailable.");
                                }
                              }}
                            >
                              <Copy size={13} /> Caption
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => removeProduct(product, rec.token)}
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

        {tab === "looks" &&
          (myLooks.length === 0 ? (
            <div className="manage-empty">
              <Sparkles size={30} strokeWidth={1.25} />
              <h3>No custom looks yet.</h3>
              <p>
                Post a try-on photo (even with just 1 piece for sale) or build a flat-lay board
                without a model.
              </p>
              <div className="rack-empty-actions">
                <button className="btn-primary" type="button" onClick={() => onOpenUpload("look")}>
                  Post a try-on <ArrowUpRight size={15} />
                </button>
                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFitBuilder();
                  }}
                >
                  <Layers size={14} /> Build flat-lay
                </button>
              </div>
            </div>
          ) : (
            <div className="manage-list">
              {myLooks.map(({ rec, look }) => (
                <div className="manage-row" key={look.id}>
                  <img src={look.imageUrl} alt={look.name} />
                  <div className="manage-info">
                    <span className="manage-status">
                      {look.lookType === "flatlay" ? "FLAT-LAY BOARD" : "TRY-ON LOOK"} ·{" "}
                      {look.pins.length} {look.pins.length === 1 ? "PIECE" : "PIECES"}
                    </span>
                    <strong>{look.name}</strong>
                    <small>{look.description}</small>
                    <div className="manage-actions">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewLook(look);
                        }}
                      >
                        <ArrowUpRight size={13} /> View on stage
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `l-${look.id}`}
                        onClick={() => removeLook(look, rec.token)}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ))}

        {tab === "inquiries" &&
          (loadingInq ? (
            <div className="manage-empty">
              <Loader2 size={22} className="spin" />
              <p>Checking incoming claim requests…</p>
            </div>
          ) : inquiries.length === 0 ? (
            <div className="manage-empty">
              <Mail size={30} strokeWidth={1.25} />
              <h3>No claim requests yet.</h3>
              <p>
                When a shopper submits a bag request containing one of your uploaded pieces, it
                appears here.
              </p>
            </div>
          ) : (
            <div className="manage-list">
              {inquiries.map((inq) => (
                <div className="inquiry-card" key={inq.id}>
                  <div className="inquiry-head">
                    <strong>
                      {inq.buyerName} {inq.buyerHandle && <span>{inq.buyerHandle}</span>}
                    </strong>
                    <span>{formatPrice(inq.totalCents)}</span>
                  </div>
                  <p className="inquiry-items">
                    {inq.items.map((i) => `${i.name} (${i.size} · ${i.fulfillment})`).join(", ")}
                  </p>
                  {inq.note && <p className="inquiry-note">&ldquo;{inq.note}&rdquo;</p>}
                  <a
                    className="inquiry-reply"
                    href={`mailto:${inq.buyerEmail}?subject=${encodeURIComponent(
                      `Your REWORN. claim request #${inq.id}`,
                    )}`}
                  >
                    <Mail size={13} /> Reply to {inq.buyerEmail}
                  </a>
                </div>
              ))}
            </div>
          ))}

        <div className="manage-foot">
          <button className="btn-primary" type="button" onClick={() => onOpenUpload("piece")}>
            + List a piece
          </button>
          <button className="btn-secondary" type="button" onClick={() => onOpenUpload("look")}>
            + Post a try-on
          </button>
          <button
            className="btn-secondary"
            type="button"
            onClick={() => {
              onClose();
              onOpenFitBuilder();
            }}
          >
            <Layers size={14} /> Fit Builder
          </button>
        </div>
      </section>
    </div>
  );
}
