import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/src/components/AppShell";

export const metadata: Metadata = {
  title: {
    default: "Projukti Description Generator — Ecommerce Product Generator",
    template: "%s · Projukti Description Generator",
  },
  description:
    "Generate original, SEO-ready ecommerce product descriptions from a product name, details, link or image. Live Google research, Gemini models, Bangla + English output, ready for Shopify, WooCommerce and Facebook.",
  applicationName: "Projukti Description Generator",
  keywords: [
    "product description generator",
    "ecommerce product generator",
    "AI product description",
    "Bangla product description",
    "Shopify description generator",
    "WooCommerce description",
    "Gemini product copywriting",
  ],
  icons: {
    icon: [
      {
        url:
          "data:image/svg+xml," +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b0b0f"/><text x="32" y="43" font-family="Helvetica,Arial" font-size="26" font-weight="bold" fill="#fb923c" text-anchor="middle">PD</text></svg>`
          ),
        type: "image/svg+xml",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
