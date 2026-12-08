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
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-950">
          Đây là phiên bản trải nghiệm. Thông tin bàn, trạng thái còn chỗ và lượt đặt bàn là dữ liệu mô phỏng, không phản ánh hoạt động thực tế của quán.
        </p>
        {children}
      </body>
    </html>
  );
}
