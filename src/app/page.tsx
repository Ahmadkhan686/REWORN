import type { Metadata } from "next";
import Storefront from "@/components/storefront";
import { formatPrice } from "@/lib/catalog";
import { getLookBySlug, getProductBySlug, getStoreData } from "@/lib/store";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ piece?: string; look?: string; view?: string; upload?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  if (params.piece) {
    const product = await getProductBySlug(params.piece).catch(() => null);
    if (product) {
      return {
        title: `${product.name} (${formatPrice(product.priceCents, false)}) — REWORN.`,
        description: `Size ${product.size} · ${product.condition}${product.era ? ` · ${product.era}` : ""}. ${product.description}`,
        openGraph: {
          title: `${product.name} — ${formatPrice(product.priceCents, false)} | REWORN.`,
          description: product.description,
          images: [{ url: product.imageUrl }],
        },
      };
    }
  }
  if (params.look) {
    const look = await getLookBySlug(params.look).catch(() => null);
    if (look) {
      return {
        title: `${look.name} — Styled Thrift Look | REWORN.`,
        description: look.description,
        openGraph: {
          title: `${look.name} | REWORN.`,
          description: look.description,
          images: [{ url: look.imageLgUrl }],
        },
      };
    }
  }
  return {};
}

export default async function HomePage({ searchParams }: PageProps) {
  const [data, params] = await Promise.all([getStoreData(), searchParams]);
  const initialView = params.view === "looks" || params.look ? "looks" : "pieces";
  return (
    <Storefront
      initialProducts={data.products}
      initialLooks={data.looks}
      initialSubscriberCount={data.subscriberCount}
      initialPieceSlug={params.piece ?? null}
      initialLookSlug={params.look ?? null}
      initialView={initialView}
      initialSettings={data.settings}
      initialUploadTab={
        params.upload === "look" ? "look" : params.upload === "piece" ? "piece" : null
      }
    />
  );
}
