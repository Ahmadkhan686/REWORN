import type { ProductDoc } from "@/db/schema";
import { fail, v } from "@/lib/validation";

/** Primary photo + up to 5 extra photos = 6 photos per piece. */
export const MAX_EXTRA_PHOTOS = 5;

export type StoredImage = { data: string; mime: string };

async function encode(file: File): Promise<StoredImage> {
  return { data: Buffer.from(await file.arrayBuffer()).toString("base64"), mime: file.type };
}

/**
 * Reads the primary photo (`image`) and any additional photos (`photos`, plus
 * legacy `secondaryImage`) from a multipart form and maps them onto the
 * documented ProductDoc fields: primary -> imageData, first extra ->
 * secondaryImageData, remaining extras -> extraImages.
 */
export async function readProductPhotos(
  form: FormData,
  maxMb: number,
): Promise<{ primary: StoredImage; secondary: StoredImage | null; extraImages: StoredImage[] | null }> {
  const primary = await encode(v.requireImage(form.get("image"), maxMb));
  const extraFiles = v.imageFiles(
    [...form.getAll("photos"), form.get("secondaryImage")],
    maxMb,
    MAX_EXTRA_PHOTOS,
  );
  const encoded: StoredImage[] = [];
  for (const file of extraFiles) encoded.push(await encode(file));

  return {
    primary,
    secondary: encoded[0] ?? null,
    extraImages: encoded.length > 1 ? encoded.slice(1) : null,
  };
}

/** Applies additional photos to an existing product document update patch. */
export async function appendProductPhotos(
  form: FormData,
  existing: Pick<
    ProductDoc,
    "secondaryImageUrl" | "secondaryImageData" | "secondaryImageMime" | "extraImages"
  >,
  maxMb: number,
): Promise<Partial<ProductDoc>> {
  const patch: Partial<ProductDoc> = {};
  const stored: StoredImage[] = [];
  if (existing.secondaryImageData && existing.secondaryImageMime) {
    stored.push({ data: existing.secondaryImageData, mime: existing.secondaryImageMime });
  }
  for (const item of existing.extraImages ?? []) {
    if (item?.data && item?.mime) stored.push(item);
  }

  const clearing = v.bool(form.get("removeSecondary")) || v.bool(form.get("clearExtraPhotos"));
  // Seeded pieces have a static secondary URL instead of base64 data; keep it
  // when adding new photos so existing public assets aren't lost.
  const keepStaticSecondary = !clearing && Boolean(existing.secondaryImageUrl);

  const incoming = v.imageFiles(
    [...form.getAll("photos"), form.get("secondaryImage")],
    maxMb,
    MAX_EXTRA_PHOTOS,
  );
  const usedSlots = stored.length + (keepStaticSecondary ? 1 : 0);
  if (usedSlots + incoming.length > MAX_EXTRA_PHOTOS) {
    fail(400, `You can add up to ${MAX_EXTRA_PHOTOS + 1} photos per piece.`);
  }

  const added: StoredImage[] = [];
  for (const file of incoming) added.push(await encode(file));

  if (keepStaticSecondary) {
    const extras = [...stored, ...added];
    patch.extraImages = extras.length ? extras : null;
    return patch;
  }

  const combined = [...stored, ...added];
  patch.secondaryImageData = combined[0]?.data ?? null;
  patch.secondaryImageMime = combined[0]?.mime ?? null;
  patch.secondaryImageUrl = null;
  patch.extraImages = combined.length > 1 ? combined.slice(1) : null;

  return patch;
}
