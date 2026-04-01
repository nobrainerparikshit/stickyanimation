import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "thestickyanimation.io",
  description:
    "Frame-by-frame sticky-note animation studio. Draw, preview, and export animations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <div className="fixed top-3 right-3 z-50">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-black/70 text-white text-xs font-semibold tracking-wide border border-white/10 shadow-lg hover:bg-black/80 transition-colors"
            aria-label="StickyAnimation.io home"
          >
            <span className="text-base">🗒️</span>
            <span>stickyAnimation.io</span>
          </Link>
        </div>
        {children}
      </body>
    </html>
  );
}
