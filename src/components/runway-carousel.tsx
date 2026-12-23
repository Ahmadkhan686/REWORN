"use client";

/* eslint-disable react-hooks/refs, react-hooks/immutability -- imperative rAF engine: it deliberately keeps the latest callbacks and per-body animation state in refs. The React Compiler static checks cannot model this engine, and routing these writes through React state would break the animation loop. */

// Dual-mode 3D thrift stage: solo pieces + styled looks, physics-driven ring.
import {
  Check,
  Heart,
  Layers,
  Plus,
  Ruler,
  Sparkles,
  User,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  FULFILLMENT_OPTIONS,
  formatPrice,
  getSuggestedPairings,
  type FulfillmentOption,
  type PublicLook,
  type PublicProduct,
  type StoreSettings,
} from "@/lib/catalog";

export type StageMode = "pieces" | "looks";

export type StageJumpRequest = {
  mode: StageMode;
  index: number;
  nonce: number;
};

type StageSlide =
  | {
      kind: "piece";
      key: string;
      id: number;
      name: string;
      imageUrl: string;
      imageLgUrl: string;
      isCutout: boolean;
      product: PublicProduct;
    }
  | {
      kind: "look";
      key: string;
      id: number;
      name: string;
      imageUrl: string;
      imageLgUrl: string;
      isCutout: boolean;
      look: PublicLook;
    };

type BodyState = {
  element: HTMLElement;
  a: number;
  hit: HTMLButtonElement | null;
  w: number;
  x: number;
  g: number;
  goal: number;
  v: number;
  trip: { from: number; forward: boolean } | null;
  blur: number;
};

type Props = {
  mode: StageMode;
  onModeChange: (mode: StageMode) => void;
  featuredPieces: PublicProduct[];
  looks: PublicLook[];
  products: PublicProduct[];
  bagIds: Set<number>;
  savedIds: Set<number>;
  pausedByOverlay: boolean;
  initialIndex?: number;
  jumpRequest: StageJumpRequest | null;
  settings: StoreSettings;
  onAddToBag: (items: { productId: number; fulfillment: FulfillmentOption }[]) => void;
  onToggleSave: (productId: number) => void;
  onOpenProduct: (product: PublicProduct) => void;
  onOpenFitBuilder: (seedProduct?: PublicProduct) => void;
  onShareLook: (look: PublicLook) => void;
  onShareProduct: (product: PublicProduct) => void;
  onOpenBag: () => void;
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const norm = (v: number, n: number) => ((v % n) + n) % n;

const SECTION_TOKENS = {
  "--rw-c-stage": "#F2EFE9",
  "--rw-c-panel": "#FFFFFF",
  "--rw-c-text": "#1A1D19",
  "--rw-c-muted": "#6B6860",
  "--rw-c-accent": "#1A1D19",
  "--rw-c-on-accent": "#FFFFFF",
  "--rw-c-line": "#DFDBD2",
  "--rw-tick-accent": "#B96348",
  "--rw-card": "#F1EFEA",
  "--rw-hf": "var(--font-heading--family, inherit)",
  "--rw-hw": "400",
  "--rw-h-d": "44px",
  "--rw-h-m": "23px",
  "--rw-sub-d": "12px",
  "--rw-sub-m": "12px",
  "--rw-label-d": "10px",
  "--rw-label-m": "9px",
  "--rw-chip-d": "17px",
  "--rw-chip-m": "17px",
  "--rw-ph-d": "18px",
  "--rw-ph-m": "16px",
  "--rw-pt-size-d": "13px",
  "--rw-pt-size-m": "12px",
  "--rw-price-d": "12px",
  "--rw-price-m": "12px",
  "--rw-opt-d": "11px",
  "--rw-opt-m": "11px",
  "--rw-total-d": "16px",
  "--rw-total-m": "16px",
  "--rw-thumb-d": "86px",
  "--rw-thumb-m": "60px",
  "--rw-tag-top": "16px",
  "--rw-tag-left": "0px",
  "--rw-thumb-radius": "0px",
  "--rw-morph": "900ms",
  "--rw-bar-r": "20px",
  "--rw-panel-w": "392px",
  "--rw-panel-pad-d": "30px",
  "--rw-radius": "0px",
  "--rw-max": "none",
  "--rw-speed": "5s",
  "--rw-ax": "50%",
  "--rw-btn-radius": "0px",
  "--rw-pill-radius": "30px",
  "--rw-add-radius": "20px",
} as CSSProperties;

export default function RunwayCarousel({
  mode,
  onModeChange,
  featuredPieces,
  looks,
  products,
  bagIds,
  savedIds,
  pausedByOverlay,
  initialIndex = 0,
  jumpRequest,
  settings,
  onAddToBag,
  onToggleSave,
  onOpenProduct,
  onOpenFitBuilder,
  onShareLook,
  onShareProduct,
  onOpenBag,
}: Props) {
  const slides: StageSlide[] = useMemo(() => {
    if (mode === "pieces") {
      return featuredPieces.map((product) => ({
        kind: "piece",
        key: `p-${product.id}`,
        id: product.id,
        name: product.name,
        imageUrl: product.imageUrl,
        imageLgUrl: product.imageUrl,
        isCutout: product.isCutout,
        product,
      }));
    }
    return looks.map((look) => ({
      kind: "look",
      key: `l-${look.id}`,
      id: look.id,
      name: look.name,
      imageUrl: look.imageUrl,
      imageLgUrl: look.imageLgUrl,
      isCutout: look.isCutout,
      look,
    }));
  }, [mode, featuredPieces, looks]);

  const n = Math.max(1, slides.length);
  const repeats = Math.max(1, Math.ceil(8 / n));
  const totalBodies = n * repeats;
  const isPiecesMode = mode === "pieces";
  const pct = Math.round(settings.bundleDiscountRate * 100);
  const minItems = settings.bundleMinItems;
  const aspectRatio = isPiecesMode ? 0.8 : 0.5625;

  const productById = useMemo(
    () => new Map(products.map((item) => [item.id, item])),
    [products],
  );

  const lookByProductId = useMemo(() => {
    const map = new Map<number, { look: PublicLook; index: number }>();
    looks.forEach((look, index) => {
      look.pins.forEach((pin) => {
        if (!map.has(pin.productId)) map.set(pin.productId, { look, index });
      });
    });
    return map;
  }, [looks]);

  const safeInitial = clamp(initialIndex, 0, n - 1);
  const [activeIndex, setActiveIndex] = useState(safeInitial);
  const [playing, setPlaying] = useState(false);
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null);
  const [hotPin, setHotPin] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [openPickers, setOpenPickers] = useState<Record<number, boolean>>({});
  const [mobileSheetProductId, setMobileSheetProductId] = useState<number | null>(null);
  const [fulfillmentById, setFulfillmentById] = useState<Record<number, FulfillmentOption>>({});
  const [loadingIds, setLoadingIds] = useState<Set<number>>(new Set());
  const [bundleLoading, setBundleLoading] = useState<string | null>(null);
  const [justAddedIds, setJustAddedIds] = useState<Set<number>>(new Set());
  const [liveText, setLiveText] = useState("");
  const [mounted, setMounted] = useState(false);
  const [footOffsets, setFootOffsets] = useState<Record<string, number>>({});
  const [panelAnimKey, setPanelAnimKey] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const actorsRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const lbRef = useRef<HTMLDivElement>(null);
  const lbStageRef = useRef<HTMLDivElement>(null);
  const lbCloseRef = useRef<HTMLButtonElement>(null);
  const piecesRef = useRef<HTMLSpanElement>(null);
  const panelScrollRef = useRef<HTMLDivElement>(null);
  const heroRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tickRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pendingModeIndexRef = useRef<number | null>(null);
  const lastJumpNonceRef = useRef<number>(0);

  // Single-source-of-truth imperative 60fps physics & timing engine.
  const engineRef = useRef({
    mode,
    n,
    N: totalBodies,
    index: safeInitial,
    target: safeInitial,
    cur: safeInitial - 1.15,
    vel: 0,
    reduced: false,
    mobile: false,
    playing: false,
    visible: true,
    dragging: false,
    engaged: false,
    panelHover: false,
    pausedByOverlay: false,
    zoomed: false,
    still: false,
    W: 0,
    H: 0,
    fs: 1.08,
    modelH: 520,
    hx: 0,
    hy: 34,
    unit: 300,
    latchedVh: 0,
    latchedWidth: 0,
    frameId: 0,
    cursorFrame: 0,
    lastFrameTime: 0,
    cursorX: 0,
    cursorY: 0,
    cursorTx: 0,
    cursorTy: 0,
    timer: 0 as number | ReturnType<typeof setTimeout>,
    sweepTimer: 0 as number | ReturnType<typeof setTimeout>,
    popupTimer: 0 as number | ReturnType<typeof setTimeout>,
    resizeTimer: 0 as number | ReturnType<typeof setTimeout>,
    suppressUntil: 0,
    wheelAcc: 0,
    wheelLock: 0,
    bodies: [] as BodyState[],
    popupModel: null as HTMLDivElement | null,
    pointer: null as {
      id: number;
      x: number;
      y: number;
      t: number;
      samples: { x: number; time: number }[];
      dragging: boolean;
      abandoned: boolean;
    } | null,
    initialized: false,
    lastSlidesKey: "",
    lastMode: mode,
  });

  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const footRef = useRef(footOffsets);
  footRef.current = footOffsets;

  const bodySlots = useMemo(() => {
    const slots: { a: number; slideIndex: number; slide: StageSlide; isClone: boolean }[] = [];
    for (let r = 0; r < repeats; r++) {
      for (let i = 0; i < slides.length; i++) {
        slots.push({ a: r * slides.length + i, slideIndex: i, slide: slides[i], isClone: r > 0 });
      }
    }
    return slots;
  }, [slides, repeats]);

  const setStill = useCallback((value: boolean) => {
    const eng = engineRef.current;
    if (eng.still === value) return;
    eng.still = value;
    sectionRef.current?.classList.toggle("rw--still", value);
  }, []);

  const put = useCallback(
    (
      state: BodyState,
      x: number,
      bottom: number,
      scale: number,
      opacity: number,
      blur: number,
      z: number,
    ) => {
      const eng = engineRef.current;
      let op = opacity;
      if (x + (state.w * scale) / 2 < -4 || x - (state.w * scale) / 2 > eng.W + 4) op = 0;
      const node = state.element;
      node.style.transform = `translate3d(${x.toFixed(2)}px,${(-bottom).toFixed(2)}px,0) translateX(-50%) scale(${scale.toFixed(4)})`;
      node.style.opacity = op.toFixed(3);
      node.style.zIndex = String(z);
      node.style.visibility = op < 0.01 ? "hidden" : "visible";
      node.style.pointerEvents = op < 0.5 ? "none" : "auto";
      const roundedBlur = Math.round(blur * 10) / 10;
      if (Math.abs(roundedBlur - state.blur) > 0.05) {
        node.style.filter = roundedBlur > 0.05 ? `blur(${roundedBlur}px)` : "";
        state.blur = roundedBlur;
      }
    },
    [],
  );

  const renderAll = useCallback(() => {
    const eng = engineRef.current;
    if (!eng.W || !eng.H || eng.bodies.length === 0) return;
    const W = eng.W;
    const H = eng.H;
    const pieces = eng.mode === "pieces";

    if (eng.mobile) {
      const ax = pieces ? 0.45 : 0.3;
      const ay = eng.hy;
      const sx = pieces ? 0.58 : 0.32;
      const sy = pieces ? 18 : 22;
      const sr = pieces ? 0.7 : 0.76;
      const ex = pieces ? 0.64 : 0.55;

      for (const state of eng.bodies) {
        let k = state.x;
        let exit = -1;
        if (state.trip) {
          const distance = Math.abs(state.goal - state.trip.from) || 1;
          const u = clamp(Math.abs(state.x - state.trip.from) / distance, 0, 1);
          if (state.trip.forward) {
            if (u < 0.5) exit = 2 * u * 1.4;
            else k = state.goal + 2 * (1 - u);
          } else if (u < 0.5) {
            k = state.trip.from + 2 * u;
          } else {
            exit = 2 * (1 - u) * 1.4;
          }
        } else if (k < 0) {
          exit = Math.min(-k, 1.4);
        }
        if (exit >= 0) {
          put(
            state,
            W * (ax - ex * exit),
            ay - 22 * exit,
            1 + 0.14 * exit,
            Math.max(0, 1 - 1.05 * exit),
            4 * Math.min(exit, 1),
            1100,
          );
        } else {
          const scale = Math.pow(sr, k);
          let opacity = k <= 3 ? 1 - 0.13 * k : Math.max(0, 0.61 * (4 - k));
          if (eng.still && Math.abs(k) < 0.02) opacity = 0;
          put(
            state,
            W * (ax + sx * k),
            ay + sy * k,
            scale,
            opacity,
            Math.min(0.95 * Math.max(0, k), 3.4),
            1000 - Math.round(10 * k),
          );
        }
      }
      return;
    }

    const cx = 0.5 * W;
    const R = (pieces ? 0.71 : 0.62) * W;
    const P = 1.65 * W;
    const floor = H - eng.hy;
    const horizon = (pieces ? 0.46 : 0.36) * H;
    const step = (2 * Math.PI) / eng.N;

    for (const state of eng.bodies) {
      let phi = (state.a - eng.cur) * step;
      phi = ((((phi + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const depth = R * (1 - Math.cos(phi));
      const persp = P / (P + depth);
      const slots = Math.abs(phi) / step;
      const scale = persp * (1 + (eng.fs - 1) * clamp(1 - slots, 0, 1));
      const x = cx + R * Math.sin(phi) * persp;
      const feet = horizon + (floor - horizon) * persp;
      const bottom = H - feet;
      const blur = slots <= 1 ? (pieces ? 2.0 : 1.8) * slots : Math.min(2.0 + (slots - 1) * 2.1, 6.5);
      let opacity = clamp((Math.cos(phi) + (pieces ? 0.45 : 0.55)) / 0.3, 0, 1);
      if (eng.still && slots < 0.02) opacity = 0;
      put(state, x, bottom, scale, opacity, blur, Math.round(scale * 1000));
    }
  }, [put]);

  const rankOf = useCallback((a: number) => {
    const eng = engineRef.current;
    let k = norm(a - Math.round(eng.target), eng.N);
    if (k > eng.N / 2) k -= eng.N;
    return k;
  }, []);

  const updateBodyAccess = useCallback(() => {
    const eng = engineRef.current;
    for (const state of eng.bodies) {
      const k = rankOf(state.a);
      const accessible = k !== 0 && Math.abs(k) <= (eng.mobile ? 3 : 2);
      if (accessible) state.element.removeAttribute("aria-hidden");
      else state.element.setAttribute("aria-hidden", "true");
      if (state.hit) state.hit.tabIndex = accessible ? 0 : -1;
    }
  }, [rankOf]);

  const closePopup = useCallback((immediate = false) => {
    const eng = engineRef.current;
    if (!eng.zoomed) return;
    const model = eng.popupModel;
    const hero = heroRefs.current[eng.index];
    if (!immediate && !eng.reduced && model && hero) {
      const srcFig = hero.querySelector(".rw__figure");
      const dstFig = model.querySelector(".rw__figure");
      if (srcFig && dstFig) {
        const a = srcFig.getBoundingClientRect();
        const b = dstFig.getBoundingClientRect();
        if (b.height > 0) {
          model.style.transform = `translate3d(${a.left - b.left}px,${a.bottom - b.bottom}px,0) scale(${a.height / b.height})`;
        }
      }
    }
    eng.zoomed = false;
    sectionRef.current?.classList.remove("rw--zoom");
    lbRef.current?.setAttribute("aria-hidden", "true");
    setHotPin(null);
    if (lbRef.current?.contains(document.activeElement)) {
      stageRef.current?.focus({ preventScroll: true });
    }
    clearTimeout(eng.popupTimer);
    eng.popupTimer = setTimeout(
      () => {
        if (!eng.zoomed) {
          lbStageRef.current?.replaceChildren();
          eng.popupModel = null;
          setZoomedIndex(null);
        }
      },
      immediate || eng.reduced ? 0 : 900,
    );
  }, []);

  const restartBarRef = useRef<() => void>(() => {});
  const moveToRef = useRef<(pos: number) => void>(() => {});
  const applyIndexRef = useRef<(nextRaw: number, opts?: { silent?: boolean; fromDrag?: boolean }) => void>(() => {});
  const kickRef = useRef<() => void>(() => {});

  const restartBar = useCallback(() => {
    const eng = engineRef.current;
    clearTimeout(eng.timer);
    tickRefs.current.forEach((tick) => tick?.classList.remove("is-run"));
    if (
      !eng.playing ||
      !eng.visible ||
      typeof document === "undefined" ||
      document.hidden ||
      eng.pausedByOverlay ||
      eng.n <= 1
    ) {
      return;
    }
    const currentTick = tickRefs.current[eng.index];
    if (currentTick) {
      void currentTick.offsetWidth;
      currentTick.classList.add("is-run");
    }
    eng.timer = setTimeout(() => {
      if (
        eng.playing &&
        eng.visible &&
        !eng.dragging &&
        !document.hidden &&
        !eng.panelHover &&
        !eng.pausedByOverlay &&
        !eng.zoomed &&
        !eng.engaged
      ) {
        moveToRef.current(Math.round(eng.target) + 1);
      } else {
        restartBarRef.current();
      }
    }, settings.autoplayMs);
  }, [settings.autoplayMs]);
  restartBarRef.current = restartBar;

  const setPlay = useCallback(
    (value: boolean) => {
      const eng = engineRef.current;
      eng.playing = value;
      setPlaying(value);
      sectionRef.current?.classList.toggle("is-playing", value);
      restartBar();
    },
    [restartBar],
  );

  const engage = useCallback(() => {
    const eng = engineRef.current;
    eng.engaged = true;
    if (eng.playing) setPlay(false);
  }, [setPlay]);

  const applyIndex = useCallback(
    (nextRaw: number, opts?: { silent?: boolean; fromDrag?: boolean }) => {
      const eng = engineRef.current;
      const silent = Boolean(opts?.silent);
      const fromDrag = Boolean(opts?.fromDrag);
      const nextIdx = norm(nextRaw, eng.n);
      const changed = nextIdx !== eng.index;
      eng.index = nextIdx;
      sectionRef.current?.style.setProperty("--rw-progress", ((nextIdx + 1) / eng.n).toFixed(3));
      updateBodyAccess();
      setActiveIndex(nextIdx);

      if (!silent && changed) {
        closePopup(true);
        setMobileSheetProductId(null);
        setHotPin(null);
        setOpenPickers({});
        setPanelAnimKey((k) => k + 1);
        const slide = slidesRef.current[nextIdx];
        if (slide) {
          setLiveText(
            `${slide.kind === "piece" ? "Piece" : "Look"} ${nextIdx + 1}: ${slide.name}`,
          );
        }
        if (panelScrollRef.current) panelScrollRef.current.scrollTop = 0;

        if (!fromDrag) {
          requestAnimationFrame(() => {
            if (piecesRef.current) {
              piecesRef.current.classList.remove("is-swap");
              void piecesRef.current.offsetWidth;
              piecesRef.current.classList.add("is-swap");
            }
            restartBar();
          });

          if (!eng.reduced && stageRef.current) {
            stageRef.current.classList.remove("is-sweep");
            void stageRef.current.offsetWidth;
            stageRef.current.classList.add("is-sweep");
            clearTimeout(eng.sweepTimer);
            eng.sweepTimer = setTimeout(() => {
              stageRef.current?.classList.remove("is-sweep");
            }, 1500);
          }
        }
      } else if (!silent && !fromDrag) {
        requestAnimationFrame(() => restartBar());
      }
    },
    [closePopup, restartBar, updateBodyAccess],
  );
  applyIndexRef.current = applyIndex;

  const frameFn = useCallback(
    (now: number) => {
      const eng = engineRef.current;
      eng.frameId = 0;
      if (!eng.visible || document.hidden) return;
      const dt = Math.min(
        0.034,
        eng.lastFrameTime ? Math.max(0.001, (now - eng.lastFrameTime) / 1000) : 1 / 60,
      );
      eng.lastFrameTime = now;

      const K = 95;
      const C = 2 * Math.sqrt(K);
      const h = dt / 3;
      let settled = true;

      if (eng.mobile) {
        for (const state of eng.bodies) {
          const goal = norm(state.a - eng.target, eng.N);
          if (Math.abs(goal - state.goal) > eng.N / 2 && !eng.reduced) {
            state.trip = { from: state.x, forward: goal > state.goal };
          }
          state.goal = goal;
          if (eng.reduced) {
            state.x = goal;
            state.g = goal;
            state.v = 0;
            state.trip = null;
            continue;
          }
          const lag = eng.dragging ? 0.016 : state.trip ? 0.1 : 0.03 + 0.04 * Math.min(goal, 4);
          state.g += (goal - state.g) * (1 - Math.exp(-dt / lag));
          for (let s = 0; s < 3; s++) {
            const acc = -K * (state.x - state.g) - C * state.v;
            state.v += acc * h;
            state.x += state.v * h;
          }
          if (state.trip && Math.abs(state.x - goal) < 0.02) state.trip = null;
          if (Math.abs(state.x - goal) > 0.0006 || Math.abs(state.v) > 0.0006 || state.trip) {
            settled = false;
          } else {
            state.x = goal;
            state.g = goal;
            state.v = 0;
          }
        }
        eng.cur = eng.target;
      } else if (eng.reduced) {
        eng.cur = eng.target;
        eng.vel = 0;
        settled = true;
      } else {
        for (let s = 0; s < 3; s++) {
          const acc = -K * (eng.cur - eng.target) - C * eng.vel;
          eng.vel += acc * h;
          eng.cur += eng.vel * h;
        }
        settled = Math.abs(eng.cur - eng.target) <= 0.0018 && Math.abs(eng.vel) <= 0.004;
        if (settled) {
          eng.cur = eng.target;
          eng.vel = 0;
        }
      }

      // Live sync: while dragging, immediately update the left panel as a new item crosses center.
      if (eng.dragging) {
        const frontIdx = norm(Math.round(eng.mobile ? eng.target : eng.cur), eng.n);
        if (frontIdx !== eng.index) {
          applyIndexRef.current(frontIdx, { fromDrag: true });
        }
      } else if (settled) {
        // Strict invariant: when settled, target is an integer and activeIndex matches the front body.
        const snapped = Math.round(eng.target);
        if (Math.abs(eng.target - snapped) > 0.0001) {
          eng.target = snapped;
          eng.cur = snapped;
        }
        const expectedIdx = norm(snapped, eng.n);
        if (eng.index !== expectedIdx) {
          applyIndexRef.current(expectedIdx, { silent: false });
        }
      }

      setStill(settled && !eng.dragging);
      renderAll();
      if (!settled || eng.dragging) kickRef.current();
      else eng.lastFrameTime = 0;
    },
    [renderAll, setStill],
  );

  const kick = useCallback(() => {
    const eng = engineRef.current;
    if (!eng.frameId && eng.visible && typeof document !== "undefined" && !document.hidden) {
      eng.frameId = requestAnimationFrame(frameFn);
    }
  }, [frameFn]);
  kickRef.current = kick;

  const moveTo = useCallback(
    (pos: number) => {
      const eng = engineRef.current;
      const snapped = Math.round(pos);
      eng.target = snapped;
      setStill(false);
      applyIndex(snapped);
      kick();
    },
    [applyIndex, kick, setStill],
  );
  moveToRef.current = moveTo;

  const go = useCallback(
    (idx: number) => {
      const eng = engineRef.current;
      const base = Math.round(eng.target);
      const curIdx = norm(base, eng.n);
      let d = norm(idx - curIdx, eng.n);
      if (d > eng.n / 2) d -= eng.n;
      moveTo(base + d);
    },
    [moveTo],
  );

  const openPopup = useCallback(() => {
    const eng = engineRef.current;
    if (eng.zoomed) return;
    const slide = slidesRef.current[eng.index];
    const hero = heroRefs.current[eng.index];
    const lbStage = lbStageRef.current;
    if (!slide || !hero || !lbStage) return;
    const sourceFigure = hero.querySelector(".rw__figure");
    const morph = hero.querySelector(".rw__morph");
    if (!sourceFigure || !morph) return;

    engage();
    setHotPin(null);
    clearTimeout(eng.popupTimer);

    const ar = slide.kind === "piece" ? 0.8 : 0.5625;
    const model = document.createElement("div");
    model.className = `rw__lb-model${slide.kind === "piece" ? " is-piece" : ""}${
      slide.isCutout ? "" : " is-framed"
    }`;
    model.innerHTML = morph.innerHTML;
    model.querySelector("[data-rw-zoom]")?.remove();
    const foot = slide.kind === "look" && slide.isCutout ? footRef.current[slide.key] ?? 0 : 0;
    model.style.setProperty("--rw-foot", String(foot));

    lbStage.replaceChildren(model);
    const rect = lbStage.getBoundingClientRect();
    const h = Math.max(160, Math.min(rect.height, rect.width / ar));
    model.style.setProperty("--rw-model-h", `${h}px`);
    model.querySelectorAll<HTMLButtonElement>("[data-rw-pin]").forEach((pin) => {
      pin.tabIndex = 0;
      pin.classList.remove("is-hot");
    });
    model.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      img.loading = "eager";
      img.sizes = `${Math.round(h * ar)}px`;
      if (img.complete && img.naturalWidth) img.classList.add("is-decoded");
      else {
        img.decode?.()
          .then(() => img.classList.add("is-decoded"))
          .catch(() => {
            if (img.naturalWidth) img.classList.add("is-decoded");
          });
      }
    });

    eng.popupModel = model;
    setZoomedIndex(eng.index);

    if (!eng.reduced) {
      const dstFig = model.querySelector(".rw__figure");
      if (dstFig) {
        const a = sourceFigure.getBoundingClientRect();
        const b = dstFig.getBoundingClientRect();
        if (b.height > 0) {
          model.style.transition = "none";
          model.style.transform = `translate3d(${a.left - b.left}px,${a.bottom - b.bottom}px,0) scale(${a.height / b.height})`;
          void model.offsetWidth;
        }
      }
    }

    eng.zoomed = true;
    sectionRef.current?.classList.add("rw--zoom");
    lbRef.current?.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => {
      model.style.transition = "";
      model.style.transform = "";
    });
    lbCloseRef.current?.focus({ preventScroll: true });
  }, [engage]);

  const highlightPin = useCallback((pinNum: number | null, shouldScroll = false) => {
    setHotPin(pinNum);
    const eng = engineRef.current;
    lbStageRef.current?.querySelectorAll("[data-rw-pin]").forEach((el) => {
      el.classList.toggle(
        "is-hot",
        pinNum !== null && Number((el as HTMLElement).dataset.rwPin) === pinNum,
      );
    });
    if (shouldScroll && pinNum !== null) {
      const list = panelScrollRef.current;
      const card = list?.querySelector<HTMLElement>(`[data-rw-card="${pinNum}"]`);
      if (card && list) {
        const behavior: ScrollBehavior = eng.reduced ? "auto" : "smooth";
        if (list.scrollWidth > list.clientWidth + 2) {
          list.scrollTo({ left: card.offsetLeft - list.offsetLeft - 20, behavior });
        } else if (list.scrollHeight > list.clientHeight + 2) {
          list.scrollTo({ top: card.offsetTop - list.offsetTop - 12, behavior });
        }
      }
    }
  }, []);

  const measure = useCallback(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const eng = engineRef.current;
    if (!section || !stage) return;

    const width = window.innerWidth;
    const vh = window.innerHeight;
    const headerHeight = Array.from(
      new Set(document.querySelectorAll(".site-header-group, #site-header, #announcement-bar")),
    ).reduce((sum, el) => {
      if (el.contains(section) || getComputedStyle(el).display === "none") return sum;
      return sum + el.getBoundingClientRect().height;
    }, 0);

    const wasMobile = eng.mobile;
    const mobile = width < 750;
    const pieces = eng.mode === "pieces";
    eng.mobile = mobile;
    setIsMobile(mobile);

    if (!eng.latchedVh || eng.latchedWidth !== width || Math.abs(vh - eng.latchedVh) >= 160) {
      eng.latchedVh = vh;
      eng.latchedWidth = width;
    }

    const frameH = mobile ? eng.latchedVh * 1.04 : Math.max(520, vh - headerHeight);
    section.style.setProperty("--rw-frame-h", `${frameH}px`);

    const rect = stage.getBoundingClientRect();
    eng.W = rect.width;
    eng.H = rect.height;
    if (!eng.W || !eng.H) return;

    if (pieces) {
      eng.fs = mobile ? 1 : 1.12;
      eng.modelH = mobile
        ? clamp(Math.round(eng.H - 64), 220, Math.round(eng.W * 0.96))
        : clamp(Math.round((eng.H - 110) / eng.fs), 240, 490);
      eng.hx = mobile ? 0.45 * eng.W : 0.5 * eng.W;
      eng.hy = mobile
        ? Math.max(36, Math.round((eng.H - eng.modelH) * 0.56))
        : Math.max(44, Math.round((eng.H - 46 - eng.modelH * eng.fs) * 0.6));
      eng.unit = mobile ? Math.max(95, eng.W * 0.42) : Math.max(130, 0.3 * eng.W);
    } else {
      eng.fs = mobile ? 1 : 1.08;
      eng.modelH = mobile
        ? Math.max(200, Math.round(eng.H - 36))
        : Math.max(220, Math.round((eng.H - 34 - 50) / eng.fs));
      eng.hx = mobile ? 0.3 * eng.W : 0.5 * eng.W;
      eng.hy = mobile ? 20 : 30;
      eng.unit = mobile ? Math.max(90, eng.W * 0.32 * 1.6) : Math.max(120, 0.3 * eng.W);
    }

    stage.style.setProperty("--rw-model-h", `${eng.modelH}px`);
    stage.style.setProperty("--rw-fs", String(eng.fs));
    stage.style.setProperty("--rw-hx", `${eng.hx}px`);
    stage.style.setProperty("--rw-hy", `${eng.hy}px`);
    section.style.setProperty("--rw-ax", `${((eng.hx / eng.W) * 100).toFixed(3)}%`);

    const ar = pieces ? 0.8 : 0.5625;
    eng.bodies.forEach((state) => {
      state.w = state.element.offsetWidth || eng.modelH * ar;
    });

    if (eng.initialized && wasMobile !== mobile) {
      if (!mobile) setMobileSheetProductId(null);
      eng.bodies.forEach((state) => {
        state.goal = norm(state.a - eng.target, eng.N);
        state.g = state.goal;
        state.x = state.goal;
        state.v = 0;
        state.trip = null;
      });
      updateBodyAccess();
    }

    renderAll();
    kick();
  }, [kick, renderAll, updateBodyAccess]);

  // Keep pausedByOverlay synced without resetting the carousel.
  useEffect(() => {
    const eng = engineRef.current;
    eng.pausedByOverlay = pausedByOverlay;
    if (pausedByOverlay) {
      clearTimeout(eng.timer);
      tickRefs.current.forEach((tick) => tick?.classList.remove("is-run"));
    } else if (eng.initialized) {
      restartBar();
    }
  }, [pausedByOverlay, restartBar]);

  // Rebuild bodies & decode images on mount, mode change, or slide-list change.
  const slidesKey = `${mode}:${slides.map((s) => s.key).join(",")}`;
  useEffect(() => {
    // Mark the client mount after hydration so the rAF engine never runs on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    const eng = engineRef.current;
    const section = sectionRef.current;
    const actors = actorsRef.current;
    if (!section || !actors) return;

    const firstInit = !eng.initialized;
    const modeChanged = !firstInit && eng.lastMode !== mode;
    if (firstInit) {
      eng.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    if (modeChanged && eng.zoomed) {
      closePopup(true);
    }

    eng.mode = mode;
    eng.lastMode = mode;
    eng.n = n;
    eng.N = totalBodies;
    section.classList.toggle("rw--pieces", mode === "pieces");

    let nextIdx: number;
    if (firstInit) {
      nextIdx = clamp(safeInitial, 0, n - 1);
      eng.target = nextIdx;
      eng.cur = eng.reduced ? nextIdx : nextIdx - 1.15;
    } else if (pendingModeIndexRef.current !== null) {
      nextIdx = clamp(pendingModeIndexRef.current, 0, n - 1);
      pendingModeIndexRef.current = null;
      eng.target = nextIdx;
      eng.cur = nextIdx;
      eng.vel = 0;
    } else if (modeChanged) {
      nextIdx = 0;
      eng.target = 0;
      eng.cur = 0;
      eng.vel = 0;
    } else if (eng.lastSlidesKey !== slidesKey) {
      nextIdx = clamp(eng.index, 0, n - 1);
      eng.target = nextIdx;
      eng.cur = nextIdx;
      eng.vel = 0;
    } else {
      nextIdx = clamp(eng.index, 0, n - 1);
    }

    eng.index = nextIdx;
    eng.lastSlidesKey = slidesKey;
    setActiveIndex(nextIdx);
    if (modeChanged) {
      setHotPin(null);
      setOpenPickers({});
      setMobileSheetProductId(null);
      setPanelAnimKey((k) => k + 1);
    }

    const nodes = Array.from(actors.querySelectorAll<HTMLElement>("[data-rw-model]"));
    eng.bodies = nodes.map((element, a) => {
      const goal = norm(a - eng.target, eng.N);
      const startPos = firstInit && !eng.reduced ? goal + 1.15 : goal;
      return {
        element,
        a,
        hit: element.querySelector<HTMLButtonElement>("[data-rw-go]"),
        w: 0,
        x: startPos,
        g: startPos,
        goal,
        v: 0,
        trip: null,
        blur: -1,
      };
    });

    // Decode all stage images cleanly.
    section.querySelectorAll<HTMLImageElement>("[data-model-image]").forEach((img) => {
      const show = () => {
        if (img.naturalWidth) img.classList.add("is-decoded");
      };
      if (img.complete && img.naturalWidth) {
        show();
        return;
      }
      if (img.decode) {
        img
          .decode()
          .then(show)
          .catch(() => {
            if (img.naturalWidth) show();
            else img.addEventListener("load", show, { once: true });
          });
      } else {
        img.addEventListener("load", show, { once: true });
      }
    });

    // Detect sole alpha offset for transparent model cutouts so feet sit squarely on the floor.
    if (mode === "looks") {
      slides.forEach((slide) => {
        if (!slide.isCutout || footRef.current[slide.key] !== undefined) return;
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = slide.imageUrl;
        const compute = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = 48;
            canvas.height = 85;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (!ctx) return;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let last = canvas.height - 1;
            outer: for (let y = canvas.height - 1; y >= 0; y--) {
              for (let x = 0; x < canvas.width; x++) {
                if (pixels[(y * canvas.width + x) * 4 + 3] > 40) {
                  last = y;
                  break outer;
                }
              }
            }
            const foot = clamp((canvas.height - 1 - last) / canvas.height, 0, 0.4);
            setFootOffsets((prev) =>
              prev[slide.key] === foot ? prev : { ...prev, [slide.key]: foot },
            );
          } catch {
            // Keep default 0 if canvas cannot be read.
          }
        };
        if (img.decode) img.decode().then(compute).catch(() => {});
        else img.addEventListener("load", compute, { once: true });
      });
    }

    section.style.setProperty("--rw-progress", ((eng.index + 1) / eng.n).toFixed(3));
    updateBodyAccess();
    measure();

    if (firstInit) {
      section.classList.add("rw--js");
      if (eng.reduced) {
        section.classList.add("is-revealed");
        setStill(true);
        renderAll();
      } else {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => section.classList.add("is-revealed")),
        );
        setPlay(true);
      }
      eng.initialized = true;
    } else {
      setStill(true);
      renderAll();
      requestAnimationFrame(() => restartBar());
    }
    kick();
  }, [
    slidesKey,
    mode,
    slides,
    n,
    totalBodies,
    safeInitial,
    closePopup,
    measure,
    updateBodyAccess,
    setStill,
    renderAll,
    setPlay,
    restartBar,
    kick,
  ]);

  // Global listeners, observers, pointer drag, wheel, cursor, and safe cleanup.
  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const eng = engineRef.current;
    if (!section || !stage) return;

    const onResize = () => {
      clearTimeout(eng.resizeTimer);
      eng.resizeTimer = setTimeout(measure, 120);
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(eng.frameId);
        eng.frameId = 0;
        clearTimeout(eng.timer);
      } else {
        eng.lastFrameTime = 0;
        kick();
        restartBar();
      }
    };

    const animateCursor = () => {
      eng.cursorFrame = 0;
      const cursor = cursorRef.current;
      if (!cursor) return;
      const factor = eng.reduced ? 1 : 0.18;
      eng.cursorX += (eng.cursorTx - eng.cursorX) * factor;
      eng.cursorY += (eng.cursorTy - eng.cursorY) * factor;
      cursor.style.transform = `translate3d(${eng.cursorX}px,${eng.cursorY}px,0)`;
      if (
        Math.abs(eng.cursorTx - eng.cursorX) > 0.2 ||
        Math.abs(eng.cursorTy - eng.cursorY) > 0.2
      ) {
        eng.cursorFrame = requestAnimationFrame(animateCursor);
      }
    };

    const updateCursor = (e: PointerEvent, enter = false) => {
      const cursor = cursorRef.current;
      if (!cursor) return;
      const rect = stage.getBoundingClientRect();
      eng.cursorTx = e.clientX - rect.left;
      eng.cursorTy = e.clientY - rect.top;
      if (enter || !cursor.classList.contains("is-on")) {
        eng.cursorX = eng.cursorTx;
        eng.cursorY = eng.cursorTy;
      }
      cursor.classList.add("is-on");
      const target = e.target as HTMLElement | null;
      cursor.classList.toggle(
        "is-view",
        !eng.dragging && Boolean(target?.closest("[data-rw-zoom]")),
      );
      cursor.classList.toggle(
        "is-link",
        !eng.dragging && Boolean(target?.closest("[data-rw-go],[data-rw-pin]")),
      );
      if (!eng.cursorFrame) eng.cursorFrame = requestAnimationFrame(animateCursor);
    };

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (finePointer) section.classList.add("rw--cursor");

    const onPointerEnter = (e: PointerEvent) => {
      if (finePointer && e.pointerType === "mouse") updateCursor(e, true);
    };
    const onPointerLeave = () => {
      cursorRef.current?.classList.remove("is-on", "is-link", "is-view");
    };
    const onPointerDown = (e: PointerEvent) => {
      if (eng.zoomed || (e.pointerType === "mouse" && e.button !== 0)) return;
      eng.pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: eng.target,
        samples: [{ x: e.clientX, time: performance.now() }],
        dragging: false,
        abandoned: false,
      };
    };
    const finishDrag = (clientX?: number, pointerId?: number) => {
      const p = eng.pointer;
      if (!p) return;
      if (pointerId !== undefined && p.id !== pointerId) return;
      eng.pointer = null;
      if (!p.dragging) return;
      eng.dragging = false;
      section.classList.remove("is-dragging");
      try {
        if (stage.hasPointerCapture(p.id)) stage.releasePointerCapture(p.id);
      } catch {
        // Already released.
      }
      const first = p.samples[0];
      const last = p.samples[p.samples.length - 1];
      const vx = (last.x - first.x) / Math.max(1, last.time - first.time);
      const endX = clientX ?? last.x;
      const dx = endX - p.x;
      const from = Math.round(p.t);
      let dest: number;
      if (eng.mobile) {
        dest = Math.abs(dx) > 30 || Math.abs(vx) > 0.3 ? from + (dx > 0 ? -1 : 1) : from;
      } else {
        dest = Math.round(eng.target - (vx * 160) / eng.unit);
        if (dest === from && Math.abs(vx) > 0.3) dest = from + (vx > 0 ? -1 : 1);
        dest = clamp(dest, from - 2, from + 2);
      }
      eng.suppressUntil = performance.now() + 80;
      moveTo(dest);
    };
    const onPointerEnd = (e: PointerEvent) => finishDrag(e.clientX, e.pointerId);
    const onWindowBlur = () => finishDrag();

    const onPointerMove = (e: PointerEvent) => {
      if (finePointer && e.pointerType === "mouse") updateCursor(e);
      const p = eng.pointer;
      if (!p || p.id !== e.pointerId || p.abandoned) return;
      if (e.pointerType === "mouse" && !(e.buttons & 1)) {
        finishDrag(e.clientX, e.pointerId);
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!p.dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          p.abandoned = true;
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
          p.dragging = true;
          eng.dragging = true;
          section.classList.add("is-dragging");
          setStill(false);
          try {
            stage.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture failure.
          }
        }
      }
      if (p.dragging) {
        e.preventDefault();
        p.samples.push({ x: e.clientX, time: performance.now() });
        if (p.samples.length > 6) p.samples.shift();
        eng.target = p.t - dx / eng.unit;
        kick();
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (performance.now() < eng.wheelLock) return;
      eng.wheelAcc += e.deltaX;
      if (Math.abs(eng.wheelAcc) > 45) {
        if (eng.wheelAcc > 0) moveTo(Math.round(eng.target) + 1);
        else moveTo(Math.round(eng.target) - 1);
        eng.wheelAcc = 0;
        eng.wheelLock = performance.now() + 520;
      }
    };
    const onCaptureClick = (e: MouseEvent) => {
      if (performance.now() < eng.suppressUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && eng.zoomed) {
        e.preventDefault();
        closePopup();
      }
    };
    const onLbClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const pin = target.closest<HTMLElement>("[data-rw-pin]");
      if (pin) {
        engage();
        highlightPin(Number(pin.dataset.rwPin), true);
        return;
      }
      if (target === lbRef.current || target === lbStageRef.current) {
        closePopup();
      }
    };
    const onLbOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const pin = (e.target as HTMLElement).closest<HTMLElement>("[data-rw-pin]");
      if (pin) highlightPin(Number(pin.dataset.rwPin), false);
    };
    const onLbOut = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const pin = (e.target as HTMLElement).closest<HTMLElement>("[data-rw-pin]");
      if (pin && !pin.contains(e.relatedTarget as Node | null)) highlightPin(null, false);
    };

    const visObserver =
      "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              eng.visible = entries[0].isIntersecting;
              if (eng.visible) {
                eng.lastFrameTime = 0;
                kick();
                restartBar();
              } else {
                cancelAnimationFrame(eng.frameId);
                eng.frameId = 0;
                clearTimeout(eng.timer);
              }
            },
            { threshold: 0 },
          )
        : null;
    visObserver?.observe(section);

    const resObserver = "ResizeObserver" in window ? new ResizeObserver(onResize) : null;
    resObserver?.observe(stage);

    const lbEl = lbRef.current;
    window.addEventListener("resize", onResize);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibility);
    section.addEventListener("click", onCaptureClick, true);
    section.addEventListener("keydown", onKeyDown);
    stage.addEventListener("pointerenter", onPointerEnter);
    stage.addEventListener("pointerleave", onPointerLeave);
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("wheel", onWheel, { passive: false });
    lbEl?.addEventListener("click", onLbClick);
    lbEl?.addEventListener("pointerover", onLbOver);
    lbEl?.addEventListener("pointerout", onLbOut);

    // Ensure rAF isn't stalled after any effect re-mount (e.g. StrictMode).
    kick();

    return () => {
      cancelAnimationFrame(eng.frameId);
      eng.frameId = 0;
      cancelAnimationFrame(eng.cursorFrame);
      eng.cursorFrame = 0;
      clearTimeout(eng.timer);
      clearTimeout(eng.resizeTimer);
      clearTimeout(eng.popupTimer);
      clearTimeout(eng.sweepTimer);
      visObserver?.disconnect();
      resObserver?.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      section.removeEventListener("click", onCaptureClick, true);
      section.removeEventListener("keydown", onKeyDown);
      stage.removeEventListener("pointerenter", onPointerEnter);
      stage.removeEventListener("pointerleave", onPointerLeave);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("wheel", onWheel);
      lbEl?.removeEventListener("click", onLbClick);
      lbEl?.removeEventListener("pointerover", onLbOver);
      lbEl?.removeEventListener("pointerout", onLbOut);
    };
  }, [closePopup, engage, highlightPin, kick, measure, moveTo, restartBar, setStill]);

  // Handle external jump requests (including mode switches from rack, detail modal, or upload).
  useEffect(() => {
    if (!jumpRequest || jumpRequest.nonce === lastJumpNonceRef.current) return;
    if (jumpRequest.mode !== mode) {
      pendingModeIndexRef.current = jumpRequest.index;
      return;
    }
    lastJumpNonceRef.current = jumpRequest.nonce;
    engage();
    const targetIdx = clamp(jumpRequest.index, 0, Math.max(0, slides.length - 1));
    go(targetIdx);
  }, [jumpRequest, mode, engage, go, slides.length]);

  // Keep rw--picking synced imperatively so React never overwrites imperative section classes.
  useEffect(() => {
    sectionRef.current?.classList.toggle("rw--picking", mobileSheetProductId !== null);
    if (mobileSheetProductId === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileSheetProductId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileSheetProductId]);

  function switchMode(nextMode: StageMode, targetIndex = 0) {
    if (nextMode === mode) {
      go(targetIndex);
      return;
    }
    pendingModeIndexRef.current = targetIndex;
    setActiveIndex(targetIndex);
    setHotPin(null);
    onModeChange(nextMode);
  }

  function getFulfillment(productId: number): FulfillmentOption {
    return fulfillmentById[productId] ?? "Ship it";
  }

  function togglePicker(product: PublicProduct) {
    if (product.isSold || loadingIds.has(product.id)) return;
    engage();
    if (bagIds.has(product.id)) {
      onOpenBag();
      return;
    }
    if (isMobile) {
      setMobileSheetProductId((cur) => (cur === product.id ? null : product.id));
    } else {
      setOpenPickers((prev) => ({ ...prev, [product.id]: !prev[product.id] }));
    }
  }

  function handleAddSingle(product: PublicProduct) {
    if (product.isSold || loadingIds.has(product.id)) return;
    engage();
    if (bagIds.has(product.id)) {
      onOpenBag();
      return;
    }
    setLoadingIds((prev) => new Set(prev).add(product.id));
    window.setTimeout(() => {
      onAddToBag([{ productId: product.id, fulfillment: getFulfillment(product.id) }]);
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(product.id);
        return next;
      });
      setJustAddedIds((prev) => new Set(prev).add(product.id));
      setOpenPickers((prev) => ({ ...prev, [product.id]: false }));
      setMobileSheetProductId((cur) => (cur === product.id ? null : cur));
      if (isMobile && !engineRef.current.reduced && navigator.vibrate) {
        navigator.vibrate(12);
      }
    }, 160);
  }

  function handleAddGroup(key: string, items: PublicProduct[]) {
    engage();
    const available = items.filter((item) => !item.isSold);
    const remaining = available.filter((item) => !bagIds.has(item.id));
    if (available.length === 0 || bundleLoading === key) return;
    if (remaining.length === 0) {
      onOpenBag();
      return;
    }
    setBundleLoading(key);
    setLoadingIds((prev) => {
      const next = new Set(prev);
      remaining.forEach((item) => next.add(item.id));
      return next;
    });
    window.setTimeout(() => {
      onAddToBag(
        remaining.map((item) => ({
          productId: item.id,
          fulfillment: getFulfillment(item.id),
        })),
      );
      setLoadingIds((prev) => {
        const next = new Set(prev);
        remaining.forEach((item) => next.delete(item.id));
        return next;
      });
      setJustAddedIds((prev) => {
        const next = new Set(prev);
        remaining.forEach((item) => next.add(item.id));
        return next;
      });
      setOpenPickers({});
      setMobileSheetProductId(null);
      setBundleLoading(null);
      if (isMobile && !engineRef.current.reduced && navigator.vibrate) {
        navigator.vibrate(12);
      }
    }, 200);
  }

  const safeActive = clamp(activeIndex, 0, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeActive] ?? null;
  const zoomedSlide = zoomedIndex !== null ? slides[zoomedIndex] ?? null : null;
  const mobileSheetProduct =
    mobileSheetProductId !== null ? productById.get(mobileSheetProductId) ?? null : null;

  const activeNum = String(safeActive + 1).padStart(2, "0");
  const totalNum = String(slides.length).padStart(2, "0");

  function renderPickerBody(product: PublicProduct, scope: string, inSheet: boolean) {
    const chosen = getFulfillment(product.id);
    const radioName = `rw-opt-${scope}-${product.id}`;
    return (
      <>
        {inSheet && (
          <div className="rw__picker-head">
            <span className="rw__picker-thumb">
              <img src={product.imageUrl} alt={product.name} />
            </span>
            <span className="rw__picker-summary">
              <strong>{product.name}</strong>
              <small>
                {formatPrice(product.priceCents)} · Size {product.size} · {product.condition}
              </small>
            </span>
            <button
              className="rw__pick-close"
              type="button"
              aria-label="Close options"
              onClick={() => setMobileSheetProductId(null)}
            >
              ×
            </button>
          </div>
        )}
        <div className="rw__fit-meta">
          <div className="rw__fit-row">
            <span>1 of 1 · Tagged {product.size}</span>
            <span>{product.condition}</span>
          </div>
          {product.measurements && <p className="rw__fit-measure">{product.measurements}</p>}
          {product.fitNote && <p className="rw__fit-measure">{product.fitNote}</p>}
        </div>
        <fieldset className="rw__opt">
          <legend className="rw__opt-name">How to claim</legend>
          <div className="rw__values">
            {FULFILLMENT_OPTIONS.map((opt) => (
              <label className="rw__pill" key={opt}>
                <input
                  type="radio"
                  name={radioName}
                  value={opt}
                  checked={chosen === opt}
                  onChange={() => {
                    engage();
                    setFulfillmentById((prev) => ({ ...prev, [product.id]: opt }));
                  }}
                />
                <span className="rw__pill-label">{opt}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button
          className="rw__confirm"
          type="button"
          onClick={() => handleAddSingle(product)}
          disabled={product.isSold || loadingIds.has(product.id)}
        >
          <span>
            {product.isSold ? "Sold out" : `Add to bag — ${formatPrice(product.priceCents)}`}
          </span>
          <span className="rw__sr"> — {product.name}</span>
        </button>
      </>
    );
  }

  function renderPairingsBlock(anchors: PublicProduct[], limit: number, labelNote: string) {
    const suggestions = getSuggestedPairings(anchors, products, limit);
    if (suggestions.length === 0) return null;
    return (
      <div className="rw__pair">
        <div className="rw__pair-head">
          <span>Pair it with</span>
          <small>{labelNote}</small>
        </div>
        <div className="rw__pair-list">
          {suggestions.map((pair) => {
            const inBag = bagIds.has(pair.id);
            return (
              <div className="rw__pair-row" key={pair.id}>
                <button
                  type="button"
                  className="rw__pair-thumb"
                  onClick={() => {
                    engage();
                    onOpenProduct(pair);
                  }}
                  aria-label={`View ${pair.name}`}
                >
                  <img src={pair.imageUrl} alt={pair.name} loading="lazy" />
                </button>
                <div className="rw__pair-info">
                  <button
                    type="button"
                    className="rw__pair-name"
                    onClick={() => {
                      engage();
                      onOpenProduct(pair);
                    }}
                  >
                    {pair.name}
                  </button>
                  <span>
                    {formatPrice(pair.priceCents, false)} · Size {pair.size}
                  </span>
                </div>
                <button
                  type="button"
                  className={`rw__pair-add${inBag ? " is-added" : ""}`}
                  aria-label={inBag ? `In bag: ${pair.name}` : `Quick add ${pair.name}`}
                  onClick={() => {
                    engage();
                    if (inBag) onOpenBag();
                    else onAddToBag([{ productId: pair.id, fulfillment: "Ship it" }]);
                  }}
                >
                  {inBag ? <Check size={14} strokeWidth={1.8} /> : <Plus size={14} strokeWidth={1.6} />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  function renderSoloPanel(product: PublicProduct) {
    const inBag = bagIds.has(product.id);
    const isSaved = savedIds.has(product.id);
    const isLoading = loadingIds.has(product.id);
    const wornIn = lookByProductId.get(product.id);
    const chosen = getFulfillment(product.id);
    const otherInBag = Array.from(bagIds).filter((id) => id !== product.id).length;
    const willUnlock = otherInBag >= minItems - 1;
    const pairings = getSuggestedPairings([product], products, 2);

    return (
      <div
        key={`${activeSlide?.key}-${panelAnimKey}`}
        className={`rw__look-panel rw__solo-panel is-in${inBag ? " is-complete" : ""}`}
        data-rw-panel={safeActive}
        data-rw-sync-key={activeSlide?.key}
      >
        {/* Mobile compact header + horizontal snap strip */}
        <div className="rw__mhead">
          <span className="rw__mhead-title">{product.name}</span>
          <span className="rw__label">
            {activeNum}/{totalNum} · 1 OF 1
          </span>
        </div>

        <div className="rw__solo-mobile">
          <div className="rw__items" role="list">
            <div className={`rw__item${inBag ? " is-added" : ""}`} role="listitem">
              <button
                type="button"
                className="rw__media"
                onClick={() => {
                  engage();
                  onOpenProduct(product);
                }}
                aria-label={`Inspect ${product.name}`}
              >
                <img src={product.imageUrl} alt={product.name} />
              </button>
              <div className="rw__info">
                <span className="rw__type">
                  {product.category} · {product.condition}
                </span>
                <button
                  type="button"
                  className="rw__name"
                  onClick={() => {
                    engage();
                    onOpenProduct(product);
                  }}
                >
                  Size {product.size} · {formatPrice(product.priceCents, false)}
                </button>
                <span className="rw__size-chip">
                  {product.measurements ? product.measurements.split("·")[0].trim() : product.photoStyle}
                </span>
              </div>
              <button
                type="button"
                className="rw__add"
                aria-label={inBag ? `In bag: ${product.name}` : `Options for ${product.name}`}
                onClick={() => togglePicker(product)}
              >
                <svg className="rw__add-plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                  <path d="M12 4v16M4 12h16" />
                </svg>
                <svg className="rw__add-check" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M4.5 12.5l5 5L19.5 7" />
                </svg>
              </button>
            </div>
            {pairings.map((pair) => {
              const pInBag = bagIds.has(pair.id);
              return (
                <div className={`rw__item${pInBag ? " is-added" : ""}`} key={pair.id} role="listitem">
                  <button
                    type="button"
                    className="rw__media"
                    onClick={() => {
                      engage();
                      onOpenProduct(pair);
                    }}
                    aria-label={`View ${pair.name}`}
                  >
                    <img src={pair.imageUrl} alt={pair.name} />
                  </button>
                  <div className="rw__info">
                    <span className="rw__type">Pair with · Optional</span>
                    <button
                      type="button"
                      className="rw__name"
                      onClick={() => {
                        engage();
                        onOpenProduct(pair);
                      }}
                    >
                      {pair.name}
                    </button>
                    <span className="rw__price">
                      <span>{formatPrice(pair.priceCents, false)}</span>
                      <span className="rw__size-chip">Size {pair.size}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    className="rw__add"
                    aria-label={pInBag ? `In bag: ${pair.name}` : `Add ${pair.name}`}
                    onClick={() => togglePicker(pair)}
                  >
                    <svg className="rw__add-plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                      <path d="M12 4v16M4 12h16" />
                    </svg>
                    <svg className="rw__add-check" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M4.5 12.5l5 5L19.5 7" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop rich single-piece spotlight */}
        <div className="rw__solo-body" ref={panelScrollRef}>
          <div className="rw__solo-top">
            <div className="rw__solo-kicker-row">
              <span className="rw__type">
                {product.category}
                {product.era ? ` · ${product.era}` : ""} · {product.photoStyle}
              </span>
              {!product.isSample ? (
                <span className="rw__mini-tag is-fresh">Just listed</span>
              ) : product.tag ? (
                <span className="rw__mini-tag">{product.tag}</span>
              ) : null}
            </div>

            <div className="rw__solo-title-row">
              <button
                type="button"
                className="rw__solo-title"
                onClick={() => {
                  engage();
                  onOpenProduct(product);
                }}
              >
                {product.name}
              </button>
              <button
                type="button"
                className={`rw__solo-heart${isSaved ? " is-saved" : ""}`}
                aria-label={isSaved ? `Unsave ${product.name}` : `Save ${product.name}`}
                aria-pressed={isSaved}
                onClick={() => {
                  engage();
                  onToggleSave(product.id);
                }}
              >
                <Heart size={17} strokeWidth={1.5} fill={isSaved ? "currentColor" : "none"} />
              </button>
            </div>

            <div className="rw__solo-price-row">
              <strong>{product.isSold ? "Sold" : formatPrice(product.priceCents)}</strong>
              {product.brand && <span>{product.brand}</span>}
            </div>
          </div>

          <div className="rw__solo-specs">
            <div>
              <span>SIZE</span>
              <strong>{product.size}</strong>
            </div>
            <div>
              <span>CONDITION</span>
              <strong>{product.condition}</strong>
            </div>
            <div>
              <span>STOCK</span>
              <strong>{product.isSold ? "Sold" : "1 of 1"}</strong>
            </div>
          </div>

          {(product.measurements || product.fitNote) && (
            <div className="rw__solo-measure">
              <Ruler size={14} strokeWidth={1.5} />
              <div>
                {product.measurements && <p>{product.measurements}</p>}
                {product.fitNote && <small>{product.fitNote}</small>}
              </div>
            </div>
          )}

          {product.stylingNote && (
            <div className="rw__solo-tip">
              <span>HOW TO WEAR IT</span>
              <p>{product.stylingNote}</p>
            </div>
          )}

          <div className="rw__solo-links">
            {wornIn ? (
              <button
                type="button"
                className="rw__chip-link is-accent"
                onClick={() => {
                  engage();
                  switchMode("looks", wornIn.index);
                }}
              >
                <User size={13} strokeWidth={1.6} />
                See on model ↗
              </button>
            ) : (
              <span className="rw__chip-muted">No model · {product.photoStyle}</span>
            )}
            <button
              type="button"
              className="rw__chip-link"
              onClick={() => {
                engage();
                onOpenFitBuilder(product);
              }}
            >
              <Layers size={13} strokeWidth={1.6} />
              Style a fit
            </button>
            <button
              type="button"
              className="rw__chip-link"
              onClick={() => {
                engage();
                onOpenProduct(product);
              }}
            >
              Details
            </button>
          </div>

          {!product.isSold && !inBag && (
            <fieldset className="rw__opt rw__solo-opt">
              <legend className="rw__opt-name">How to claim</legend>
              <div className="rw__values">
                {FULFILLMENT_OPTIONS.map((opt) => (
                  <label className="rw__pill" key={opt}>
                    <input
                      type="radio"
                      name={`rw-solo-opt-${product.id}`}
                      value={opt}
                      checked={chosen === opt}
                      onChange={() => {
                        engage();
                        setFulfillmentById((prev) => ({ ...prev, [product.id]: opt }));
                      }}
                    />
                    <span className="rw__pill-label">{opt}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {renderPairingsBlock([product], 2, "Optional · From the rack")}
        </div>

        <div className="rw__bundle has-rule">
          <div className="rw__bundle-row">
            <div className="rw__bundle-copy">
              <span className="rw__bundle-title">
                {inBag
                  ? "Saved in your bag"
                  : willUnlock
                    ? `Unlocks ${pct}% bundle off`
                    : "Sold solo · No pair needed"}
              </span>
              <span className="rw__bundle-note">
                {willUnlock
                  ? `Mix & match ${minItems}+ pieces automatically saves ${pct}%`
                  : `Pair with any 2nd piece from the rack for ${pct}% off`}
              </span>
            </div>
            {!product.isSold && (
              <div className="rw__bundle-price">
                <strong>{formatPrice(product.priceCents)}</strong>
              </div>
            )}
          </div>

          <button
            className={`rw__cta${isLoading ? " is-loading" : ""}`}
            type="button"
            data-rw-all=""
            disabled={product.isSold}
            onClick={() => handleAddSingle(product)}
          >
            <span className="rw__cta-add">
              {product.isSold ? "Sold out" : `Add piece to bag — ${formatPrice(product.priceCents)}`}
            </span>
            <span className="rw__cta-m">
              {product.isSold ? "Sold out" : `Add to bag — ${formatPrice(product.priceCents)}`}
            </span>
            <span className="rw__cta-done">In your bag · View bag</span>
            <svg className="rw__cta-arrow" width="22" height="12" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <path d="M1 7h24M19 1l6 6-6 6" />
            </svg>
            <svg className="rw__cta-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 3a9 9 0 1 1-9 9" />
            </svg>
          </button>
        </div>
      </div>
    );
  }

  function renderLookPanel(look: PublicLook) {
    const lookItems = look.pins
      .map((pin) => productById.get(pin.productId))
      .filter((item): item is PublicProduct => Boolean(item));
    const availableItems = lookItems.filter((item) => !item.isSold);
    const isMultiBundle = availableItems.length >= minItems;
    const rawSum = availableItems.reduce((sum, item) => sum + item.priceCents, 0);
    const discountedSum = isMultiBundle
      ? rawSum - Math.round(rawSum * settings.bundleDiscountRate)
      : rawSum;
    const isComplete =
      availableItems.length > 0 && availableItems.every((item) => bagIds.has(item.id));
    const isSoloLook = lookItems.length === 1;
    const ctaKey = `l-${look.id}`;

    const ctaDesktopLabel =
      lookItems.length === 0
        ? "Explore the rack"
        : availableItems.length === 0
          ? "All pieces claimed"
          : availableItems.length === 1
          ? `Add piece to bag — ${formatPrice(rawSum)}`
          : availableItems.length === 2
            ? "Add both pieces to bag"
            : `Add all ${availableItems.length} to bag`;

    const ctaMobileLabel =
      lookItems.length === 0
        ? "Explore rack"
        : availableItems.length === 0
          ? "Sold out"
          : availableItems.length === 1
          ? `Add piece — ${formatPrice(rawSum)}`
          : availableItems.length === 2
            ? `Add both — ${formatPrice(discountedSum)}`
            : `Add all ${availableItems.length} — ${formatPrice(discountedSum)}`;

    return (
      <div
        key={`${activeSlide?.key}-${panelAnimKey}`}
        className={`rw__look-panel is-in${isComplete ? " is-complete" : ""}`}
        data-rw-panel={safeActive}
        data-rw-sync-key={activeSlide?.key}
      >
        <div className="rw__mhead">
          <span className="rw__mhead-title">{look.name}</span>
          <span className="rw__label">
            {isSoloLook
              ? "1 piece · Solo"
              : `${lookItems.length} ${lookItems.length === 1 ? "piece" : "pieces"}`}
          </span>
        </div>

        <div className="rw__look-scroll" ref={panelScrollRef}>
          {(look.modelNote || look.lookType === "flatlay") && (
            <p className="rw__model-note">
              {look.lookType === "flatlay"
                ? "Flat-lay edit · No model needed"
                : look.modelNote}
            </p>
          )}

          <ul className="rw__items" role="list">
            {lookItems.map((item, idx) => {
              const num = idx + 1;
              const isAdded = bagIds.has(item.id);
              const isLoading = loadingIds.has(item.id);
              const isPicking = isMobile
                ? mobileSheetProductId === item.id
                : Boolean(openPickers[item.id]) && !isAdded;
              const isHot = hotPin === num;
              const pickerId = `rw-picker-${look.id}-${item.id}`;
              const metaParts = [item.category, item.era || item.condition].filter(Boolean);

              return (
                <li
                  key={item.id}
                  className={`rw__item${isHot ? " is-hot" : ""}${
                    isPicking ? " is-picking" : ""
                  }${isLoading ? " is-loading" : ""}${isAdded ? " is-added" : ""}${
                    justAddedIds.has(item.id) ? " is-just-added" : ""
                  }${item.isSold ? " is-sold" : ""}`}
                  data-rw-card={num}
                  style={{ "--i": num } as CSSProperties}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") highlightPin(num, false);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") highlightPin(null, false);
                  }}
                >
                  {item.tag && !item.isSold && (
                    <span className="rw__tag">
                      <span className="rw__tag-text">{item.tag}</span>
                    </span>
                  )}
                  <button
                    className="rw__media"
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => {
                      engage();
                      onOpenProduct(item);
                    }}
                  >
                    <img src={item.imageUrl} alt={item.name} loading="eager" />
                    <span className="rw__num">{num}</span>
                  </button>

                  <div className="rw__info">
                    <span className="rw__type">{metaParts.join(" · ")}</span>
                    <button
                      className="rw__name"
                      type="button"
                      onClick={() => {
                        engage();
                        onOpenProduct(item);
                      }}
                    >
                      {item.name}
                    </button>
                    <span className="rw__price">
                      <span>{item.isSold ? "Sold" : formatPrice(item.priceCents)}</span>
                      <span className="rw__size-chip">Size {item.size}</span>
                    </span>
                  </div>

                  <button
                    className="rw__add"
                    type="button"
                    disabled={item.isSold}
                    aria-expanded={isAdded || item.isSold ? undefined : isPicking}
                    aria-controls={isAdded || item.isSold ? undefined : pickerId}
                    aria-label={
                      item.isSold
                        ? `Sold: ${item.name}`
                        : isAdded
                          ? `In your bag: ${item.name}`
                          : `Add to bag: ${item.name}`
                    }
                    onClick={() => togglePicker(item)}
                  >
                    <svg className="rw__add-plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                      <path d="M12 4v16M4 12h16" />
                    </svg>
                    <svg className="rw__add-check" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M4.5 12.5l5 5L19.5 7" />
                    </svg>
                    <svg className="rw__add-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M12 3a9 9 0 1 1-9 9" />
                    </svg>
                  </button>

                  {!isMobile && isPicking && (
                    <div className="rw__picker" id={pickerId} data-rw-picker="">
                      {renderPickerBody(item, `inline-${look.id}`, false)}
                    </div>
                  )}
                </li>
              );
            })}
            {lookItems.length === 0 && (
              <li className="rw__empty-look">
                {look.pins.length === 0
                  ? "Style look · no pieces tagged. Browse the full rack to claim 1-of-1 finds."
                  : "All tagged pieces for this look were removed."}
              </li>
            )}
          </ul>

          {/* Honest styling disclosure so buyers never wonder about unlisted garments on the model */}
          {(look.styledWith || look.stylingNote) && (
            <div className="rw__look-notes">
              {look.styledWith && (
                <p className="rw__styled-with">
                  <strong>Not for sale:</strong> {look.styledWith}
                </p>
              )}
              {look.stylingNote && lookItems.length <= 2 && (
                <p className="rw__styling-line">
                  <Sparkles size={12} strokeWidth={1.6} />
                  <span>{look.stylingNote}</span>
                </p>
              )}
            </div>
          )}

          {/* For 1- or 2-piece looks, offer optional rack pairings clearly marked "Not in photo" */}
          {lookItems.length > 0 && lookItems.length < 3 && (
            <div className="rw__look-pair-wrap">
              {renderPairingsBlock(
                lookItems,
                lookItems.length === 1 ? 2 : 1,
                "Not in photo · Optional",
              )}
            </div>
          )}
        </div>

        <div className="rw__bundle has-rule">
          <div className="rw__bundle-row">
            <div className="rw__bundle-copy">
              <span className="rw__bundle-title">
                {lookItems.length === 0
                  ? "Style look"
                  : availableItems.length === 0
                    ? "Look claimed"
                    : availableItems.length === 1
                      ? isSoloLook
                        ? "Solo piece · 1 of 1"
                        : `1 of ${lookItems.length} left`
                      : availableItems.length === 2
                        ? `Pair both & save ${pct}%`
                        : "Buy solo or bundle"}
              </span>
              <span className="rw__bundle-note">
                {lookItems.length === 0
                  ? "Editorial look · explore the rack for available pieces"
                  : availableItems.length === 0
                    ? "Every 1-of-1 piece found a home"
                    : isMultiBundle
                      ? `Any ${minItems}+ save ${pct}% · Or buy solo`
                      : `Mix with any 2nd piece for ${pct}% off`}
              </span>
            </div>
            {availableItems.length > 0 && (
              <div className="rw__bundle-price">
                {isMultiBundle && <s>{formatPrice(rawSum)}</s>}
                <strong>{formatPrice(discountedSum)}</strong>
              </div>
            )}
          </div>

          <button
            className={`rw__cta${bundleLoading === ctaKey ? " is-loading" : ""}`}
            type="button"
            data-rw-all=""
            disabled={lookItems.length > 0 && availableItems.length === 0}
            onClick={() => {
              if (lookItems.length === 0) {
                document.getElementById("rack")?.scrollIntoView({ behavior: "smooth" });
              } else {
                handleAddGroup(ctaKey, lookItems);
              }
            }}
          >
            <span className="rw__cta-add">{ctaDesktopLabel}</span>
            <span className="rw__cta-m">{ctaMobileLabel}</span>
            <span className="rw__cta-done">
              {availableItems.length === 1 ? "In your bag · View bag" : "In your bag · View"}
            </span>
            <svg className="rw__cta-arrow" width="22" height="12" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <path d="M1 7h24M19 1l6 6-6 6" />
            </svg>
            <svg className="rw__cta-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 3a9 9 0 1 1-9 9" />
            </svg>
          </button>
        </div>
      </div>
    );
  }

  const activeLookCount =
    activeSlide?.kind === "look"
      ? activeSlide.look.pins.filter((p) => productById.has(p.productId)).length
      : 1;

  const panelRightLabel =
    activeSlide?.kind === "piece"
      ? "1 OF 1"
      : activeLookCount === 1
        ? "1 FOR SALE · SOLO"
        : `${activeLookCount} FOR SALE`;

  return (
    <section
      id="runway"
      ref={sectionRef}
      className="rw rw--add-icon rw--popup rw--list has-dividers has-border"
      style={SECTION_TOKENS}
      aria-label="Featured thrift 3D showcase"
    >
      <div className="rw__sticky">
        <div className="rw__grid">
          {/* Stage column (right on desktop, top on mobile) */}
          <div className="rw__left">
            {/* Minimal mode switcher: Solo Pieces (no model/pair needed) vs Styled Looks */}
            <div className="rw__mode-bar" role="tablist" aria-label="Stage view">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "pieces"}
                className={`rw__mode-btn${mode === "pieces" ? " is-active" : ""}`}
                onClick={() => switchMode("pieces", 0)}
              >
                Solo pieces <span>{featuredPieces.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "looks"}
                className={`rw__mode-btn${mode === "looks" ? " is-active" : ""}`}
                onClick={() => switchMode("looks", 0)}
              >
                Styled looks <span>{looks.length}</span>
              </button>
            </div>

            <div className="rw__head">
              <div className="rw__intro">
                <h1 className="rw__title">
                  {isPiecesMode ? "Shop the Drop." : "Styled on Stage."}
                </h1>
                <p className="rw__sub">
                  {isPiecesMode
                    ? `Single 1-of-1 finds — no matching pair or model needed. Mix any ${minItems}+ for ${pct}% off.`
                    : "1, 2 or 3 pieces for sale per look. Hover a piece or tap the model to see exact pins."}
                </p>
              </div>
              <span className="rw__sr" aria-live="polite" aria-atomic="true">
                {liveText}
              </span>
            </div>

            <div
              className="rw__stage"
              ref={stageRef}
              tabIndex={0}
              role="region"
              aria-roledescription="carousel"
              aria-label="Featured thrift carousel — use arrow keys or swipe to turn"
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  moveTo(Math.round(engineRef.current.target) + 1);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  moveTo(Math.round(engineRef.current.target) - 1);
                }
              }}
            >
              <div className="rw__actors" ref={actorsRef}>
                {bodySlots.map(({ a, slideIndex, slide, isClone }) => {
                  const foot =
                    slide.kind === "look" && slide.isCutout ? footOffsets[slide.key] ?? 0 : 0;
                  return (
                    <span
                      key={`${slide.key}-${a}`}
                      className={`rw__model${slide.kind === "piece" ? " is-piece" : ""}${
                        slide.isCutout ? "" : " is-framed"
                      }`}
                      data-rw-model=""
                      data-index={slideIndex}
                      data-body={a}
                      data-rw-clone={isClone ? "" : undefined}
                      aria-hidden="true"
                      style={{ "--rw-foot": String(foot) } as CSSProperties}
                    >
                      <span className="rw__shadow" />
                      <span
                        className="rw__figure"
                        style={{ "--rw-ar": String(aspectRatio) } as CSSProperties}
                      >
                        <span className="rw__art">
                          <img
                            src={slide.imageUrl}
                            srcSet={
                              slide.imageLgUrl !== slide.imageUrl
                                ? `${slide.imageUrl} 540w, ${slide.imageLgUrl} 900w`
                                : undefined
                            }
                            sizes="(min-width: 1800px) 540px, (min-width: 750px) 440px, 320px"
                            loading={isClone ? "lazy" : "eager"}
                            decoding="async"
                            width={slide.kind === "piece" ? 640 : 900}
                            height={slide.kind === "piece" ? 800 : 1600}
                            draggable={false}
                            data-model-image=""
                            alt={slide.name}
                          />
                          <button
                            className="rw__hit"
                            data-rw-go={slideIndex}
                            type="button"
                            aria-label={`${slide.kind === "piece" ? "Piece" : "Look"} ${
                              slideIndex + 1
                            }: ${slide.name}`}
                            tabIndex={-1}
                            onClick={() => {
                              const r = rankOf(a);
                              if (r === 0) openPopup();
                              else if (Math.abs(r) < totalBodies / 2) {
                                moveTo(Math.round(engineRef.current.target) + r);
                              }
                            }}
                          />
                        </span>
                      </span>
                    </span>
                  );
                })}
              </div>

              <div className="rw__heroes">
                {slides.map((slide, i) => {
                  const isOn = i === safeActive;
                  const foot =
                    slide.kind === "look" && slide.isCutout ? footOffsets[slide.key] ?? 0 : 0;
                  const resolvedPins =
                    slide.kind === "look"
                      ? slide.look.pins
                          .map((pin) => ({ pin, product: productById.get(pin.productId) }))
                          .filter(
                            (entry): entry is { pin: typeof entry.pin; product: PublicProduct } =>
                              Boolean(entry.product),
                          )
                      : [];
                  return (
                    <span
                      key={slide.key}
                      ref={(el) => {
                        heroRefs.current[i] = el;
                      }}
                      className={`rw__hero${isOn ? " is-on" : ""}${
                        slide.kind === "piece" ? " is-piece" : ""
                      }${slide.isCutout ? "" : " is-framed"}`}
                      data-rw-hero=""
                      data-index={i}
                      data-rw-sync-key={slide.key}
                      aria-hidden={!isOn}
                      style={{ "--rw-foot": String(foot) } as CSSProperties}
                    >
                      <span className="rw__morph">
                        <span className="rw__shadow" />
                        <span
                          className="rw__figure"
                          style={{ "--rw-ar": String(aspectRatio) } as CSSProperties}
                        >
                          <span className="rw__art">
                            <img
                              src={slide.imageUrl}
                              srcSet={
                                slide.imageLgUrl !== slide.imageUrl
                                  ? `${slide.imageUrl} 540w, ${slide.imageLgUrl} 900w`
                                  : undefined
                              }
                              sizes="(min-width: 1800px) 540px, (min-width: 750px) 440px, 320px"
                              loading="eager"
                              decoding="async"
                              width={slide.kind === "piece" ? 640 : 900}
                              height={slide.kind === "piece" ? 800 : 1600}
                              draggable={false}
                              data-model-image=""
                              alt={slide.name}
                            />
                            <button
                              className="rw__zoom"
                              data-rw-zoom=""
                              type="button"
                              aria-label={`View ${slide.kind}: ${slide.name}`}
                              tabIndex={isOn ? 0 : -1}
                              onClick={openPopup}
                            />
                            {resolvedPins.length > 0 && (
                              <span
                                className={`rw__pins${
                                  isOn && hotPin !== null ? " has-hover-pin" : ""
                                }`}
                              >
                                {resolvedPins.map(({ pin, product }, idx) => {
                                  const num = idx + 1;
                                  const isHot = isOn && hotPin === num;
                                  return (
                                    <button
                                      key={product.id}
                                      className={`rw__pin${pin.x > 58 ? " is-left" : ""}${
                                        isHot ? " is-hot" : ""
                                      }`}
                                      type="button"
                                      data-rw-pin={num}
                                      data-tip={`${product.name} · ${
                                        product.isSold
                                          ? "Sold"
                                          : formatPrice(product.priceCents, false)
                                      }`}
                                      style={
                                        {
                                          left: `${pin.x}%`,
                                          top: `${pin.y}%`,
                                          "--pi": num,
                                        } as CSSProperties
                                      }
                                      aria-label={`${num}: ${product.name}`}
                                      tabIndex={-1}
                                    >
                                      <span className="rw__pin-dot">{num}</span>
                                    </button>
                                  );
                                })}
                              </span>
                            )}
                          </span>
                        </span>
                      </span>
                    </span>
                  );
                })}
              </div>

              <span className="rw__sweep" aria-hidden="true" />
              <span className="rw__cursor" ref={cursorRef} aria-hidden="true">
                <span className="rw__cursor-in">
                  <span className="rw__cursor-label rw__cursor-drag">Drag</span>
                  <span className="rw__cursor-label rw__cursor-view">View</span>
                </span>
              </span>
              <span className="rw__walk" aria-hidden="true">
                <span className="rw__walk-line" />
              </span>
            </div>

            <div className="rw__controls">
              <button
                className="rw__icon"
                data-rw-prev=""
                type="button"
                aria-label={isPiecesMode ? "Previous piece" : "Previous look"}
                onClick={() => moveTo(Math.round(engineRef.current.target) - 1)}
              >
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M25 7H1M7 1L1 7l6 6" />
                </svg>
              </button>

              <div className="rw__ticks">
                {slides.map((slide, i) => {
                  const num = String(i + 1).padStart(2, "0");
                  return (
                    <button
                      key={slide.key}
                      ref={(el) => {
                        tickRefs.current[i] = el;
                      }}
                      className={`rw__tick${i < safeActive ? " is-past" : ""}`}
                      data-rw-tick={i}
                      type="button"
                      aria-current={i === safeActive ? "true" : "false"}
                      aria-label={`${slide.kind === "piece" ? "Piece" : "Look"} ${i + 1}: ${
                        slide.name
                      }`}
                      onClick={() => go(i)}
                    >
                      <span className="rw__tick-bar" />
                      <span className="rw__tick-label">
                        {num}
                        <span className="rw__tick-name">&nbsp;&nbsp;{slide.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                className="rw__icon rw__auto"
                data-rw-auto=""
                type="button"
                aria-pressed={playing}
                aria-label={playing ? "Pause autoplay" : "Play autoplay"}
                onClick={() => {
                  if (!engineRef.current.playing) engineRef.current.engaged = false;
                  setPlay(!engineRef.current.playing);
                }}
              >
                <svg className="rw__play-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5v15l12.5-7.5z" />
                </svg>
                <svg className="rw__pause-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M6.5 4.5h3.5v15H6.5zM14 4.5h3.5v15H14z" />
                </svg>
              </button>

              <button
                className="rw__icon"
                data-rw-next=""
                type="button"
                aria-label={isPiecesMode ? "Next piece" : "Next look"}
                onClick={() => moveTo(Math.round(engineRef.current.target) + 1)}
              >
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M1 7h24M19 1l6 6-6 6" />
                </svg>
              </button>
            </div>

            {/* FLIP zoom lightbox */}
            <div
              className="rw__lb"
              ref={lbRef}
              role="region"
              aria-label="Zoom view"
              aria-hidden="true"
            >
              <div className="rw__lb-stage" ref={lbStageRef} />
              <div className="rw__lb-top">
                <p className="rw__lb-cap">
                  <span className="rw__lb-kicker">
                    {zoomedIndex !== null
                      ? `${zoomedSlide?.kind === "piece" ? "Piece" : "Look"} ${String(
                          zoomedIndex + 1,
                        ).padStart(2, "0")}`
                      : ""}
                  </span>
                  <span className="rw__lb-name">{zoomedSlide?.name ?? ""}</span>
                </p>
                <div className="rw__lb-actions">
                  {zoomedSlide?.kind === "piece" && (
                    <button
                      className="rw__lb-share rw__lb-share--text"
                      type="button"
                      onClick={() => {
                        const prod = zoomedSlide.product;
                        closePopup(true);
                        onOpenProduct(prod);
                      }}
                    >
                      <span>Full details</span>
                    </button>
                  )}
                  {zoomedSlide && (
                    <button
                      className="rw__lb-share"
                      type="button"
                      aria-label={`Share ${zoomedSlide.name}`}
                      onClick={() =>
                        zoomedSlide.kind === "look"
                          ? onShareLook(zoomedSlide.look)
                          : onShareProduct(zoomedSlide.product)
                      }
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
                        <path d="M16 6l-4-4-4 4" />
                        <path d="M12 2v13" />
                      </svg>
                      <span>Share</span>
                    </button>
                  )}
                  <button
                    className="rw__lb-close"
                    ref={lbCloseRef}
                    type="button"
                    aria-label="Close"
                    onClick={() => closePopup()}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                </div>
              </div>
              <p className="rw__lb-hint">
                {zoomedSlide?.kind === "piece"
                  ? `${zoomedSlide.product.photoStyle} · Size ${zoomedSlide.product.size} · ${zoomedSlide.product.condition}`
                  : "Only pinned pieces are for sale · Tap a dot to highlight"}
              </p>
            </div>
          </div>

          {/* Left-hand synced panel (docked bottom on mobile) */}
          <aside
            className="rw__panel has-rule"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") engineRef.current.panelHover = true;
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") {
                engineRef.current.panelHover = false;
                restartBar();
                highlightPin(null, false);
              }
            }}
          >
            <div className="rw__panel-inner">
              <div className="rw__panel-head">
                <div className="rw__panel-head-left">
                  <span className="rw__panel-index">
                    {activeNum} / {totalNum}
                    {activeSlide?.kind === "look" ? ` · ${activeSlide.name}` : " · SOLO FIND"}
                  </span>
                  <h2 className="rw__panel-title">
                    {isPiecesMode ? "Featured piece" : "In this look"}
                  </h2>
                </div>
                <span className="rw__label" ref={piecesRef} data-rw-pieces="">
                  {panelRightLabel}
                </span>
              </div>

              {activeSlide?.kind === "piece"
                ? renderSoloPanel(activeSlide.product)
                : activeSlide?.kind === "look"
                  ? renderLookPanel(activeSlide.look)
                  : null}
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile bottom-sheet picker portaled to body */}
      {mounted &&
        isMobile &&
        mobileSheetProduct &&
        createPortal(
          <div
            className="rw-sheet-host is-open"
            role="dialog"
            aria-modal="true"
            aria-label={`Claim ${mobileSheetProduct.name}`}
          >
            <button
              className="rw__pick-scrim"
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setMobileSheetProductId(null)}
            />
            <div className="rw__picker rw__picker--sheet" data-rw-picker="">
              {renderPickerBody(mobileSheetProduct, "sheet", true)}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
