"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

export function CustomerNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserEmail(session?.user.email ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    setLogoutError("");
    const { error } = await supabase.auth.signOut();
    if (error) {
      setLogoutError(
        `Đăng xuất chưa thành công (mã lỗi ${error.code ?? "không xác định"}). Vui lòng thử lại.`,
      );
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#242424]">
      <nav
        aria-label="Điều hướng cà phuê"
        className="border-b border-[#D7D4CE] bg-[#F7F6F2]"
      >
        <div className="mx-auto flex min-h-16 w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8 lg:px-12">
          <Link
            aria-label="cà phuê - trang chủ"
            className="font-brand text-3xl leading-none text-[#542C2D]"
            href="/"
          >
            cà phuê
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm sm:gap-x-6">
            <Link
              className="min-h-11 content-center text-[#542C2D] underline-offset-4 hover:underline"
              href="/"
            >
              Khám phá
            </Link>
            <Link
              className="min-h-11 content-center text-[#542C2D] underline-offset-4 hover:underline"
              href={userEmail ? "/reservations" : "/sign-in?role=customer&next=%2Freservations"}
            >
              Lượt đặt của tui
            </Link>
            {authLoading ? (
              <span aria-live="polite" className="text-[#65625E]">
                Đang tải tài khoản...
              </span>
            ) : userEmail ? (
              <div className="flex items-center gap-3">
                <span className="hidden max-w-48 truncate text-[#65625E] sm:inline">
                  {userEmail}
                </span>
                <button
                  className="min-h-11 rounded border border-[#542C2D] px-3 text-[#542C2D] hover:bg-[#BDF3F4]/50"
                  onClick={signOut}
                  type="button"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Link
                className="min-h-11 content-center rounded border border-[#542C2D] px-3 text-[#542C2D] hover:bg-[#BDF3F4]/50"
                href="/sign-in"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </nav>
      {logoutError && (
        <p
          className="mx-auto mt-3 max-w-7xl px-5 text-sm text-red-800 sm:px-8 lg:px-12"
          role="alert"
        >
          {logoutError}
        </p>
      )}
      {children}
    </div>
  );
}
