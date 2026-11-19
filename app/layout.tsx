import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const amandine = localFont({
  src: "../fonts/Amandine.ttf",
  variable: "--font-amandine",
  display: "swap",
  preload: false,
  fallback: ["Helvetica Neue", "Helvetica", "Arial", "sans-serif"],
});

const firstTimeWriting = localFont({
  src: "../fonts/FirstTimeWriting!.ttf",
  variable: "--font-first-time-writing",
  display: "swap",
  preload: false,
  fallback: ["Helvetica Neue", "Helvetica", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "cà phuê",
  description: "Tìm quán cà phê hợp gu, cho mọi khoảnh khắc của bạn.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${amandine.variable} ${firstTimeWriting.variable} h-full antialiased`}
    >
      <body className="font-body min-h-full flex flex-col">{children}</body>
    </html>
  );
}
