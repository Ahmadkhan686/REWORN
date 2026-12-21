"use client";

import {
  formatPrice,
  slotForCategory,
  type FitSlotKey,
  type LookPin,
  type PublicProduct,
} from "@/lib/catalog";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image."));
    img.src = src;
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 240;
}

/**
 * Lightweight client-side background cleanup for thrift photos shot on a plain
 * wall, bedsheet, or flat floor. Uses border-connected flood fill so light
 * interior graphics/buttons/soles stay intact.
 */
export async function removePlainBackground(file: File): Promise<{
  ok: boolean;
  file?: File;
  message: string;
}> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { ok: false, message: "Canvas is unavailable in this browser." };

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample the 4 corners (12x12 patches) to estimate the plain background color.
    const patch = Math.max(4, Math.min(14, Math.floor(Math.min(w, h) * 0.04)));
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    const cornerMeans: [number, number, number][] = [];
    const origins = [
      [0, 0],
      [w - patch, 0],
      [0, h - patch],
      [w - patch, h - patch],
    ];
    for (const [ox, oy] of origins) {
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (let y = oy; y < oy + patch; y++) {
        for (let x = ox; x < ox + patch; x++) {
          const i = (y * w + x) * 4;
          if (data[i + 3] < 20) continue;
          rs.push(data[i]);
          gs.push(data[i + 1]);
          bs.push(data[i + 2]);
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
          cnt++;
        }
      }
      if (cnt > 0) cornerMeans.push([sr / cnt, sg / cnt, sb / cnt]);
    }

    if (rs.length === 0) {
      return { ok: false, message: "This image already has a transparent background." };
    }

    const bgR = median(rs);
    const bgG = median(gs);
    const bgB = median(bs);

    // Check corner consistency so busy bedroom/street backgrounds aren't chewed up.
    const maxCornerSpread = Math.max(
      ...cornerMeans.map(([r, g, b]) => Math.hypot(r - bgR, g - bgG, b - bgB)),
    );
    if (maxCornerSpread > 52) {
      return {
        ok: false,
        message: "Background looks busy — keep the original for a crisp framed card, or shoot on a plain wall/sheet.",
      };
    }

    const tolerance = Math.min(48, Math.max(26, maxCornerSpread * 0.9 + 20));
    const softMax = tolerance + 20;
    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const colorDist = (idx: number) => {
      const p = idx * 4;
      if (data[p + 3] < 15) return 0;
      return Math.hypot(data[p] - bgR, data[p + 1] - bgG, data[p + 2] - bgB);
    };

    const pushIfBg = (idx: number) => {
      if (visited[idx]) return;
      if (colorDist(idx) <= tolerance) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      pushIfBg(x);
      pushIfBg((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      pushIfBg(y * w);
      pushIfBg(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) pushIfBg(idx - 1);
      if (x + 1 < w) pushIfBg(idx + 1);
      if (y > 0) pushIfBg(idx - w);
      if (y + 1 < h) pushIfBg(idx + w);
    }

    const ratio = tail / total;
    if (ratio < 0.08 || ratio > 0.94) {
      return {
        ok: false,
        message: "Couldn't cleanly separate the background — keeping your original photo as a framed card.",
      };
    }

    // Apply alpha = 0 to background and softly feather 1-pixel ring bordering it.
    for (let idx = 0; idx < total; idx++) {
      const p = idx * 4;
      if (visited[idx]) {
        data[p + 3] = 0;
        continue;
      }
      const x = idx % w;
      const y = (idx - x) / w;
      const touchesBg =
        (x > 0 && visited[idx - 1]) ||
        (x + 1 < w && visited[idx + 1]) ||
        (y > 0 && visited[idx - w]) ||
        (y + 1 < h && visited[idx + w]);
      if (touchesBg) {
        const d = colorDist(idx);
        const factor = Math.min(1, Math.max(0.15, (d - tolerance * 0.7) / (softMax - tolerance * 0.7)));
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.92),
    );
    const finalBlob =
      blob && blob.type === "image/webp"
        ? blob
        : await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
    if (!finalBlob) return { ok: false, message: "Could not export cleaned image." };

    const ext = finalBlob.type === "image/webp" ? "webp" : "png";
    const base = file.name.replace(/\.[^.]+$/, "") || "piece";
    return {
      ok: true,
      file: new File([finalBlob], `${base}-cutout.${ext}`, { type: finalBlob.type }),
      message: "Plain background removed — ready to float on the 3D stage.",
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type BoardBox = {
  product: PublicProduct;
  /** Normalized 0..1 box inside the garment area */
  x: number;
  y: number;
  w: number;
  h: number;
};

const SLOT_ORDER: FitSlotKey[] = ["outer", "top", "bottom", "shoes", "accessory"];

/**
 * Computes a balanced editorial flat-lay layout for 1 to 4 selected pieces.
 * Coordinates are normalized (0..1) inside the outfit stage box.
 */
export function computeFlatLayBoxes(items: PublicProduct[], tall = false): BoardBox[] {
  const ordered = [...items]
    .slice(0, 4)
    .sort((a, b) => SLOT_ORDER.indexOf(slotForCategory(a.category)) - SLOT_ORDER.indexOf(slotForCategory(b.category)));

  if (ordered.length === 0) return [];
  if (ordered.length === 1) {
    return [{ product: ordered[0], x: 0.12, y: tall ? 0.18 : 0.1, w: 0.76, h: tall ? 0.64 : 0.8 }];
  }
  if (ordered.length === 2) {
    if (tall) {
      return [
        { product: ordered[0], x: 0.1, y: 0.06, w: 0.8, h: 0.42 },
        { product: ordered[1], x: 0.12, y: 0.5, w: 0.76, h: 0.44 },
      ];
    }
    const s0 = slotForCategory(ordered[0].category);
    const s1 = slotForCategory(ordered[1].category);
    if ((s0 === "top" || s0 === "outer") && s1 === "bottom") {
      return [
        { product: ordered[0], x: 0.05, y: 0.12, w: 0.48, h: 0.68 },
        { product: ordered[1], x: 0.48, y: 0.12, w: 0.47, h: 0.76 },
      ];
    }
    return [
      { product: ordered[0], x: 0.04, y: 0.16, w: 0.46, h: 0.66 },
      { product: ordered[1], x: 0.5, y: 0.18, w: 0.46, h: 0.66 },
    ];
  }
  if (ordered.length === 3) {
    if (tall) {
      return [
        { product: ordered[0], x: 0.04, y: 0.01, w: 0.92, h: 0.39 },
        { product: ordered[1], x: 0.06, y: 0.35, w: 0.88, h: 0.42 },
        { product: ordered[2], x: 0.08, y: 0.72, w: 0.84, h: 0.27 },
      ];
    }
    return [
      { product: ordered[0], x: 0.02, y: 0.03, w: 0.52, h: 0.56 },
      { product: ordered[1], x: 0.48, y: 0.07, w: 0.5, h: 0.74 },
      { product: ordered[2], x: 0.06, y: 0.56, w: 0.48, h: 0.4 },
    ];
  }
  // 4 pieces: crisp asymmetric 2x2 editorial board
  if (tall) {
    return [
      { product: ordered[0], x: 0.04, y: 0.05, w: 0.5, h: 0.34 },
      { product: ordered[1], x: 0.48, y: 0.07, w: 0.48, h: 0.32 },
      { product: ordered[2], x: 0.06, y: 0.42, w: 0.48, h: 0.48 },
      { product: ordered[3], x: 0.5, y: 0.52, w: 0.46, h: 0.32 },
    ];
  }
  return [
    { product: ordered[0], x: 0.04, y: 0.05, w: 0.45, h: 0.46 },
    { product: ordered[1], x: 0.51, y: 0.05, w: 0.45, h: 0.44 },
    { product: ordered[2], x: 0.05, y: 0.5, w: 0.44, h: 0.45 },
    { product: ordered[3], x: 0.51, y: 0.53, w: 0.44, h: 0.4 },
  ];
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  isCutout: boolean,
) {
  const pad = Math.min(bw, bh) * 0.015;
  const ix = bx + pad;
  const iy = by + pad;
  const iw = bw - pad * 2;
  const ih = bh - pad * 2;
  const ratio = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
  const dw = img.naturalWidth * ratio;
  const dh = img.naturalHeight * ratio;
  const dx = ix + (iw - dw) / 2;
  const dy = iy + (ih - dh) / 2;

  ctx.save();
  if (isCutout) {
    ctx.shadowColor = "rgba(26, 24, 18, 0.14)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 12;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.shadowColor = "rgba(26, 24, 18, 0.12)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 10;
    ctx.fillRect(dx - 8, dy - 8, dw + 16, dh + 16);
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#DFDBD2";
    ctx.lineWidth = 2;
    ctx.strokeRect(dx - 8, dy - 8, dw + 16, dh + 16);
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  ctx.restore();

  return { cx: dx + dw / 2, cy: dy + dh / 2 };
}

/**
 * Renders a 1080x1350 (4:5) Instagram/Pinterest-ready flat-lay outfit card.
 */
export async function renderShareableFitCard(
  items: PublicProduct[],
  title: string,
  totalCents: number,
  discountCents: number,
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  ctx.fillStyle = "#F2EFE9";
  ctx.fillRect(0, 0, W, H);

  // Subtle editorial header
  ctx.fillStyle = "#1A1D19";
  ctx.font = "400 28px Helvetica, Arial, sans-serif";
  ctx.fillText("R E W O R N .", 64, 88);

  ctx.fillStyle = "#6B6860";
  ctx.font = "500 18px Helvetica, Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(
    items.length === 1 ? "1-OF-1 SOLO FIND" : `STYLED FLAT-LAY · ${items.length} PIECES`,
    W - 64,
    86,
  );
  ctx.textAlign = "left";

  ctx.strokeStyle = "#DFDBD2";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 118);
  ctx.lineTo(W - 64, 118);
  ctx.stroke();

  // Garment stage area
  const areaX = 56;
  const areaY = 148;
  const areaW = W - 112;
  const areaH = 920;
  const boxes = computeFlatLayBoxes(items, false);
  const loaded = await Promise.all(boxes.map((b) => loadImage(b.product.imageUrl)));

  boxes.forEach((box, idx) => {
    drawContain(
      ctx,
      loaded[idx],
      areaX + box.x * areaW,
      areaY + box.y * areaH,
      box.w * areaW,
      box.h * areaH,
      box.product.isCutout,
    );
  });

  // Bottom white caption strip
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 1100, W, H - 1100);
  ctx.strokeStyle = "#DFDBD2";
  ctx.beginPath();
  ctx.moveTo(0, 1100);
  ctx.lineTo(W, 1100);
  ctx.stroke();

  ctx.fillStyle = "#1A1D19";
  ctx.font = "400 40px Helvetica, Arial, sans-serif";
  ctx.fillText((title.trim() || "Thrifted Fit").slice(0, 32), 64, 1178);

  ctx.textAlign = "right";
  ctx.font = "400 38px Helvetica, Arial, sans-serif";
  ctx.fillText(formatPrice(totalCents, false), W - 64, 1178);
  if (discountCents > 0) {
    ctx.fillStyle = "#2E4A39";
    ctx.font = "500 17px Helvetica, Arial, sans-serif";
    ctx.fillText(`10% mix & match off (−${formatPrice(discountCents, false)})`, W - 64, 1208);
  }
  ctx.textAlign = "left";

  ctx.fillStyle = "#6B6860";
  ctx.font = "400 18px Helvetica, Arial, sans-serif";
  const line = boxes
    .map((b, i) => `${i + 1}. ${b.product.name} (${b.product.size})`)
    .join("  ·  ");
  // Simple 2-line wrap
  const words = line.split(" ");
  let cur = "";
  let y = 1248;
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > W - 128 && cur) {
      ctx.fillText(cur, 64, y);
      cur = word;
      y += 30;
      if (y > 1280) break;
    } else {
      cur = test;
    }
  }
  if (cur && y <= 1280) ctx.fillText(cur, 64, y);

  ctx.fillStyle = "#B96348";
  ctx.font = "600 16px Helvetica, Arial, sans-serif";
  ctx.fillText("EVERY PIECE IS 1 OF 1 · SOLD INDIVIDUALLY OR BUNDLED", 64, 1308);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not render image.");
  return blob;
}

/**
 * Renders a 900x1600 (9:16) editorial flat-lay board for the 3D runway stage,
 * returning exact pin coordinates (in %) aligned to each drawn garment.
 */
export async function renderRunwayFlatLay(
  items: PublicProduct[],
): Promise<{ file: File; pins: LookPin[]; isCutout: boolean }> {
  const W = 900;
  const H = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  // Crisp soft-parchment editorial board so it reads as a styled look card on the 3D ring.
  ctx.fillStyle = "#FAF8F4";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#6B6860";
  ctx.font = "600 22px Helvetica, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("R E W O R N .   ·   F L A T - L A Y", W / 2, 74);
  ctx.textAlign = "left";

  const areaX = 44;
  const areaY = 108;
  const areaW = W - 88;
  const areaH = H - 180;
  const boxes = computeFlatLayBoxes(items, true);
  const loaded = await Promise.all(boxes.map((b) => loadImage(b.product.imageUrl)));

  const pins: LookPin[] = [];
  boxes.forEach((box, idx) => {
    const center = drawContain(
      ctx,
      loaded[idx],
      areaX + box.x * areaW,
      areaY + box.y * areaH,
      box.w * areaW,
      box.h * areaH,
      box.product.isCutout,
    );
    pins.push({
      productId: box.product.id,
      x: Math.min(88, Math.max(12, Number(((center.cx / W) * 100).toFixed(1)))),
      y: Math.min(90, Math.max(10, Number(((center.cy / H) * 100).toFixed(1)))),
    });
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  const finalBlob =
    blob && blob.type === "image/webp"
      ? blob
      : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!finalBlob) throw new Error("Could not render flat-lay look.");

  const ext = finalBlob.type === "image/webp" ? "webp" : "png";
  return {
    file: new File([finalBlob], `flatlay-look.${ext}`, { type: finalBlob.type }),
    pins,
    isCutout: false,
  };
}
