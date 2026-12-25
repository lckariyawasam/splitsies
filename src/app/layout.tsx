import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Splitsies", template: "%s | Splitsies" },
  description: "Split trip costs with friends.",
  appleWebApp: { title: "Splitsies" },
};

export const viewport: Viewport = {
  themeColor: "#0a5cff",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={figtree.variable}>
      <body>{children}</body>
    </html>
  );
}
