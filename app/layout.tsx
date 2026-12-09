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

export const metadata: Metadata = {
  title: "cà phuê",
  description: "Tìm quán cà phê hợp gu, cho mọi khoảnh khắc của bạn.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${amandine.variable} h-full antialiased`}
    >
      <body className="font-body min-h-full flex flex-col">
        {children}
        <footer className="mt-auto border-t border-[#D7D4CE] px-4 py-3 text-center text-xs text-[#65625E]">
          Phiên bản trải nghiệm – chưa hỗ trợ giữ bàn thực tế.
        </footer>
      </body>
    </html>
  );
}
