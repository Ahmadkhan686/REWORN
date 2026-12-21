import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ASSETS as ITEM_ASSETS } from "@/lib/seed-assets-items";
import { ASSETS as MISC_ASSETS } from "@/lib/seed-assets-misc";
import { ASSETS as RUNWAY_ASSETS } from "@/lib/seed-assets-runway";

/**
 * The seed photography is embedded in source (base64 manifests) so a downloaded
 * copy of this project contains every image. On first boot we materialize any
 * missing files into public/images — existing files are never overwritten.
 */

const ALL_ASSETS: Record<string, string> = {
  ...ITEM_ASSETS,
  ...RUNWAY_ASSETS,
  ...MISC_ASSETS,
};

const globalForAssets = globalThis as typeof globalThis & {
  __rewornAssetsRestored?: boolean;
};

export function ensurePublicAssets(): void {
  if (globalForAssets.__rewornAssetsRestored) return;
  try {
    const root = path.join(process.cwd(), "public", "images");
    for (const [rel, b64] of Object.entries(ALL_ASSETS)) {
      const target = path.join(root, rel);
      if (existsSync(target)) continue;
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, Buffer.from(b64, "base64"));
    }
    globalForAssets.__rewornAssetsRestored = true;
  } catch {
    // Read-only filesystem (some hosts): static files must be pre-deployed.
    // Mark as done so we don't retry on every request.
    globalForAssets.__rewornAssetsRestored = true;
  }
}
