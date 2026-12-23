"use client";

// Storefront shell: header, 3D stage, full rack, seller band, drops, overlays.
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Heart,
  Layers,
  Loader2,
  Menu,
  Plus,
  Search,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import FitBuilderModal from "@/components/fit-builder-modal";
import RunwayCarousel, {
  type StageJumpRequest,
  type StageMode,
} from "@/components/runway-carousel";
import {
  BagModal,
  ManageModal,
  ProductDetailModal,
  SavedDrawer,
  type OwnedRecord,
} from "@/components/store-modals";
import UploadModal, { type UploadTab } from "@/components/upload-modal";
import AuthMenu, { type MenuUser } from "@/components/auth-menu";
import {
  CATEGORIES,
  CONDITIONS,
  DROP_INTERESTS,
  FEATURED_SAMPLE_ORDER,
  FULFILLMENT_OPTIONS,
  formatPrice,
  type BagEntry,
  type FulfillmentOption,
  type PublicLook,
  type PublicProduct,
  type StoreSettings,
} from "@/lib/catalog";

type SortOption = "newest" | "popular" | "price-low" | "price-high";

type Props = {
  initialProducts: PublicProduct[];
  initialLooks: PublicLook[];
  initialSubscriberCount: number;
  initialPieceSlug: string | null;
  initialLookSlug: string | null;
  initialView: StageMode;
  initialSettings: StoreSettings;
  initialUploadTab?: UploadTab | null;
};

const SAMPLE_ORDER_MAP = new Map<string, number>(
  FEATURED_SAMPLE_ORDER.map((slug, idx) => [slug, idx]),
);

export default function Storefront({
  initialProducts,
  initialLooks,
  initialSubscriberCount,
  initialPieceSlug,
  initialLookSlug,
  initialView,
  initialSettings,
  initialUploadTab = null,
}: Props) {
  const pct = Math.round(initialSettings.bundleDiscountRate * 100);
  const [products, setProducts] = useState<PublicProduct[]>(initialProducts);
  const [looks, setLooks] = useState<PublicLook[]>(initialLooks);
  const [subscriberCount, setSubscriberCount] = useState(initialSubscriberCount);
  const [stageMode, setStageMode] = useState<StageMode>(
    initialLookSlug ? "looks" : initialView,
  );

  const initialStageIndex = useMemo(() => {
    if (!initialLookSlug) return 0;
    const idx = initialLooks.findIndex((l) => l.slug === initialLookSlug);
    return idx >= 0 ? idx : 0;
  }, [initialLooks, initialLookSlug]);

  const [jumpRequest, setJumpRequest] = useState<StageJumpRequest | null>(null);

  // Featured solo pieces for the 3D single-piece stage (user uploads first, then curated mix).
  const featuredPieces = useMemo(() => {
    const userFeatured = products
      .filter((p) => !p.isSample && p.isFeatured && !p.isSold)
      .sort((a, b) => b.id - a.id);
    const sampleFeatured = products
      .filter((p) => p.isSample && p.isFeatured && !p.isSold)
      .sort(
        (a, b) =>
          (SAMPLE_ORDER_MAP.get(a.slug) ?? 99) - (SAMPLE_ORDER_MAP.get(b.slug) ?? 99),
      );
    const combined = [...userFeatured, ...sampleFeatured].slice(0, 10);
    if (combined.length > 0) return combined;
    return products.filter((p) => !p.isSold).slice(0, 6);
  }, [products]);

  // Rack filter state
  const [category, setCategory] = useState<string>("All");
  const [condition, setCondition] = useState<string>("All");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOption>("newest");
  const [visibleCount, setVisibleCount] = useState(12);

  // Overlays
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    if (!initialPieceSlug) return null;
    return initialProducts.find((p) => p.slug === initialPieceSlug)?.id ?? null;
  });
  const [uploadState, setUploadState] = useState<{ open: boolean; tab: UploadTab }>({
    open: false,
    tab: "piece",
  });
  const [fitState, setFitState] = useState<{ open: boolean; seed: PublicProduct | null }>({
    open: false,
    seed: null,
  });
  const [bagOpen, setBagOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Persisted client state
  const [bag, setBag] = useState<BagEntry[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [ownedProducts, setOwnedProducts] = useState<OwnedRecord[]>([]);
  const [ownedLooks, setOwnedLooks] = useState<OwnedRecord[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [user, setUser] = useState<MenuUser>(null);
  const [authReady, setAuthReady] = useState(false);

  // Drop alert state
  const [interest, setInterest] = useState<string>("All drops");
  const [subState, setSubState] = useState<"idle" | "loading" | "success">("idle");
  const [subError, setSubError] = useState("");

  // Toast
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2800);
  }, []);

  useEffect(() => {
    try {
      const rawBag = JSON.parse(localStorage.getItem("reworn.bag.v2") || "[]");
      if (Array.isArray(rawBag)) {
        const validIds = new Set(initialProducts.filter((p) => !p.isSold).map((p) => p.id));
        const seen = new Set<number>();
        const cleaned: BagEntry[] = [];
        for (const item of rawBag) {
          const id = Number(item?.productId);
          if (!Number.isInteger(id) || !validIds.has(id) || seen.has(id)) continue;
          seen.add(id);
          const f = String(item?.fulfillment || "Ship it");
          cleaned.push({
            productId: id,
            fulfillment: (FULFILLMENT_OPTIONS as readonly string[]).includes(f)
              ? (f as FulfillmentOption)
              : "Ship it",
          });
        }
        // LocalStorage is an external store; hydrate client state from it on mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setBag(cleaned.slice(0, 40));
      }

      const rawSaved = JSON.parse(localStorage.getItem("reworn.saved.v2") || "[]");
      if (Array.isArray(rawSaved)) {
        setSavedIds(rawSaved.filter((v): v is number => Number.isInteger(v)));
      }

      const rawOwned = JSON.parse(
        localStorage.getItem("reworn.owned.v2") || localStorage.getItem("reworn.owned") || "[]",
      );
      if (Array.isArray(rawOwned)) {
        setOwnedProducts(
          rawOwned.filter(
            (v): v is OwnedRecord =>
              Boolean(v) && Number.isInteger(v.id) && typeof v.token === "string",
          ),
        );
      }

      const rawOwnedLooks = JSON.parse(localStorage.getItem("reworn.ownedLooks.v1") || "[]");
      if (Array.isArray(rawOwnedLooks)) {
        setOwnedLooks(
          rawOwnedLooks.filter(
            (v): v is OwnedRecord =>
              Boolean(v) && Number.isInteger(v.id) && typeof v.token === "string",
          ),
        );
      }
    } catch {
      // Ignore malformed storage.
    }
    setStorageReady(true);
  }, [initialProducts]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem("reworn.bag.v2", JSON.stringify(bag));
    } catch {}
  }, [bag, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem("reworn.saved.v2", JSON.stringify(savedIds));
    } catch {}
  }, [savedIds, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem("reworn.owned.v2", JSON.stringify(ownedProducts));
    } catch {}
  }, [ownedProducts, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem("reworn.ownedLooks.v1", JSON.stringify(ownedLooks));
    } catch {}
  }, [ownedLooks, storageReady]);

  // Session + server-synced bag/saved (guests keep localStorage).
  useEffect(() => {
    if (!storageReady) return;
    let cancelled = false;
    (async () => {
      try {
        const me = await fetch("/api/auth/me").then((r) => r.json());
        if (cancelled) return;
        const u: MenuUser = me.user ?? null;
        setUser(u);
        setAuthReady(true);
        if (!u) return;
        const localBag: BagEntry[] = JSON.parse(localStorage.getItem("reworn.bag.v2") || "[]");
        const localSaved: number[] = JSON.parse(localStorage.getItem("reworn.saved.v2") || "[]");
        const [serverCart, serverSaved] = await Promise.all([
          fetch("/api/cart").then((r) => r.json()),
          fetch("/api/saved").then((r) => r.json()),
        ]);
        const serverIds = new Set<number>((serverCart.items ?? []).map((i: { productId: number }) => i.productId));
        for (const entry of localBag) {
          if (!serverIds.has(entry.productId)) {
            await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry) }).catch(() => {});
          }
        }
        const savedSet = new Set<number>(serverSaved.ids ?? []);
        for (const id of localSaved) {
          if (!savedSet.has(id)) {
            await fetch("/api/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: id }) }).catch(() => {});
          }
        }
        const [cart2, saved2] = await Promise.all([
          fetch("/api/cart").then((r) => r.json()),
          fetch("/api/saved").then((r) => r.json()),
        ]);
        if (cancelled) return;
        setBag((cart2.items ?? []).map((i: { productId: number; fulfillment: string }) => ({ productId: i.productId, fulfillment: i.fulfillment as BagEntry["fulfillment"] })));
        setSavedIds(saved2.ids ?? []);
      } catch {
        // Stay in guest mode on any failure.
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [storageReady]);

  const anyOverlay =
    selectedId !== null ||
    uploadState.open ||
    fitState.open ||
    bagOpen ||
    savedOpen ||
    manageOpen;

  useEffect(() => {
    if (!anyOverlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyOverlay]);

  const setPieceParam = useCallback((slug: string | null) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("piece", slug);
    else url.searchParams.delete("piece");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const closeProduct = useCallback(() => {
    setSelectedId(null);
    setPieceParam(null);
  }, [setPieceParam]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (uploadState.open) setUploadState((s) => ({ ...s, open: false }));
      else if (fitState.open) setFitState({ open: false, seed: null });
      else if (bagOpen) setBagOpen(false);
      else if (manageOpen) setManageOpen(false);
      else if (savedOpen) setSavedOpen(false);
      else if (selectedId !== null) closeProduct();
      else setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [uploadState.open, fitState.open, bagOpen, manageOpen, savedOpen, selectedId, closeProduct]);

  const bagIds = useMemo(() => new Set(bag.map((b) => b.productId)), [bag]);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const lookByProductId = useMemo(() => {
    const map = new Map<number, { look: PublicLook; index: number }>();
    looks.forEach((look, index) => {
      look.pins.forEach((pin) => {
        if (!map.has(pin.productId)) map.set(pin.productId, { look, index });
      });
    });
    return map;
  }, [looks]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: products.length };
    for (const p of products) counts[p.category] = (counts[p.category] || 0) + 1;
    return counts;
  }, [products]);

  const availableCount = useMemo(
    () => products.filter((p) => !p.isSold).length,
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => category === "All" || p.category === category)
      .filter((p) => condition === "All" || p.condition === condition)
      .filter((p) => !availableOnly || !p.isSold)
      .filter(
        (p) =>
          !q ||
          `${p.name} ${p.category} ${p.size} ${p.condition} ${p.era ?? ""} ${p.brand ?? ""} ${p.photoStyle} ${p.description}`
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => {
        if (sort === "price-low") return a.priceCents - b.priceCents;
        if (sort === "price-high") return b.priceCents - a.priceCents;
        if (sort === "popular") return b.likesCount - a.likesCount || b.id - a.id;
        if (a.isSample !== b.isSample) return a.isSample ? 1 : -1;
        return b.id - a.id;
      });
  }, [products, category, condition, availableOnly, query, sort]);

  const selectedProduct = useMemo(
    () => (selectedId !== null ? products.find((p) => p.id === selectedId) ?? null : null),
    [products, selectedId],
  );

  const savedProducts = useMemo(
    () => products.filter((p) => savedSet.has(p.id)),
    [products, savedSet],
  );

  const validBag = useMemo(() => {
    const ids = new Set(products.filter((p) => !p.isSold).map((p) => p.id));
    return bag.filter((entry) => ids.has(entry.productId));
  }, [bag, products]);

  const openProduct = useCallback(
    (product: PublicProduct) => {
      setSelectedId(product.id);
      setPieceParam(product.slug);
    },
    [setPieceParam],
  );

  /** Ensures the shopper has an account before they can publish a listing or look. */
  const requireAccount = useCallback(
    async (next: string) => {
      if (!authReady) {
        try {
          const me = await fetch("/api/auth/me").then((r) => r.json());
          const u: MenuUser = me.user ?? null;
          setUser(u);
          setAuthReady(true);
          if (u) return true;
        } catch {
          // Treat as guest.
        }
      } else if (user) {
        return true;
      }
      showToast("Create an account or sign in to list a piece or style look.");
      window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      return false;
    },
    [authReady, user, showToast],
  );

  const openUpload = useCallback(
    async (tab: UploadTab = "piece") => {
      if (!(await requireAccount(`/?upload=${tab}`))) return;
      setMobileNavOpen(false);
      setManageOpen(false);
      setSavedOpen(false);
      setBagOpen(false);
      setFitState({ open: false, seed: null });
      closeProduct();
      setUploadState({ open: true, tab });
    },
    [closeProduct, requireAccount],
  );

  // After signing in via ?upload=..., open the requested upload dialog.
  useEffect(() => {
    if (!initialUploadTab || !authReady || !user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUploadState({ open: true, tab: initialUploadTab });
  }, [initialUploadTab, authReady, user]);

  const openFitBuilder = useCallback(
    async (seed?: PublicProduct) => {
      if (!(await requireAccount("/?upload=look"))) return;
      setMobileNavOpen(false);
      setManageOpen(false);
      setSavedOpen(false);
      setBagOpen(false);
      setUploadState((s) => ({ ...s, open: false }));
      closeProduct();
      setFitState({ open: true, seed: seed ?? null });
    },
    [closeProduct, requireAccount],
  );

  const addItemsToBag = useCallback(
    (items: { productId: number; fulfillment: FulfillmentOption }[]) => {
      const newItems = items.filter((i) => !bagIds.has(i.productId));
      const fresh = newItems.length;
      if (fresh === 0) return;
      if (user) {
        for (const item of newItems) {
          fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) }).catch(() => {});
        }
      }
      const newTotal = bagIds.size + fresh;
      setBag((prev) => {
        const existing = new Set(prev.map((e) => e.productId));
        const next = [...prev];
        for (const item of items) {
          if (!existing.has(item.productId) && next.length < 40) {
            existing.add(item.productId);
            next.push(item);
          }
        }
        return next;
      });
      if (fresh > 1) {
        showToast(`Added ${fresh} pieces · ${pct}% mix & match applied`);
      } else if (newTotal === 2) {
        showToast(`Added to bag · ${pct}% off unlocked!`);
      } else {
        showToast("Piece saved to your bag");
      }
    },
    [bagIds, showToast, user, pct],
  );

  const toggleSave = useCallback(
    (id: number) => {
      const wasSaved = savedSet.has(id);
      const delta = wasSaved ? -1 : 1;
      setSavedIds((prev) => (wasSaved ? prev.filter((x) => x !== id) : [...prev, id]));
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, likesCount: Math.max(0, p.likesCount + delta) } : p,
        ),
      );
      if (!wasSaved) showToast("Saved to your wishlist");
      const endpoint = user ? "/api/saved" : `/api/products/${id}/like`;
      const payload = user ? { productId: id } : { delta };
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && typeof data.likesCount === "number") {
            setProducts((prev) =>
              prev.map((p) => (p.id === id ? { ...p, likesCount: data.likesCount } : p)),
            );
          }
        })
        .catch(() => {});
    },
    [savedSet, showToast, user],
  );

  const shareUrl = useCallback(
    async (url: string, title: string) => {
      try {
        if (navigator.share) {
          await navigator.share({ title, url });
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link copied — share the find!");
      } catch {
        showToast("Sharing isn't available in this browser.");
      }
    },
    [showToast],
  );

  const jumpToStage = useCallback((mode: StageMode, index: number) => {
    setMobileNavOpen(false);
    setStageMode(mode);
    document.getElementById("top")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setJumpRequest((prev) => ({ mode, index, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  function scrollToSection(id: string) {
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubscribe(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubError("");
    setSubState("loading");
    const email = String(new FormData(e.currentTarget).get("email") || "");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, interest }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not sign you up.");
      if (typeof data.subscriberCount === "number") setSubscriberCount(data.subscriberCount);
      setSubState("success");
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Please try again.");
      setSubState("idle");
    }
  }

  const ownedCount =
    ownedProducts.filter((o) => products.some((p) => p.id === o.id)).length +
    ownedLooks.filter((o) => looks.some((l) => l.id === o.id)).length;

  return (
    <div id="top" className="page-shell">
      {/* Minimal 88px editorial header */}
      <header className="site-header site-header-group">
        <a
          href="#top"
          className="brand"
          aria-label="REWORN. home"
          onClick={() => setMobileNavOpen(false)}
        >
          <span className="brand-word">
            {initialSettings.storeName.replace(/\.$/, "")}
            {initialSettings.storeName.endsWith(".") && <span className="brand-dot">.</span>}
          </span>
        </a>

        <nav className={`site-nav${mobileNavOpen ? " is-open" : ""}`} aria-label="Main navigation">
          <a
            href="#runway"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("top");
            }}
          >
            Stage
          </a>
          <a
            href="#rack"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("rack");
            }}
          >
            Shop all
          </a>
          <button type="button" className="nav-btn" onClick={() => openFitBuilder()}>
            Style a fit
          </button>
          <a
            href="#drops"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("drops");
            }}
          >
            Drops
          </a>
          <button
            type="button"
            className="nav-btn"
            onClick={() => {
              setMobileNavOpen(false);
              setManageOpen(true);
            }}
          >
            My listings{ownedCount > 0 ? ` (${ownedCount})` : ""}
          </button>
          <button
            type="button"
            className="nav-btn nav-btn--mobile-only"
            onClick={() => openUpload("look")}
          >
            Add a style look
          </button>
        </nav>

        <div className="header-actions">
          <AuthMenu user={user} onSignedOut={() => setUser(null)} />
          <button
            type="button"
            className="header-look"
            onClick={() => openUpload("look")}
            aria-label="Add a style look"
          >
            <Sparkles size={14} strokeWidth={1.7} />
            <span>Style looks</span>
          </button>
          <button
            type="button"
            className="header-sell"
            onClick={() => openUpload("piece")}
            aria-label="List a thrifted piece"
          >
            <Plus size={14} strokeWidth={1.8} />
            <span>List a piece</span>
          </button>

          <button
            type="button"
            className="header-icon-btn"
            aria-label={`Saved finds, ${savedProducts.length}`}
            onClick={() => setSavedOpen(true)}
          >
            <Heart size={20} strokeWidth={1.35} />
            {savedProducts.length > 0 && (
              <span className="header-num">{savedProducts.length}</span>
            )}
          </button>

          <button
            id="open-bag"
            type="button"
            className="header-icon-btn"
            aria-label={`Open bag, ${validBag.length} items`}
            onClick={() => setBagOpen(true)}
          >
            <svg
              width="21"
              height="23"
              viewBox="0 0 24 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <path d="M4 8h16l1 16H3L4 8zM8 8V6a4 4 0 0 1 8 0v2" />
            </svg>
            <span className="header-num" data-cart-count="">
              {validBag.length}
            </span>
          </button>

          <button
            type="button"
            className="header-menu-btn"
            aria-label={mobileNavOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            {mobileNavOpen ? (
              <X size={21} strokeWidth={1.5} />
            ) : (
              <Menu size={21} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </header>

      <main>
        {/* 1. Dual-Mode 3D Thrift Stage (Solo Pieces | Styled Looks) */}
        <RunwayCarousel
          mode={stageMode}
          onModeChange={setStageMode}
          featuredPieces={featuredPieces}
          looks={looks}
          products={products}
          bagIds={bagIds}
          savedIds={savedSet}
          pausedByOverlay={anyOverlay}
          initialIndex={initialStageIndex}
          jumpRequest={jumpRequest}
          settings={initialSettings}
          onAddToBag={addItemsToBag}
          onToggleSave={toggleSave}
          onOpenProduct={openProduct}
          onOpenFitBuilder={openFitBuilder}
          onShareLook={(look) =>
            shareUrl(
              `${window.location.origin}/?look=${encodeURIComponent(look.slug)}`,
              `${look.name} — REWORN.`,
            )
          }
          onShareProduct={(product) =>
            shareUrl(
              `${window.location.origin}/?piece=${encodeURIComponent(product.slug)}`,
              `${product.name} — REWORN.`,
            )
          }
          onOpenBag={() => setBagOpen(true)}
        />

        {/* 2. Quiet hairline value strip */}
        <section className="pillars" aria-label="How REWORN. works">
          <div className="pillars-grid">
            <div className="pillar">
              <span>01</span>
              <div>
                <strong>Single pieces, 1 of 1</strong>
                <p>Just a tee, hoodie, or jeans — no matching pair needed.</p>
              </div>
            </div>
            <div className="pillar">
              <span>02</span>
              <div>
                <strong>Measured by hand</strong>
                <p>Real pit-to-pit, waist &amp; honest wear notes.</p>
              </div>
            </div>
            <div className="pillar">
              <span>03</span>
              <div>
                <strong>Mix &amp; match, save {pct}%</strong>
                <p>Auto-applied on any 2+ pieces across the shop.</p>
              </div>
            </div>
            <div className="pillar">
              <span>04</span>
              <div>
                <strong>No model required</strong>
                <p>Upload flat-lays, hangers, try-ons, or fit boards.</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. The Full Rack — live PostgreSQL catalog */}
        <section id="rack" className="rack" aria-labelledby="rack-title">
          <div className="rack-inner">
            <div className="rack-head">
              <div>
                <span className="ui-kicker">THE ARCHIVE · EVERY PIECE SOLD SOLO</span>
                <h2 id="rack-title">The Full Rack.</h2>
                <p>
                  Browse individual thrifted tees, jackets, hoodies, jeans, shoes, knitwear, and
                  accessories. Grab one piece or mix any {initialSettings.bundleMinItems}+ for {pct}% off.
                </p>
              </div>
              <div className="rack-head-actions">
                <span className="rack-count">
                  {availableCount} available / {products.length} total
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openFitBuilder()}
                >
                  <Layers size={14} /> Style a fit
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => openUpload("piece")}
                >
                  <Plus size={15} /> Upload a piece
                </button>
              </div>
            </div>

            <div className="rack-cats" role="group" aria-label="Filter by category">
              {["All", ...CATEGORIES].map((cat) => {
                const count = categoryCounts[cat] || 0;
                if (cat === "Other" && count === 0 && category !== "Other") return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`rack-cat${category === cat ? " is-active" : ""}`}
                    aria-pressed={category === cat}
                    onClick={() => {
                      setCategory(cat);
                      setVisibleCount(12);
                    }}
                  >
                    {cat}
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="rack-controls">
              <label className="rack-search">
                <Search size={15} strokeWidth={1.6} />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(12);
                  }}
                  placeholder="Search tees, hoodie, jeans, 1990s, size L…"
                  aria-label="Search thrifted pieces"
                />
              </label>

              <div className="rack-filters">
                <label className="rack-select">
                  <span className="rw__sr">Filter by condition</span>
                  <select
                    value={condition}
                    onChange={(e) => {
                      setCondition(e.target.value);
                      setVisibleCount(12);
                    }}
                  >
                    <option value="All">All conditions</option>
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </label>

                <button
                  type="button"
                  className={`rack-toggle${availableOnly ? " is-on" : ""}`}
                  aria-pressed={availableOnly}
                  onClick={() => {
                    setAvailableOnly((v) => !v);
                    setVisibleCount(availableOnly ? products.length : 12);
                  }}
                >
                  Available only ({availableCount})
                </button>

                <label className="rack-select">
                  <span className="rw__sr">Sort pieces</span>
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortOption)}
                  >
                    <option value="newest">Newest first</option>
                    <option value="popular">Most saved</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </label>
              </div>
            </div>

            {products.length > availableCount && (
              <p className="rack-availability-note" role="status">
                {availableOnly
                  ? `Showing available pieces only · ${products.length - availableCount} sold ${
                      products.length - availableCount === 1 ? "piece" : "pieces"
                    } hidden.`
                  : `Showing all ${filteredProducts.length} matching pieces, including ${
                      products.length - availableCount
                    } sold.`}
                <button
                  type="button"
                  onClick={() => {
                    setAvailableOnly((v) => !v);
                    setVisibleCount(availableOnly ? products.length : 12);
                  }}
                >
                  {availableOnly ? "Include sold" : "Available only"}
                </button>
              </p>
            )}

            {filteredProducts.length === 0 ? (
              <div className="rack-empty">
                <Search size={28} strokeWidth={1.25} />
                <h3>No pieces match those filters.</h3>
                <p>Clear your filters or upload a new piece in this category.</p>
                <div className="rack-empty-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setCategory("All");
                      setCondition("All");
                      setAvailableOnly(false);
                      setQuery("");
                    }}
                  >
                    Reset filters
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => openUpload("piece")}
                  >
                    List a piece
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rack-grid">
                  {filteredProducts.slice(0, visibleCount).map((item) => {
                    const isSaved = savedSet.has(item.id);
                    const inBag = bagIds.has(item.id);
                    const featured = lookByProductId.get(item.id);
                    const badge = item.isSold
                      ? "SOLD"
                      : !item.isSample
                        ? "JUST LISTED"
                        : item.tag
                          ? item.tag.toUpperCase()
                          : null;

                    return (
                      <article
                        key={item.id}
                        className={`card${item.isSold ? " is-sold" : ""}`}
                      >
                        <div className="card-media">
                          <button
                            type="button"
                            className="card-img-btn"
                            aria-label={`View ${item.name}`}
                            onClick={() => openProduct(item)}
                          >
                            <img src={item.imageUrl} alt={item.name} loading="lazy" />
                          </button>

                          {badge && (
                            <span
                              className={`card-badge${
                                badge === "JUST LISTED" ? " is-fresh" : ""
                              }${badge === "SOLD" ? " is-sold" : ""}`}
                            >
                              {badge}
                            </span>
                          )}

                          <button
                            type="button"
                            className={`card-save${isSaved ? " is-saved" : ""}`}
                            aria-label={isSaved ? `Unsave ${item.name}` : `Save ${item.name}`}
                            aria-pressed={isSaved}
                            onClick={() => toggleSave(item.id)}
                          >
                            <Heart
                              size={15}
                              strokeWidth={1.6}
                              fill={isSaved ? "currentColor" : "none"}
                            />
                            {item.likesCount > 0 && <span>{item.likesCount}</span>}
                          </button>

                          {!item.isSold && (
                            <button
                              type="button"
                              className={`card-quick${inBag ? " is-added" : ""}`}
                              onClick={() =>
                                inBag
                                  ? setBagOpen(true)
                                  : addItemsToBag([
                                      { productId: item.id, fulfillment: "Ship it" },
                                    ])
                              }
                            >
                              {inBag ? (
                                <>
                                  <span>In your bag</span>
                                  <Check size={15} />
                                </>
                              ) : (
                                <>
                                  <span>Quick add to bag</span>
                                  <Plus size={15} />
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="card-meta">
                          <span>
                            {item.category}
                            {item.era ? ` · ${item.era}` : ""} · {item.condition}
                          </span>
                          {featured ? (
                            <button
                              type="button"
                              className="card-look-link"
                              onClick={() => jumpToStage("looks", featured.index)}
                            >
                              Look {String(featured.index + 1).padStart(2, "0")} ↗
                            </button>
                          ) : !item.isSold ? (
                            <button
                              type="button"
                              className="card-look-link is-muted"
                              onClick={() => openFitBuilder(item)}
                            >
                              Style ↗
                            </button>
                          ) : null}
                        </div>

                        <div className="card-title-row">
                          <button type="button" onClick={() => openProduct(item)}>
                            {item.name}
                          </button>
                          <strong>
                            {item.isSold ? "Sold" : formatPrice(item.priceCents, false)}
                          </strong>
                        </div>

                        <p className="card-size">
                          Size {item.size}
                          {item.measurements
                            ? ` · ${item.measurements.split("·")[0].trim()}`
                            : ""}
                        </p>
                      </article>
                    );
                  })}
                </div>

                {visibleCount < filteredProducts.length && (
                  <div className="rack-more">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setVisibleCount(filteredProducts.length)}
                    >
                      Show all {filteredProducts.length} pieces <ArrowRight size={15} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* 4. Practical "No model, no matching pair" Seller Guide Band */}
        <section id="sell" className="studio-band" aria-labelledby="studio-title">
          <div className="studio-grid">
            <div className="studio-photo">
              <img
                src="/images/story-rack.jpg"
                alt="Curated rack of thrifted jackets, coats, and vintage shoes"
                loading="lazy"
              />
            </div>
            <div className="studio-copy">
              <span className="ui-kicker">BUILT FOR REAL THRIFTING</span>
              <h2 id="studio-title">No model? No pair? Still looks like a drop.</h2>
              <p>
                Real thrift hauls are random — one great hoodie, one pair of jeans, one vintage
                tee. Here are three easy ways to showcase your finds without a studio shoot.
              </p>

              <ol className="studio-steps">
                <li>
                  <span>01</span>
                  <div>
                    <strong>Flat-lay or hanger (no model)</strong>
                    <p>
                      Shoot a single piece on a plain sheet or wall in daylight. Use 1-click
                      background cleanup to float it right on the 3D Solo Stage.
                    </p>
                  </div>
                </li>
                <li>
                  <span>02</span>
                  <div>
                    <strong>Try-on with your own basics</strong>
                    <p>
                      Wear the one thrifted item with your own plain tee or jeans. Pin only what is
                      for sale and mark the rest as model&apos;s own.
                    </p>
                  </div>
                </li>
                <li>
                  <span>03</span>
                  <div>
                    <strong>Mix &amp; match flat-lay boards</strong>
                    <p>
                      Pair any 1–4 unpaired finds in the Fit Builder, download a 4:5 Instagram card,
                      or publish it straight to Styled Looks.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="studio-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => openUpload("piece")}
                >
                  List a single piece <ArrowUpRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openUpload("look")}
                >
                  <Sparkles size={14} /> Add a style look
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openFitBuilder()}
                >
                  <Layers size={14} /> Open Fit Builder
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Drop Alerts */}
        <section id="drops" className="drops" aria-labelledby="drops-title">
          <div className="drops-inner">
            <div className="drops-copy">
              <span className="drops-kicker">WEEKLY DROP LIST · EARLY ACCESS</span>
              <h2 id="drops-title">First dibs before the rack goes public.</h2>
              <p>
                Because every thrifted piece is 1 of 1, the best finds move in minutes. Pick what
                you hunt for and get notified on drop day.
              </p>
            </div>

            <div className="drops-form-col">
              <div className="drops-pills" role="group" aria-label="Favorite drop category">
                {DROP_INTERESTS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`drops-pill${interest === opt ? " is-active" : ""}`}
                    aria-pressed={interest === opt}
                    onClick={() => setInterest(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              {subState === "success" ? (
                <div className="drops-success" role="status">
                  <Check size={18} />
                  <span>
                    You&apos;re on the list for <strong>{interest}</strong>. See you at the next
                    drop.
                  </span>
                </div>
              ) : (
                <form className="drops-form" onSubmit={handleSubscribe}>
                  <label htmlFor="drop-email" className="rw__sr">
                    Email address
                  </label>
                  <input
                    id="drop-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    placeholder="Enter your email address"
                    suppressHydrationWarning
                  />
                  <button
                    type="submit"
                    disabled={subState === "loading"}
                    aria-label="Join drop list"
                    suppressHydrationWarning
                  >
                    {subState === "loading" ? (
                      <Loader2 size={18} className="spin" />
                    ) : (
                      <>
                        <span>Notify me</span>
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </form>
              )}

              {subError && (
                <p className="drops-error" role="alert">
                  {subError}
                </p>
              )}

              <p className="drops-meta">
                {subscriberCount > 0
                  ? `${subscriberCount} ${
                      subscriberCount === 1 ? "collector" : "collectors"
                    } on the list · `
                  : ""}
                Drop alerts only. No spam, ever.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-top">
            <div>
              <a href="#top" className="brand-word footer-brand">
                {initialSettings.storeName.replace(/\.$/, "")}
                {initialSettings.storeName.endsWith(".") && <span className="brand-dot">.</span>}
              </a>
              <p className="footer-tag">{initialSettings.tagline}</p>
            </div>
            <div className="footer-cols">
              <div>
                <span>SHOP</span>
                <button type="button" onClick={() => jumpToStage("pieces", 0)}>
                  Solo pieces
                </button>
                <button type="button" onClick={() => jumpToStage("looks", 0)}>
                  Styled looks
                </button>
                <button type="button" onClick={() => scrollToSection("rack")}>
                  The Full Rack
                </button>
                <button type="button" onClick={() => openFitBuilder()}>
                  Style a fit
                </button>
              </div>
              <div>
                <span>SELL &amp; GROW</span>
                <button type="button" onClick={() => openUpload("piece")}>
                  List a piece
                </button>
                <button type="button" onClick={() => openUpload("look")}>
                  Add a style look
                </button>
                <button type="button" onClick={() => setManageOpen(true)}>
                  My listings
                </button>
                <button type="button" onClick={() => scrollToSection("drops")}>
                  Drop alerts
                </button>
              </div>
            </div>
          </div>

          <div className="footer-bottom">
            <span>
              © {new Date().getFullYear()} REWORN. Curated sample pieces shown alongside live
              uploads.
            </span>
            <div className="footer-bottom-actions">
              <button
                type="button"
                onClick={() =>
                  shareUrl(window.location.origin, "REWORN. — Curated Thrift & Vintage Archive")
                }
              >
                <Share2 size={13} /> Share shop
              </button>
              <a href="#top">Back to top ↑</a>
            </div>
          </div>
        </div>
      </footer>

      {/* Overlays */}
      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        featuredLook={selectedProduct ? lookByProductId.get(selectedProduct.id) ?? null : null}
        isSaved={selectedProduct ? savedSet.has(selectedProduct.id) : false}
        bagIds={bagIds}
        onClose={closeProduct}
        onToggleSave={toggleSave}
        onAddToBag={(productId, fulfillment) => addItemsToBag([{ productId, fulfillment }])}
        onOpenBag={() => setBagOpen(true)}
        onOpenProduct={openProduct}
        onOpenFitBuilder={(seed) => openFitBuilder(seed)}
        onJumpToLook={(idx) => jumpToStage("looks", idx)}
        onShare={shareUrl}
        onToast={showToast}
      />

      <FitBuilderModal
        open={fitState.open}
        seedProduct={fitState.seed}
        products={products}
        bagIds={bagIds}
        settings={initialSettings}
        onClose={() => setFitState({ open: false, seed: null })}
        onAddToBag={addItemsToBag}
        onLookCreated={(look, token) => {
          setLooks((prev) => [...prev, look]);
          setOwnedLooks((prev) => [{ id: look.id, token }, ...prev]);
          showToast(`"${look.name}" published to Styled Looks!`);
        }}
        onViewLook={(look) => {
          const idx = looks.findIndex((l) => l.id === look.id);
          jumpToStage("looks", idx >= 0 ? idx : looks.length);
        }}
        onToast={showToast}
      />

      <UploadModal
        open={uploadState.open}
        initialTab={uploadState.tab}
        products={products}
        maxImageMb={initialSettings.maxImageMb}
        onClose={() => setUploadState((s) => ({ ...s, open: false }))}
        onProductCreated={(product, token) => {
          setProducts((prev) => [product, ...prev]);
          setOwnedProducts((prev) => [{ id: product.id, token }, ...prev]);
          setCategory("All");
          setCondition("All");
          setQuery("");
          setSort("newest");
          showToast(
            product.isFeatured
              ? "Published to the 3D Solo Stage & Full Rack!"
              : "Piece published to The Full Rack!",
          );
        }}
        onLookCreated={(look, token) => {
          setLooks((prev) => [...prev, look]);
          setOwnedLooks((prev) => [{ id: look.id, token }, ...prev]);
          showToast(`"${look.name}" added to Styled Looks!`);
        }}
        onViewProduct={(product) => {
          scrollToSection("rack");
          openProduct(product);
        }}
        onViewPieceOnStage={(product) => {
          const idx = featuredPieces.findIndex((p) => p.id === product.id);
          jumpToStage("pieces", idx >= 0 ? idx : 0);
        }}
        onViewLook={(look) => {
          const idx = looks.findIndex((l) => l.id === look.id);
          jumpToStage("looks", idx >= 0 ? idx : looks.length);
        }}
        onOpenFitBuilder={(seed) => openFitBuilder(seed)}
        onToast={showToast}
        signedInEmail={user?.email ?? null}
      />

      <BagModal
        open={bagOpen}
        entries={validBag}
        products={products}
        settings={initialSettings}
        user={user}
        onClose={() => setBagOpen(false)}
        onRemove={(productId) => {
          setBag((prev) => prev.filter((e) => e.productId !== productId));
          if (user) fetch(`/api/cart?productId=${productId}`, { method: "DELETE" }).catch(() => {});
        }}
        onUpdateFulfillment={(productId, fulfillment) => {
          setBag((prev) =>
            prev.map((e) => (e.productId === productId ? { ...e, fulfillment } : e)),
          );
          if (user) fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, fulfillment }) }).catch(() => {});
        }}
        onClearBag={() => { setBag([]); if (user) fetch("/api/cart", { method: "DELETE" }).catch(() => {}); }}
        onOpenProduct={openProduct}
        onToast={showToast}
      />

      <SavedDrawer
        open={savedOpen}
        products={savedProducts}
        bagIds={bagIds}
        onClose={() => setSavedOpen(false)}
        onToggleSave={toggleSave}
        onAddToBag={(id) => addItemsToBag([{ productId: id, fulfillment: "Ship it" }])}
        onOpenProduct={openProduct}
      />

      <ManageModal
        open={manageOpen}
        products={products}
        looks={looks}
        ownedProducts={ownedProducts}
        ownedLooks={ownedLooks}
        onClose={() => setManageOpen(false)}
        onOpenUpload={openUpload}
        onOpenFitBuilder={() => openFitBuilder()}
        onProductUpdated={(updated) => {
          setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          if (updated.isSold) {
            setBag((prev) => prev.filter((e) => e.productId !== updated.id));
          }
        }}
        onProductDeleted={(id) => {
          setProducts((prev) => prev.filter((p) => p.id !== id));
          setOwnedProducts((prev) => prev.filter((o) => o.id !== id));
          setBag((prev) => prev.filter((e) => e.productId !== id));
          setSavedIds((prev) => prev.filter((s) => s !== id));
          setLooks((prev) =>
            prev.map((l) => ({ ...l, pins: l.pins.filter((pin) => pin.productId !== id) })),
          );
        }}
        onLookDeleted={(id) => {
          setLooks((prev) => prev.filter((l) => l.id !== id));
          setOwnedLooks((prev) => prev.filter((o) => o.id !== id));
        }}
        onViewLook={(look) => {
          const idx = looks.findIndex((l) => l.id === look.id);
          if (idx >= 0) jumpToStage("looks", idx);
        }}
        onToast={showToast}
      />

      <div id="bag-status" className={toast ? "is-on" : ""} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
