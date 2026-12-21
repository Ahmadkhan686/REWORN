"use client";

// Mix-and-match flat-lay Fit Builder (no model needed) with IG card export.
import {
  ArrowUpRight,
  Check,
  Download,
  Loader2,
  Lock,
  Shuffle,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  FIT_SLOTS,
  computeBagTotals,
  formatPrice,
  getSuggestedPairings,
  slotForCategory,
  type FitSlotKey,
  type FulfillmentOption,
  type PublicLook,
  type PublicProduct,
  type StoreSettings,
} from "@/lib/catalog";
import {
  computeFlatLayBoxes,
  renderRunwayFlatLay,
  renderShareableFitCard,
} from "@/lib/image-tools";

type Props = {
  open: boolean;
  seedProduct: PublicProduct | null;
  products: PublicProduct[];
  bagIds: Set<number>;
  settings: StoreSettings;
  onClose: () => void;
  onAddToBag: (items: { productId: number; fulfillment: FulfillmentOption }[]) => void;
  onLookCreated: (look: PublicLook, manageToken: string) => void;
  onViewLook: (look: PublicLook) => void;
  onToast: (msg: string) => void;
};

export default function FitBuilderModal({
  open,
  seedProduct,
  products,
  bagIds,
  settings,
  onClose,
  onAddToBag,
  onLookCreated,
  onViewLook,
  onToast,
}: Props) {
  const [selected, setSelected] = useState<Partial<Record<FitSlotKey, number>>>({});
  const [locked, setLocked] = useState<Partial<Record<FitSlotKey, boolean>>>({});
  const [activeSlot, setActiveSlot] = useState<FitSlotKey>("top");
  const [fitTitle, setFitTitle] = useState("Weekend Thrift Fit");
  const [publishOpen, setPublishOpen] = useState(false);
  const [stylingNote, setStylingNote] = useState("");
  const [styledWith, setStyledWith] = useState("");
  const [exporting, setExporting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  const available = useMemo(() => products.filter((p) => !p.isSold), [products]);
  const byId = useMemo(() => new Map(available.map((p) => [p.id, p])), [available]);

  useEffect(() => {
    if (!open) return;
    // Clear transient form state on each open so a previous session can't leak in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError("");
    setPublishOpen(false);
    setStylingNote("");
    setStyledWith("");

    if (seedProduct && !seedProduct.isSold) {
      const seedSlot = slotForCategory(seedProduct.category);
      const pairs = getSuggestedPairings([seedProduct], available, 2);
      const next: Partial<Record<FitSlotKey, number>> = { [seedSlot]: seedProduct.id };
      for (const p of pairs) {
        const s = slotForCategory(p.category);
        if (!next[s]) next[s] = p.id;
      }
      setSelected(next);
      setLocked({ [seedSlot]: true });
      setFitTitle(`${seedProduct.name.split(" ").slice(0, 2).join(" ")} Edit`);
      // Focus the next slot to customize.
      const nextTab = FIT_SLOTS.find((s) => s.key !== seedSlot)?.key ?? "top";
      setActiveSlot(nextTab);
    } else {
      // Starter 3-piece flat-lay from available rack pieces.
      const next: Partial<Record<FitSlotKey, number>> = {};
      for (const key of ["top", "bottom", "shoes"] as FitSlotKey[]) {
        const first = available.find((p) => slotForCategory(p.category) === key);
        if (first) next[key] = first.id;
      }
      setSelected(next);
      setLocked({});
      setFitTitle("Weekend Thrift Fit");
      setActiveSlot("top");
    }
  }, [open, seedProduct, available]);

  const selectedItems = useMemo(() => {
    const list: PublicProduct[] = [];
    for (const slot of FIT_SLOTS) {
      const id = selected[slot.key];
      if (!id) continue;
      const item = byId.get(id);
      if (item) list.push(item);
    }
    return list.slice(0, 4);
  }, [selected, byId]);

  const boxes = useMemo(() => computeFlatLayBoxes(selectedItems, false), [selectedItems]);
  const totals = useMemo(
    () => computeBagTotals(selectedItems.map((i) => i.id), available, { rate: settings.bundleDiscountRate, min: settings.bundleMinItems }),
    [selectedItems, available, settings],
  );
  const pct = Math.round(settings.bundleDiscountRate * 100);

  const slotPool = useMemo(
    () => available.filter((p) => slotForCategory(p.category) === activeSlot),
    [available, activeSlot],
  );

  if (!open) return null;

  function pickForSlot(slot: FitSlotKey, productId: number) {
    setError("");
    setSelected((prev) => {
      if (prev[slot] === productId) {
        const copy = { ...prev };
        delete copy[slot];
        return copy;
      }
      const activeKeys = Object.keys(prev).filter(
        (k) => prev[k as FitSlotKey] !== undefined && k !== slot,
      ) as FitSlotKey[];
      if (activeKeys.length >= 4) {
        // Keep boards clean at max 4 pieces; drop an unlocked non-current slot.
        const drop =
          [...activeKeys].reverse().find((k) => !locked[k]) ?? activeKeys[activeKeys.length - 1];
        const copy = { ...prev };
        delete copy[drop];
        copy[slot] = productId;
        return copy;
      }
      return { ...prev, [slot]: productId };
    });
  }

  function removeSlot(slot: FitSlotKey) {
    setSelected((prev) => {
      const copy = { ...prev };
      delete copy[slot];
      return copy;
    });
    setLocked((prev) => {
      const copy = { ...prev };
      delete copy[slot];
      return copy;
    });
  }

  function shuffleFit() {
    setError("");
    const next: Partial<Record<FitSlotKey, number>> = {};
    const keptSlots = new Set<FitSlotKey>();
    for (const slot of FIT_SLOTS) {
      if (locked[slot.key] && selected[slot.key] && byId.has(selected[slot.key]!)) {
        next[slot.key] = selected[slot.key];
        keptSlots.add(slot.key);
      }
    }
    const targetSlots: FitSlotKey[] = ["top", "bottom", "shoes", "outer"];
    const maxCount = Math.max(3, Math.min(4, keptSlots.size + 2));
    for (const key of targetSlots) {
      if (Object.keys(next).length >= maxCount) break;
      if (keptSlots.has(key)) continue;
      const pool = available.filter((p) => slotForCategory(p.category) === key);
      if (pool.length === 0) continue;
      const others = pool.filter((p) => p.id !== selected[key]);
      const src = others.length > 0 ? others : pool;
      next[key] = src[Math.floor(Math.random() * src.length)].id;
    }
    setSelected(next);
  }

  async function handleDownloadCard() {
    if (selectedItems.length === 0 || exporting) return;
    setExporting(true);
    setError("");
    try {
      const blob = await renderShareableFitCard(
        selectedItems,
        fitTitle,
        totals.totalCents,
        totals.discountCents,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(fitTitle.trim() || "reworn-fit")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast("1080×1350 Instagram fit card downloaded!");
    } catch {
      setError("Could not export the fit card. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (selectedItems.length === 0 || publishing) return;
    const cleanName = fitTitle.trim();
    if (cleanName.length < 2) {
      setError("Give this flat-lay look a short name.");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      const { file, pins, isCutout } = await renderRunwayFlatLay(selectedItems);
      const form = new FormData();
      form.set("name", cleanName);
      form.set(
        "description",
        `Flat-lay edit featuring ${selectedItems.map((i) => i.name).join(", ")}.`,
      );
      form.set("lookType", "flatlay");
      form.set("isCutout", String(isCutout));
      form.set("styledWith", styledWith.trim());
      form.set("modelNote", "Flat-lay board · No model needed");
      form.set("stylingNote", stylingNote.trim());
      form.set("pins", JSON.stringify(pins));
      form.set("image", file);

      const res = await fetch("/api/looks", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not publish flat-lay look.");
      const created = data.look as PublicLook;
      onLookCreated(created, data.manageToken as string);
      onClose();
      onViewLook(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish look.");
    } finally {
      setPublishing(false);
    }
  }

  const allInBag =
    selectedItems.length > 0 && selectedItems.every((item) => bagIds.has(item.id));

  return (
    <div
      className="ui-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="ui-modal fit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fit-modal-title"
      >
        <button className="ui-close" type="button" aria-label="Close Fit Builder" onClick={onClose}>
          <X size={20} strokeWidth={1.5} />
        </button>

        <div className="fit-head">
          <span className="ui-kicker">NO MODEL REQUIRED · MIX &amp; MATCH STUDIO</span>
          <h2 id="fit-modal-title">Build a flat-lay fit.</h2>
          <p>
            Style any 1 to 4 unpaired thrifted pieces together — leave empty slots for your own
            basics. Export a 4:5 Instagram card or publish straight to the 3D stage.
          </p>
        </div>

        <div className="fit-grid">
          {/* Left: Live 4:5 editorial flat-lay canvas */}
          <div className="fit-board-col">
            <div className="fit-board">
              <div className="fit-board-top">
                <span className="fit-board-brand">
                  REWORN<span>.</span>
                </span>
                <span>
                  {selectedItems.length === 0
                    ? "EMPTY BOARD"
                    : selectedItems.length === 1
                      ? "SOLO PIECE"
                      : `${selectedItems.length} PIECES · FLAT-LAY`}
                </span>
              </div>

              <div className="fit-board-stage">
                {boxes.length === 0 ? (
                  <div className="fit-board-empty">
                    <Sparkles size={22} strokeWidth={1.3} />
                    <p>Pick any 1–4 pieces on the right, or hit Shuffle.</p>
                  </div>
                ) : (
                  boxes.map((box, idx) => {
                    const slotKey = slotForCategory(box.product.category);
                    const isLocked = Boolean(locked[slotKey]);
                    return (
                      <div
                        key={box.product.id}
                        className={`fit-piece${box.product.isCutout ? " is-cutout" : " is-framed"}`}
                        style={{
                          left: `${box.x * 100}%`,
                          top: `${box.y * 100}%`,
                          width: `${box.w * 100}%`,
                          height: `${box.h * 100}%`,
                        }}
                      >
                        <img src={box.product.imageUrl} alt={box.product.name} />
                        <span className="fit-piece-num">{idx + 1}</span>
                        <div className="fit-piece-ctrl">
                          <button
                            type="button"
                            aria-label={isLocked ? `Unlock ${box.product.name}` : `Lock ${box.product.name}`}
                            title={isLocked ? "Locked during shuffle" : "Lock during shuffle"}
                            className={isLocked ? "is-locked" : ""}
                            onClick={() =>
                              setLocked((prev) => ({ ...prev, [slotKey]: !prev[slotKey] }))
                            }
                          >
                            {isLocked ? <Lock size={11} /> : <Unlock size={11} />}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${box.product.name} from board`}
                            onClick={() => removeSlot(slotKey)}
                          >
                            <X size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="fit-board-foot">
                <div>
                  <strong>{fitTitle.trim() || "Untitled Fit"}</strong>
                  <small>
                    {selectedItems.length === 0
                      ? "Add pieces to calculate total"
                      : selectedItems.map((i) => i.size).join(" · ")}
                  </small>
                </div>
                {selectedItems.length > 0 && (
                  <div className="fit-board-price">
                    {totals.bundleApplied && <s>{formatPrice(totals.subtotalCents, false)}</s>}
                    <strong>{formatPrice(totals.totalCents, false)}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="fit-board-toolbar">
              <button type="button" className="fit-tool-btn" onClick={shuffleFit}>
                <Shuffle size={13} /> Shuffle unlocked
              </button>
              <button
                type="button"
                className="fit-tool-btn"
                onClick={() => {
                  setSelected({});
                  setLocked({});
                }}
              >
                Clear board
              </button>
            </div>
          </div>

          {/* Right: Slot picker + actions */}
          <div className="fit-controls-col">
            <div className="fit-slots" role="tablist" aria-label="Outfit slots">
              {FIT_SLOTS.map((slot) => {
                const pickedId = selected[slot.key];
                const isActive = activeSlot === slot.key;
                return (
                  <button
                    key={slot.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`fit-slot-tab${isActive ? " is-active" : ""}${
                      pickedId ? " has-item" : ""
                    }`}
                    onClick={() => setActiveSlot(slot.key)}
                  >
                    <span>{slot.shortLabel}</span>
                    {pickedId && <i aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="fit-slot-meta">
              <span>{FIT_SLOTS.find((s) => s.key === activeSlot)?.label}</span>
              {selected[activeSlot] ? (
                <button type="button" onClick={() => removeSlot(activeSlot)}>
                  Leave empty (use your own)
                </button>
              ) : (
                <small>Optional · {selectedItems.length}/4 on board</small>
              )}
            </div>

            <div className="fit-pool">
              {slotPool.length === 0 ? (
                <p className="fit-pool-empty">No available pieces in this slot yet.</p>
              ) : (
                slotPool.map((item) => {
                  const isPicked = selected[activeSlot] === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`fit-pool-card${isPicked ? " is-picked" : ""}`}
                      onClick={() => pickForSlot(activeSlot, item.id)}
                    >
                      <span className="fit-pool-img">
                        <img src={item.imageUrl} alt={item.name} />
                        {isPicked && (
                          <span className="fit-pool-check">
                            <Check size={12} strokeWidth={2.2} />
                          </span>
                        )}
                      </span>
                      <strong>{item.name}</strong>
                      <small>
                        {formatPrice(item.priceCents, false)} · {item.size}
                      </small>
                    </button>
                  );
                })
              )}
            </div>

            <div className="fit-summary">
              <div className="fit-summary-line">
                <span>
                  {totals.bundleApplied
                    ? `Mix & match ${pct}% off (−${formatPrice(totals.discountCents)})`
                    : selectedItems.length === 1
                      ? `Add ${settings.bundleMinItems - 1} more piece to unlock ${pct}% off`
                      : `Any ${settings.bundleMinItems}+ pieces save ${pct}% automatically`}
                </span>
                <strong>{formatPrice(totals.totalCents)}</strong>
              </div>

              {publishOpen ? (
                <form className="fit-publish-form" onSubmit={handlePublish}>
                  <label className="field">
                    <span>Look name for the 3D stage *</span>
                    <input
                      type="text"
                      value={fitTitle}
                      onChange={(e) => setFitTitle(e.target.value)}
                      required
                      minLength={2}
                      maxLength={60}
                      placeholder="e.g. Autumn Coffee Run"
                    />
                  </label>
                  <div className="field-row">
                    <label className="field">
                      <span>Pair with (optional)</span>
                      <input
                        type="text"
                        value={styledWith}
                        onChange={(e) => setStyledWith(e.target.value)}
                        maxLength={200}
                        placeholder="e.g. Your own white tee"
                      />
                    </label>
                    <label className="field">
                      <span>Styling tip (optional)</span>
                      <input
                        type="text"
                        value={stylingNote}
                        onChange={(e) => setStylingNote(e.target.value)}
                        maxLength={240}
                        placeholder="e.g. Cuff jeans once over runners"
                      />
                    </label>
                  </div>
                  {error && (
                    <p className="field-error" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="fit-publish-actions">
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={publishing || selectedItems.length === 0}
                    >
                      {publishing ? (
                        <>
                          Publishing <Loader2 size={15} className="spin" />
                        </>
                      ) : (
                        <>
                          Publish flat-lay to 3D stage <ArrowUpRight size={15} />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setPublishOpen(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {error && (
                    <p className="field-error" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn-primary btn-full"
                    disabled={selectedItems.length === 0 || allInBag}
                    onClick={() => {
                      onAddToBag(
                        selectedItems.map((i) => ({ productId: i.id, fulfillment: "Ship it" })),
                      );
                    }}
                  >
                    {allInBag ? (
                      <>
                        <Check size={16} /> All selected pieces are in your bag
                      </>
                    ) : selectedItems.length === 1 ? (
                      <>
                        Add piece to bag — {formatPrice(totals.totalCents)}{" "}
                        <ArrowUpRight size={16} />
                      </>
                    ) : (
                      <>
                        Add {selectedItems.length || ""} pieces to bag —{" "}
                        {formatPrice(totals.totalCents)} <ArrowUpRight size={16} />
                      </>
                    )}
                  </button>
                  <div className="fit-sub-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={selectedItems.length === 0 || exporting}
                      onClick={handleDownloadCard}
                    >
                      {exporting ? (
                        <Loader2 size={14} className="spin" />
                      ) : (
                        <Download size={14} />
                      )}
                      Download IG card
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={selectedItems.length === 0}
                      onClick={() => setPublishOpen(true)}
                    >
                      <Sparkles size={14} /> Publish to 3D stage
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
