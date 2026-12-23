"use client";

// Guest seller uploads: single piece (with bg cleanup) or pinned try-on look.
import {
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Layers,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type MouseEvent,
} from "react";
import {
  CATEGORIES,
  CONDITIONS,
  ERAS,
  PHOTO_STYLES,
  buildSocialCaption,
  formatPrice,
  measurementPlaceholder,
  type LookPin,
  type PhotoStyle,
  type PublicLook,
  type PublicProduct,
} from "@/lib/catalog";
import { removePlainBackground } from "@/lib/image-tools";

export type UploadTab = "piece" | "look";

type Props = {
  open: boolean;
  initialTab: UploadTab;
  products: PublicProduct[];
  maxImageMb: number;
  onClose: () => void;
  onProductCreated: (product: PublicProduct, manageToken: string) => void;
  onLookCreated: (look: PublicLook, manageToken: string) => void;
  onViewProduct: (product: PublicProduct) => void;
  onViewPieceOnStage: (product: PublicProduct) => void;
  onViewLook: (look: PublicLook) => void;
  onOpenFitBuilder: (seed?: PublicProduct) => void;
  onToast: (msg: string) => void;
  signedInEmail?: string | null;
};

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_EXTRA_PHOTOS = 5;
const DEFAULT_PIN_SPOTS = [
  { x: 50, y: 32 },
  { x: 54, y: 60 },
  { x: 44, y: 86 },
  { x: 35, y: 45 },
];

export default function UploadModal({
  open,
  initialTab,
  products,
  maxImageMb,
  onClose,
  onProductCreated,
  onLookCreated,
  onViewProduct,
  onViewPieceOnStage,
  onViewLook,
  onOpenFitBuilder,
  onToast,
  signedInEmail,
}: Props) {
  const [tab, setTab] = useState<UploadTab>(initialTab);
  const maxBytes = maxImageMb * 1024 * 1024;

  // Piece upload state
  const [pieceFile, setPieceFile] = useState<File | null>(null);
  const [pieceOrigFile, setPieceOrigFile] = useState<File | null>(null);
  const [piecePreview, setPiecePreview] = useState<string | null>(null);
  const [pieceCutout, setPieceCutout] = useState(false);
  const [pieceBgBusy, setPieceBgBusy] = useState(false);
  const [pieceBgNote, setPieceBgNote] = useState("");
  const [extraPhotos, setExtraPhotos] = useState<{ file: File; preview: string }[]>([]);
  const extraPreviewsRef = useRef<string[]>([]);
  const [photoStyle, setPhotoStyle] = useState<PhotoStyle>("Flat-lay");
  const [pieceCategory, setPieceCategory] = useState("");
  const [pieceFeatured, setPieceFeatured] = useState(true);
  const [pieceDrag, setPieceDrag] = useState(false);
  const [pieceBusy, setPieceBusy] = useState(false);
  const [pieceError, setPieceError] = useState("");
  const [pieceSuccess, setPieceSuccess] = useState<PublicProduct | null>(null);
  const [pieceFormKey, setPieceFormKey] = useState(0);
  const [savedEmail, setSavedEmail] = useState("");
  const [savedHandle, setSavedHandle] = useState("");

  // Look builder state
  const [lookFile, setLookFile] = useState<File | null>(null);
  const [lookOrigFile, setLookOrigFile] = useState<File | null>(null);
  const [lookPreview, setLookPreview] = useState<string | null>(null);
  const [lookBgBusy, setLookBgBusy] = useState(false);
  const [lookBgNote, setLookBgNote] = useState("");
  const [lookType, setLookType] = useState<"tryon" | "flatlay" | "model">("tryon");
  const [lookName, setLookName] = useState("");
  const [lookStyledWith, setLookStyledWith] = useState("");
  const [lookModelNote, setLookModelNote] = useState("");
  const [lookStylingNote, setLookStylingNote] = useState("");
  const [lookCutout, setLookCutout] = useState(false);
  const [lookPins, setLookPins] = useState<LookPin[]>([]);
  const [activePinIdx, setActivePinIdx] = useState<number>(0);
  const [lookSearch, setLookSearch] = useState("");
  const [lookBusy, setLookBusy] = useState(false);
  const [lookError, setLookError] = useState("");
  const [lookSuccess, setLookSuccess] = useState<PublicLook | null>(null);

  useEffect(() => {
    if (!open) return;
    // Reset transient upload form state on each open.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(initialTab);
    setPieceError("");
    setLookError("");
    setPieceBgNote("");
    setLookBgNote("");
    setPieceSuccess(null);
    setLookSuccess(null);
    try {
      setSavedEmail(localStorage.getItem("reworn.sellerEmail") || "");
      setSavedHandle(localStorage.getItem("reworn.sellerHandle") || "");
    } catch {
      // Ignore storage failures.
    }
  }, [open, initialTab]);

  useEffect(() => {
    return () => {
      if (piecePreview) URL.revokeObjectURL(piecePreview);
    };
  }, [piecePreview]);

  useEffect(() => {
    extraPreviewsRef.current = extraPhotos.map((p) => p.preview);
  }, [extraPhotos]);

  useEffect(() => {
    return () => {
      extraPreviewsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    return () => {
      if (lookPreview) URL.revokeObjectURL(lookPreview);
    };
  }, [lookPreview]);

  const filteredRack = useMemo(() => {
    const q = lookSearch.trim().toLowerCase();
    return products
      .filter((p) => !p.isSold)
      .filter((p) => !q || `${p.name} ${p.category} ${p.size}`.toLowerCase().includes(q))
      .slice(0, 28);
  }, [products, lookSearch]);

  if (!open) return null;

  function validPhoto(file: File, onError: (msg: string) => void) {
    if (!ALLOWED_TYPES.includes(file.type) || file.size > maxBytes) {
      onError(`Please choose a JPG, PNG, or WebP image under ${maxImageMb} MB.`);
      return false;
    }
    return true;
  }

  function pickFile(file: File | undefined, kind: "piece" | "look") {
    if (!file) return;
    if (!validPhoto(file, kind === "look" ? setLookError : setPieceError)) return;
    const url = URL.createObjectURL(file);
    if (kind === "piece") {
      setPieceError("");
      setPieceBgNote("");
      setPieceFile(file);
      setPieceOrigFile(file);
      setPiecePreview(url);
      setPieceCutout(false);
    } else {
      setLookError("");
      setLookBgNote("");
      setLookFile(file);
      setLookOrigFile(file);
      setLookPreview(url);
      setLookCutout(false);
    }
  }

  function pickExtraFiles(files: FileList | File[] | null | undefined) {
    if (!files || files.length === 0) return;
    const added: { file: File; preview: string }[] = [];
    let error = "";
    for (const file of Array.from(files)) {
      if (extraPhotos.length + added.length >= MAX_EXTRA_PHOTOS) {
        error = `You can add up to ${MAX_EXTRA_PHOTOS + 1} photos per piece.`;
        break;
      }
      if (!validPhoto(file, (m) => { error = m; })) continue;
      added.push({ file, preview: URL.createObjectURL(file) });
    }
    setPieceError(error);
    if (added.length) setExtraPhotos((prev) => [...prev, ...added].slice(0, MAX_EXTRA_PHOTOS));
  }

  function removeExtraPhoto(index: number) {
    const removed = extraPhotos[index];
    if (removed) URL.revokeObjectURL(removed.preview);
    setExtraPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCleanBg(kind: "piece" | "look") {
    const src = kind === "piece" ? pieceOrigFile || pieceFile : lookOrigFile || lookFile;
    if (!src) return;
    if (kind === "piece") {
      setPieceBgBusy(true);
      setPieceBgNote("");
    } else {
      setLookBgBusy(true);
      setLookBgNote("");
    }
    try {
      const result = await removePlainBackground(src);
      if (result.ok && result.file) {
        const url = URL.createObjectURL(result.file);
        if (kind === "piece") {
          setPieceFile(result.file);
          setPiecePreview(url);
          setPieceCutout(true);
          setPieceBgNote(result.message);
        } else {
          setLookFile(result.file);
          setLookPreview(url);
          setLookCutout(true);
          setLookBgNote(result.message);
        }
      } else {
        if (result.message.includes("already has a transparent")) {
          if (kind === "piece") setPieceCutout(true);
          else setLookCutout(true);
        }
        if (kind === "piece") setPieceBgNote(result.message);
        else setLookBgNote(result.message);
      }
    } finally {
      if (kind === "piece") setPieceBgBusy(false);
      else setLookBgBusy(false);
    }
  }

  function undoCleanBg(kind: "piece" | "look") {
    if (kind === "piece" && pieceOrigFile) {
      setPieceFile(pieceOrigFile);
      setPiecePreview(URL.createObjectURL(pieceOrigFile));
      setPieceCutout(false);
      setPieceBgNote("Restored original photo.");
    } else if (kind === "look" && lookOrigFile) {
      setLookFile(lookOrigFile);
      setLookPreview(URL.createObjectURL(lookOrigFile));
      setLookCutout(false);
      setLookBgNote("Restored original photo.");
    }
  }

  function onDropPiece(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setPieceDrag(false);
    pickFile(e.dataTransfer.files?.[0], "piece");
  }

  function resetPieceForm() {
    setPieceSuccess(null);
    setPieceFile(null);
    setPieceOrigFile(null);
    setPiecePreview(null);
    setPieceCutout(false);
    setPieceBgNote("");
    extraPhotos.forEach((p) => URL.revokeObjectURL(p.preview));
    setExtraPhotos([]);
    setPhotoStyle("Flat-lay");
    setPieceCategory("");
    setPieceFeatured(true);
    setPieceError("");
    setPieceFormKey((k) => k + 1);
  }

  function resetLookForm() {
    setLookSuccess(null);
    setLookFile(null);
    setLookOrigFile(null);
    setLookPreview(null);
    setLookBgNote("");
    setLookType("tryon");
    setLookName("");
    setLookStyledWith("");
    setLookModelNote("");
    setLookStylingNote("");
    setLookCutout(false);
    setLookPins([]);
    setActivePinIdx(0);
    setLookError("");
  }

  async function handlePieceSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pieceFile) {
      setPieceError("Add a photo of your thrifted piece first.");
      return;
    }
    setPieceError("");
    setPieceBusy(true);
    try {
      const form = new FormData(e.currentTarget);
      form.set("image", pieceFile);
      form.delete("secondaryImage");
      form.delete("photos");
      extraPhotos.forEach((p) => form.append("photos", p.file));
      form.set("photoStyle", photoStyle);
      if (!String(form.get("contactEmail") || "").trim() && signedInEmail) {
        form.set("contactEmail", signedInEmail);
      }
      form.set("isCutout", String(pieceCutout));
      form.set("isFeatured", String(pieceFeatured));
      const email = String(form.get("contactEmail") || "").trim();
      const handle = String(form.get("instagramHandle") || "").trim();
      const res = await fetch("/api/products", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not publish your piece.");
      try {
        if (email) localStorage.setItem("reworn.sellerEmail", email);
        localStorage.setItem("reworn.sellerHandle", handle);
      } catch {
        // Ignore storage errors.
      }
      setSavedEmail(email);
      setSavedHandle(handle);
      onProductCreated(data.product as PublicProduct, data.manageToken as string);
      setPieceSuccess(data.product as PublicProduct);
    } catch (err) {
      setPieceError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setPieceBusy(false);
    }
  }

  function toggleLookProduct(productId: number) {
    setLookError("");
    setLookPins((prev) => {
      const existing = prev.findIndex((p) => p.productId === productId);
      if (existing >= 0) {
        const next = prev.filter((p) => p.productId !== productId);
        setActivePinIdx(Math.max(0, Math.min(activePinIdx, next.length - 1)));
        return next;
      }
      if (prev.length >= 4) {
        setLookError("Each look holds up to 4 pinned pieces.");
        return prev;
      }
      const spot = DEFAULT_PIN_SPOTS[prev.length] ?? { x: 50, y: 50 };
      const next = [...prev, { productId, x: spot.x, y: spot.y }];
      setActivePinIdx(next.length - 1);
      return next;
    });
  }

  function handlePlacePin(e: MouseEvent<HTMLDivElement>) {
    if (lookPins.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(
      92,
      Math.max(8, Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1))),
    );
    const y = Math.min(
      94,
      Math.max(8, Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1))),
    );
    const idx = Math.min(activePinIdx, lookPins.length - 1);
    setLookPins((prev) => prev.map((pin, i) => (i === idx ? { ...pin, x, y } : pin)));
  }

  async function handleLookSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lookFile) {
      setLookError("Upload a try-on or outfit photo first (or use the Flat-Lay Fit Builder).");
      return;
    }
    if (lookPins.length > 4) {
      setLookError("Each look holds up to 4 pinned pieces.");
      return;
    }
    setLookError("");
    setLookBusy(true);
    try {
      const form = new FormData();
      form.set("name", lookName.trim());
      form.set("lookType", lookType);
      form.set("styledWith", lookStyledWith.trim());
      form.set("modelNote", lookModelNote.trim());
      form.set("stylingNote", lookStylingNote.trim());
      form.set(
        "description",
        lookStylingNote.trim() ||
          (lookPins.length === 1
            ? "Solo 1-of-1 piece styled on body."
            : lookPins.length > 1
              ? `${lookPins.length} thrifted pieces styled together.`
              : "A styled thrift look from the REWORN. archive."),
      );
      form.set("isCutout", String(lookCutout));
      form.set("pins", JSON.stringify(lookPins));
      form.set("image", lookFile);
      const res = await fetch("/api/looks", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not publish your look.");
      onLookCreated(data.look as PublicLook, data.manageToken as string);
      setLookSuccess(data.look as PublicLook);
    } catch (err) {
      setLookError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLookBusy(false);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onToast(label);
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
        className="ui-modal upload-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
      >
        <button
          className="ui-close"
          type="button"
          aria-label="Close upload dialog"
          onClick={onClose}
        >
          <X size={20} strokeWidth={1.5} />
        </button>

        <div className="upload-tabs" role="tablist" aria-label="Upload type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "piece"}
            className={tab === "piece" ? "is-active" : ""}
            onClick={() => setTab("piece")}
          >
            List a single piece
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "look"}
            className={tab === "look" ? "is-active" : ""}
            onClick={() => setTab("look")}
          >
            Add a style look
          </button>
        </div>

        {tab === "piece" ? (
          pieceSuccess ? (
            <div className="upload-success">
              <span className="success-badge">
                <Check size={26} strokeWidth={1.6} />
              </span>
              <span className="ui-kicker">
                {pieceSuccess.isFeatured
                  ? "LIVE ON THE 3D SOLO STAGE & RACK · 1 OF 1"
                  : "LIVE ON THE RACK · 1 OF 1"}
              </span>
              <h2 id="upload-modal-title">Your piece is live.</h2>
              <p>
                No model or matching pair needed. It&apos;s live at the top of The Full Rack
                {pieceSuccess.isFeatured ? " and featured on the 3D Solo Pieces carousel" : ""}.
                Manage it anytime in <strong>My listings</strong>.
              </p>

              <div className="success-card">
                <img src={pieceSuccess.imageUrl} alt={pieceSuccess.name} />
                <div>
                  <span className="ui-kicker">
                    {pieceSuccess.category} · {pieceSuccess.condition} · {pieceSuccess.photoStyle}
                  </span>
                  <strong>{pieceSuccess.name}</strong>
                  <small>
                    {formatPrice(pieceSuccess.priceCents)} · Size {pieceSuccess.size}
                    {pieceSuccess.measurements ? ` · ${pieceSuccess.measurements}` : ""}
                  </small>
                </div>
              </div>

              <div className="caption-box">
                <div className="caption-box-head">
                  <span>
                    <Sparkles size={13} /> READY-TO-POST IG / TIKTOK CAPTION
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        buildSocialCaption(pieceSuccess, window.location.origin),
                        "Drop caption copied — ready to paste!",
                      )
                    }
                  >
                    <Copy size={13} /> Copy caption
                  </button>
                </div>
                <pre>
                  {buildSocialCaption(
                    pieceSuccess,
                    typeof window !== "undefined" ? window.location.origin : "",
                  )}
                </pre>
              </div>

              <div className="success-actions">
                {pieceSuccess.isFeatured ? (
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      const p = pieceSuccess;
                      onClose();
                      onViewPieceOnStage(p);
                    }}
                  >
                    View on 3D stage <ArrowUpRight size={16} />
                  </button>
                ) : (
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      const p = pieceSuccess;
                      onClose();
                      onViewProduct(p);
                    }}
                  >
                    View listing <ArrowUpRight size={16} />
                  </button>
                )}
                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() => {
                    const p = pieceSuccess;
                    onClose();
                    onOpenFitBuilder(p);
                  }}
                >
                  <Layers size={14} /> Pair in Fit Builder
                </button>
                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() =>
                    copyText(
                      `${window.location.origin}/?piece=${encodeURIComponent(pieceSuccess.slug)}`,
                      "Listing link copied.",
                    )
                  }
                >
                  <Share2 size={14} /> Copy link
                </button>
                <button className="btn-ghost" type="button" onClick={resetPieceForm}>
                  List another
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="upload-head">
                <span className="ui-kicker">NO MODEL OR PAIR REQUIRED</span>
                <h2 id="upload-modal-title">List a thrifted piece.</h2>
                <p>
                  Upload just one shirt, hoodie, pair of jeans, jacket, or shoes — flat-lay, on a
                  hanger, mannequin, or quick try-on. Add up to {MAX_EXTRA_PHOTOS + 1} photos so
                  buyers see every angle.
                </p>
                {signedInEmail && (
                  <p className="upload-account-note">
                    Listing from your account <strong>{signedInEmail}</strong>
                  </p>
                )}
              </div>

              <form key={pieceFormKey} className="upload-grid" onSubmit={handlePieceSubmit}>
                <div className="upload-left">
                  <label
                    className={`dropzone${piecePreview ? " has-preview" : ""}${
                      pieceCutout ? " is-cutout" : ""
                    }${pieceDrag ? " is-drag" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setPieceDrag(true);
                    }}
                    onDragLeave={() => setPieceDrag(false)}
                    onDrop={onDropPiece}
                  >
                    <input
                      type="file"
                      name="image"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload a photo of your piece"
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        pickFile(e.target.files?.[0], "piece")
                      }
                    />
                    {piecePreview ? (
                      <>
                        <img src={piecePreview} alt="Preview of your piece" />
                        <span className="dropzone-change">
                          <Camera size={14} /> Change photo
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="dropzone-icon">
                          <UploadCloud size={26} strokeWidth={1.35} />
                        </span>
                        <strong>Drop a photo or click to upload</strong>
                        <span>Flat-lay, hanger, or try-on · JPG/PNG/WebP · Max {maxImageMb} MB</span>
                      </>
                    )}
                  </label>

                  {piecePreview && (
                    <div className="bg-tools">
                      <button
                        type="button"
                        className="bg-tool-btn"
                        disabled={pieceBgBusy}
                        onClick={() => handleCleanBg("piece")}
                      >
                        {pieceBgBusy ? (
                          <Loader2 size={13} className="spin" />
                        ) : (
                          <Wand2 size={13} />
                        )}
                        Remove plain background
                      </button>
                      {pieceOrigFile && pieceFile !== pieceOrigFile && (
                        <button
                          type="button"
                          className="bg-tool-undo"
                          onClick={() => undoCleanBg("piece")}
                        >
                          <RotateCcw size={12} /> Undo
                        </button>
                      )}
                    </div>
                  )}
                  {pieceBgNote && <p className="bg-tool-note">{pieceBgNote}</p>}

                  {/* Additional photos: back, tag, flaw, or on-body try-on */}
                  <div className="extra-photos">
                    <div className="extra-photos-head">
                      <span>More photos ({extraPhotos.length + 1}/{MAX_EXTRA_PHOTOS + 1})</span>
                      <small>Back, tag, detail, or try-on</small>
                    </div>
                    <div className="extra-photo-grid">
                      {extraPhotos.map((item, idx) => (
                        <div className="extra-photo-thumb" key={item.preview}>
                          <img src={item.preview} alt={`Photo ${idx + 2} preview`} />
                          <span>Photo {idx + 2}</span>
                          <button
                            type="button"
                            aria-label={`Remove photo ${idx + 2}`}
                            onClick={() => removeExtraPhoto(idx)}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                      {extraPhotos.length < MAX_EXTRA_PHOTOS && (
                        <label className="extra-photo-add">
                          <Plus size={16} />
                          <span>Add photos</span>
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            aria-label="Add more photos of your piece"
                            onChange={(e) => {
                              pickExtraFiles(e.target.files);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="field">
                    <span>Photo style</span>
                    <div className="style-pills">
                      {PHOTO_STYLES.map((style) => (
                        <button
                          key={style}
                          type="button"
                          className={`style-pill${photoStyle === style ? " is-active" : ""}`}
                          onClick={() => setPhotoStyle(style)}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={pieceCutout}
                      onChange={(e) => setPieceCutout(e.target.checked)}
                    />
                    <span>Transparent cut-out (floats on 3D stage without a frame)</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={pieceFeatured}
                      onChange={(e) => setPieceFeatured(e.target.checked)}
                    />
                    <span>Feature on the 3D Solo Pieces stage</span>
                  </label>
                </div>

                <div className="upload-fields">
                  <label className="field">
                    <span>Piece name *</span>
                    <input
                      name="name"
                      type="text"
                      placeholder="e.g. 90s Faded Forest Hoodie"
                      required
                      minLength={3}
                      maxLength={120}
                    />
                  </label>

                  <div className="field-row">
                    <label className="field">
                      <span>Category *</span>
                      <span className="select-wrap">
                        <select
                          name="category"
                          required
                          value={pieceCategory}
                          onChange={(e) => setPieceCategory(e.target.value)}
                        >
                          <option value="" disabled>
                            Choose category
                          </option>
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </span>
                    </label>
                    <label className="field">
                      <span>Price (USD) *</span>
                      <input
                        name="price"
                        type="number"
                        placeholder="38"
                        min="1"
                        max="10000"
                        step="0.01"
                        required
                      />
                    </label>
                  </div>

                  <div className="field-row">
                    <label className="field">
                      <span>Tagged size *</span>
                      <input
                        name="size"
                        type="text"
                        placeholder="e.g. L, W32 L30, US 10"
                        maxLength={40}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Condition *</span>
                      <span className="select-wrap">
                        <select name="condition" required defaultValue="">
                          <option value="" disabled>
                            Choose condition
                          </option>
                          {CONDITIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </span>
                    </label>
                  </div>

                  <div className="field-row">
                    <label className="field">
                      <span>Era</span>
                      <span className="select-wrap">
                        <select name="era" defaultValue="1990s">
                          <option value="">Not sure</option>
                          {ERAS.map((era) => (
                            <option key={era} value={era}>
                              {era}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </span>
                    </label>
                    <label className="field">
                      <span>Brand / label</span>
                      <input
                        name="brand"
                        type="text"
                        placeholder="e.g. Unbranded Vintage"
                        maxLength={80}
                      />
                    </label>
                  </div>

                  <div className="field-row">
                    <label className="field">
                      <span>Measurements (helps buyers skip guessing)</span>
                      <input
                        name="measurements"
                        type="text"
                        placeholder={measurementPlaceholder(pieceCategory)}
                        maxLength={160}
                      />
                    </label>
                    <label className="field">
                      <span>Fit / model note</span>
                      <input
                        name="fitNote"
                        type="text"
                        placeholder='e.g. Fits boxy · 5&apos;9" wears L'
                        maxLength={120}
                      />
                    </label>
                  </div>

                  <label className="field">
                    <span>How to wear it (optional styling tip)</span>
                    <input
                      name="stylingNote"
                      type="text"
                      placeholder="e.g. Layer over a white tee with baggy light-wash jeans"
                      maxLength={240}
                    />
                  </label>

                  <label className="field">
                    <span>Description &amp; wear notes *</span>
                    <textarea
                      name="description"
                      rows={3}
                      required
                      minLength={12}
                      maxLength={1000}
                      placeholder="Fabric feel, wash, and any minor fading, scuffs, or flaws."
                    />
                  </label>

                  <div className="field-row">
                    <label className="field">
                      <span>Shop contact email *</span>
                      <input
                        name="contactEmail"
                        type="email"
                        defaultValue={savedEmail}
                        placeholder="hello@yourshop.com"
                        maxLength={254}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Instagram handle</span>
                      <input
                        name="instagramHandle"
                        type="text"
                        defaultValue={savedHandle}
                        placeholder="@yourthriftpage"
                        maxLength={40}
                      />
                    </label>
                  </div>

                  {pieceError && (
                    <p className="field-error" role="alert">
                      {pieceError}
                    </p>
                  )}

                  <button className="btn-primary btn-full" type="submit" disabled={pieceBusy}>
                    {pieceBusy ? (
                      <>
                        Publishing piece <Loader2 size={16} className="spin" />
                      </>
                    ) : (
                      <>
                        Publish piece <ArrowUpRight size={17} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )
        ) : lookSuccess ? (
          <div className="upload-success">
            <span className="success-badge">
              <Check size={26} strokeWidth={1.6} />
            </span>
            <span className="ui-kicker">ADDED TO STYLE LOOKS</span>
            <h2 id="upload-modal-title">{lookSuccess.name} is on stage.</h2>
            <p>
              Published with {lookSuccess.pins.length} pinned{" "}
              {lookSuccess.pins.length === 1 ? "piece for sale" : "pieces for sale"}
              {lookSuccess.styledWith
                ? ` — and "${lookSuccess.styledWith}" clearly marked not for sale.`
                : "."}
            </p>
            <div className="success-actions">
              <button
                className="btn-primary"
                type="button"
                onClick={() => {
                  const created = lookSuccess;
                  onClose();
                  onViewLook(created);
                }}
              >
                View on 3D stage <ArrowUpRight size={16} />
              </button>
              <button
                className="btn-secondary"
                type="button"
                onClick={() =>
                  copyText(
                    `${window.location.origin}/?look=${encodeURIComponent(lookSuccess.slug)}`,
                    "Look link copied.",
                  )
                }
              >
                <Share2 size={14} /> Copy look link
              </button>
              <button className="btn-ghost" type="button" onClick={resetLookForm}>
                Create another
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="upload-head upload-head--split">
              <div>
                <span className="ui-kicker">STYLE LOOKS · PIN 0–4 PIECES</span>
                <h2 id="upload-modal-title">Add a style look.</h2>
                <p>
                  Post a try-on, flat-lay, or editorial look. Tag{" "}
                  <strong>only what&apos;s for sale</strong> (optional), and list the rest as
                  model&apos;s own.
                </p>
                {signedInEmail && (
                  <p className="upload-account-note">
                    Publishing from your account <strong>{signedInEmail}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary upload-flatlay-cta"
                onClick={() => {
                  onClose();
                  onOpenFitBuilder();
                }}
              >
                <Layers size={14} /> Build a flat-lay board
              </button>
            </div>

            <form className="upload-grid" onSubmit={handleLookSubmit}>
              <div className="upload-left">
                {lookPreview ? (
                  <div className="pin-editor-wrap">
                    <div
                      className={`pin-editor${lookCutout ? " is-cutout" : ""}`}
                      onClick={handlePlacePin}
                      role="button"
                      tabIndex={0}
                      aria-label="Click on the outfit photo to position the selected pin"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.preventDefault();
                      }}
                    >
                      <img src={lookPreview} alt="Outfit preview for placing pins" />
                      {lookPins.map((pin, idx) => (
                        <button
                          key={pin.productId}
                          type="button"
                          className={`pin-editor-dot${activePinIdx === idx ? " is-active" : ""}`}
                          style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePinIdx(idx);
                          }}
                          aria-label={`Select pin ${idx + 1}`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                    <div className="pin-editor-bar">
                      <span>
                        <MapPin size={13} />{" "}
                        {lookPins.length > 0
                          ? `Click photo to move pin ${Math.min(activePinIdx + 1, lookPins.length)}`
                          : "Select 1–4 pieces on the right to drop pins"}
                      </span>
                      <label className="pin-replace">
                        Replace
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => pickFile(e.target.files?.[0], "look")}
                        />
                      </label>
                    </div>
                    <div className="bg-tools">
                      <button
                        type="button"
                        className="bg-tool-btn"
                        disabled={lookBgBusy}
                        onClick={() => handleCleanBg("look")}
                      >
                        {lookBgBusy ? (
                          <Loader2 size={13} className="spin" />
                        ) : (
                          <Wand2 size={13} />
                        )}
                        Remove plain background
                      </button>
                      {lookOrigFile && lookFile !== lookOrigFile && (
                        <button
                          type="button"
                          className="bg-tool-undo"
                          onClick={() => undoCleanBg("look")}
                        >
                          <RotateCcw size={12} /> Undo
                        </button>
                      )}
                    </div>
                    {lookBgNote && <p className="bg-tool-note">{lookBgNote}</p>}
                  </div>
                ) : (
                  <label className="dropzone dropzone--tall">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload a try-on or outfit photo"
                      onChange={(e) => pickFile(e.target.files?.[0], "look")}
                    />
                    <span className="dropzone-icon">
                      <UploadCloud size={26} strokeWidth={1.35} />
                    </span>
                    <strong>Upload a try-on or mirror photo</strong>
                    <span>Vertical 9:16 or 4:5 · Cut-out or regular photo</span>
                  </label>
                )}

                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={lookCutout}
                    onChange={(e) => setLookCutout(e.target.checked)}
                  />
                  <span>Transparent background cut-out (stands directly on stage)</span>
                </label>
              </div>

              <div className="upload-fields">
                <div className="field-row">
                  <label className="field">
                    <span>Look style</span>
                    <span className="select-wrap">
                      <select
                        value={lookType}
                        onChange={(e) => setLookType(e.target.value as typeof lookType)}
                      >
                        <option value="tryon">Try-on / mirror</option>
                        <option value="flatlay">Flat-lay board</option>
                        <option value="model">Editorial / styled</option>
                      </select>
                      <ChevronDown size={14} />
                    </span>
                  </label>
                  <label className="field">
                    <span>Look name *</span>
                    <input
                      type="text"
                      value={lookName}
                      onChange={(e) => setLookName(e.target.value)}
                      placeholder="e.g. Sunday Hoodie"
                      required
                      minLength={2}
                      maxLength={60}
                    />
                  </label>
                </div>

                <label className="field">
                  <span>Model / fit note</span>
                  <input
                    type="text"
                    value={lookModelNote}
                    onChange={(e) => setLookModelNote(e.target.value)}
                    placeholder='e.g. 5&apos;8" · Wearing tagged L'
                    maxLength={120}
                  />
                </label>

                <label className="field">
                  <span>Not for sale / styled with (keeps photo honest)</span>
                  <input
                    type="text"
                    value={lookStyledWith}
                    onChange={(e) => setLookStyledWith(e.target.value)}
                    placeholder="e.g. Black jeans & white sneakers (model's own)"
                    maxLength={200}
                  />
                </label>

                <label className="field">
                  <span>How to wear it (optional)</span>
                  <input
                    type="text"
                    value={lookStylingNote}
                    onChange={(e) => setLookStylingNote(e.target.value)}
                    placeholder="e.g. Only the hoodie is for sale — styled oversized with relaxed denim."
                    maxLength={240}
                  />
                </label>

                <div className="field">
                  <span>
                    Pieces for sale in this photo ({lookPins.length}/4) (optional){" "}
                    <em className="field-note">
                      {lookPins.length === 1
                        ? "— solo piece drop"
                        : lookPins.length >= 2
                          ? "— bundle discount when paired"
                          : "— optional, pin up to 4 pieces"}
                    </em>
                  </span>
                  {lookPins.length > 0 && (
                    <div className="selected-pins">
                      {lookPins.map((pin, idx) => {
                        const prod = products.find((p) => p.id === pin.productId);
                        if (!prod) return null;
                        return (
                          <button
                            key={pin.productId}
                            type="button"
                            className={`selected-pin-chip${activePinIdx === idx ? " is-active" : ""}`}
                            onClick={() => setActivePinIdx(idx)}
                          >
                            <b>{idx + 1}</b>
                            <span>{prod.name}</span>
                            <span
                              className="chip-x"
                              role="button"
                              tabIndex={0}
                              aria-label={`Remove ${prod.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLookProduct(pin.productId);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.stopPropagation();
                                  toggleLookProduct(pin.productId);
                                }
                              }}
                            >
                              ×
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <input
                    type="search"
                    value={lookSearch}
                    onChange={(e) => setLookSearch(e.target.value)}
                    placeholder="Search available rack pieces to pin…"
                    aria-label="Search pieces to tag"
                  />
                  <div className="pick-rack-list">
                    {filteredRack.map((item) => {
                      const pinIndex = lookPins.findIndex((p) => p.productId === item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`pick-rack-row${pinIndex >= 0 ? " is-selected" : ""}`}
                          onClick={() => toggleLookProduct(item.id)}
                        >
                          <img src={item.imageUrl} alt="" />
                          <span>
                            <strong>{item.name}</strong>
                            <small>
                              {item.category} · Size {item.size} ·{" "}
                              {formatPrice(item.priceCents, false)}
                            </small>
                          </span>
                          <span className="pick-rack-badge">
                            {pinIndex >= 0 ? pinIndex + 1 : "+"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {lookError && (
                  <p className="field-error" role="alert">
                    {lookError}
                  </p>
                )}

                <button className="btn-primary btn-full" type="submit" disabled={lookBusy}>
                  {lookBusy ? (
                    <>
                      Publishing look <Loader2 size={16} className="spin" />
                    </>
                  ) : (
                    <>
                      Publish style look <ArrowUpRight size={17} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
