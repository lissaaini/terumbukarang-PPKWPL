import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://coral-restoration-dashboard.azismulyaaffandy.chatgpt.site"),
  title: "Peta Terumbu Karang",
  description: "WebGIS pendukung keputusan untuk memvisualisasikan kerusakan, pemulihan, habitat, dan observasi MERMAID terumbu karang Indonesia.",
  openGraph: {
    title: "Peta Terumbu Karang",
    description: "Kerusakan • Pemulihan • Habitat • MERMAID",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Coral Restoration WebGIS Indonesia" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Peta Terumbu Karang",
    description: "Kerusakan • Pemulihan • Habitat • MERMAID",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
