"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type AccessState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "denied" }
  | { status: "admin" }
  | { status: "error"; message: string };

export default function AdminPage() {
  const router = useRouter();
  const [access, setAccess] = useState<AccessState>({ status: "loading" });
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let active = true;

    async function checkAdminAccess() {
      try {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (!sessionData.session) {
          if (active) {
            setAccess({ status: "signed-out" });
            router.replace("/sign-in");
          }
          return;
        }

        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError) {
          throw userError;
        }

        if (!userData.user) {
          if (active) {
            setAccess({ status: "signed-out" });
            router.replace("/sign-in");
          }
          return;
        }

        const { data: adminEntry, error: adminError } = await supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", userData.user.id)
          .maybeSingle();

        if (adminError) {
          throw adminError;
        }

        if (active) {
          setAccess({
            status: adminEntry ? "admin" : "denied",
          });
          if (!adminEntry) {
            router.replace("/");
          }
        }
      } catch (error) {
        if (active) {
          setAccess({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "Đã xảy ra lỗi không xác định.",
          });
        }
      }
    }

    void checkAdminAccess();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSignOut() {
    setLogoutPending(true);
    setLogoutError("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        setLogoutError("Không thể đăng xuất. Vui lòng thử lại.");
        return;
      }

      router.replace("/sign-in");
      router.refresh();
    } catch {
      setLogoutError("Không thể đăng xuất do lỗi kết nối. Vui lòng thử lại.");
    } finally {
      setLogoutPending(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#F7F6F2] px-5 py-10 text-[#242424] sm:px-8 sm:py-16">
      <section
        aria-labelledby="admin-title"
        className="mx-auto w-full max-w-2xl border border-[#D7D4CE] bg-[#FFFEFC] p-6 sm:p-10"
      >
        <Link
          className="font-brand inline-block text-3xl text-[#542C2D]"
          href="/"
        >
          cà phuê
        </Link>

        <div className="mt-8 border-t border-[#D7D4CE] pt-8">
          <h1
            className="font-body text-3xl font-medium tracking-tight"
            id="admin-title"
          >
            Kiểm tra quyền quản trị
          </h1>

          {access.status === "loading" && (
            <p aria-live="polite" className="mt-5 text-[#65625E]" role="status">
              Đang kiểm tra phiên đăng nhập và quyền truy cập...
            </p>
          )}

          {access.status === "signed-out" && (
            <div className="mt-5 space-y-4">
              <p>Bạn vui lòng đăng nhập để kiểm tra quyền truy cập.</p>
              <Link
                className="button-primary"
                href="/sign-in"
              >
                Đăng nhập
              </Link>
            </div>
          )}

          {access.status === "denied" && (
            <p aria-live="polite" className="mt-5" role="status">
              Bạn không có quyền truy cập trang này.
            </p>
          )}

          {access.status === "admin" && (
            <div className="mt-5 space-y-5">
              <div aria-live="polite" className="space-y-2" role="status">
                <p className="text-xl font-medium text-[#542C2D]">
                  Xin chào Admin cà phuê!
                </p>
                <p>Bạn đã được cấp quyền quản lý quán.</p>
              </div>
              <Link className="button-primary" href="/admin/partners">
                Quản lý đối tác
              </Link>
              <button
                className="button-primary"
                disabled={logoutPending}
                onClick={handleSignOut}
                type="button"
              >
                {logoutPending ? "Đang đăng xuất..." : "Đăng xuất"}
              </button>
              {logoutError && (
                <p className="text-sm text-red-700" role="alert">
                  {logoutError}
                </p>
              )}
            </div>
          )}

          {access.status === "error" && (
            <div aria-live="assertive" className="mt-5 space-y-2" role="alert">
              <p className="font-medium text-[#542C2D]">
                Không thể kiểm tra quyền truy cập do lỗi xác thực hoặc truy vấn
                cơ sở dữ liệu.
              </p>
              <p className="break-words text-sm text-[#65625E]">
                Chi tiết: {access.message}
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
