import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./globals.css";
import "./dashboard.css";
import { serverConfig } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(serverConfig.siteUrl),
  title: `${serverConfig.storeName} — Shop the Drop | Curated Thrift & Vintage Archive`,
  description: serverConfig.storeTagline,
  keywords: [
    "thrift store",
    "vintage clothing",
    "secondhand fashion",
    "thrifted jackets",
    "vintage tees",
    "hoodies",
    "vintage jeans",
    "retro sneakers",
    "reworn",
  ],
  openGraph: {
    title: `${serverConfig.storeName} — Shop the Drop`,
    description: serverConfig.storeTagline,
    images: [{ url: "/images/items/leather-bomber.webp", width: 800, height: 1000 }],
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          as="image"
          href="/images/items/leather-bomber.webp"
          fetchPriority="high"
        />
        <link rel="preload" as="image" href="/images/runway/look-1.webp" />
      </head>
      <body>{children}</body>
    </html>
  );
}
