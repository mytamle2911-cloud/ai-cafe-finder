"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PartnerWorkspace from "@/components/partner/PartnerWorkspace";
import { supabase } from "@/lib/supabase";

type PartnerApplication = {
  id: string;
  cafe_id: string | null;
  cafe_name: string;
  cafe_address: string;
  position: string;
  status: string;
  rejection_reason: string | null;
  created_at: string;
};

type PageState =
  | { status: "loading" }
  | { status: "ready"; applications: PartnerApplication[] }
  | { status: "error"; message: string };

const positionLabels: Record<string, string> = {
  owner: "Chủ quán",
  manager: "Quản lý",
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không xác định"
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export default function PartnerPage() {
  const router = useRouter();
  const [pageState, setPageState] = useState<PageState>({ status: "loading" });
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const currentUserId = useRef<string | null>(null);
  const sessionObserved = useRef(false);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") {
        currentUserId.current = session?.user.id ?? null;
        sessionObserved.current = true;
        return;
      }
      sessionObserved.current = true;
      const nextUserId = session?.user.id ?? null;
      if (currentUserId.current !== nextUserId) {
        currentUserId.current = nextUserId;
        setPageState({ status: "loading" });
        setLogoutPending(false);
        setLogoutError("");
        setSessionRevision((revision) => revision + 1);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPartnerApplications() {
      let requestUserId: string | null = null;
      try {
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        const userId = userData.user?.id ?? null;
        requestUserId = userId;
        if (
          sessionObserved.current &&
          currentUserId.current !== userId
        ) return;
        currentUserId.current = userId;
        sessionObserved.current = true;
        if (userError) {
          throw new Error(`Không thể xác minh phiên đăng nhập: ${userError.message}`);
        }
        if (!userId) {
          if (active && currentUserId.current === null) {
            router.replace("/sign-in?role=partner");
          }
          return;
        }

        const { data: adminEntries, error: adminError } = await supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", userId)
          .limit(1);
        if (adminError) {
          throw new Error(`Không thể xác minh quyền Admin: ${adminError.message}`);
        }
        if (!active || currentUserId.current !== userId) return;
        if (adminEntries.length > 0) {
          router.replace("/admin");
          return;
        }

        const { data: applications, error: applicationsError } = await supabase
          .from("cafe_partners")
          .select(
            "id, cafe_id, cafe_name, cafe_address, position, status, rejection_reason, created_at",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (applicationsError) {
          throw new Error(`Không thể tải hồ sơ đối tác: ${applicationsError.message}`);
        }
        if (!active || currentUserId.current !== userId) return;
        if (!applications || applications.length === 0) {
          router.replace("/");
          return;
        }
        if (
          active &&
          sessionObserved.current &&
          currentUserId.current === userId
        ) setPageState({ status: "ready", applications });
      } catch (error) {
        if (!active || (sessionObserved.current && currentUserId.current !== requestUserId)) {
          return;
        }
        if (!requestUserId) {
          router.replace("/sign-in?role=partner");
        } else {
          setPageState({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "Đã xảy ra lỗi không xác định.",
          });
        }
      }
    }

    void loadPartnerApplications();
    return () => {
      active = false;
    };
  }, [retryAttempt, router, sessionRevision]);

  async function handleSignOut() {
    setLogoutPending(true);
    setLogoutError("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setLogoutError(`Không thể đăng xuất: ${error.message}`);
        return;
      }
      router.replace("/sign-in");
      router.refresh();
    } catch (error) {
      setLogoutError(
        error instanceof Error
          ? `Không thể đăng xuất: ${error.message}`
          : "Không thể đăng xuất do lỗi kết nối. Vui lòng thử lại.",
      );
    } finally {
      setLogoutPending(false);
    }
  }

  const hasApprovedApplication =
    pageState.status === "ready" &&
    pageState.applications.some((application) => application.status === "approved");

  if (pageState.status === "ready" && hasApprovedApplication) {
    return (
      <PartnerWorkspace
        applications={pageState.applications}
        logoutPending={logoutPending}
        logoutError={logoutError}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424] sm:px-8 sm:py-12 lg:px-12">
      <div className="mx-auto w-full max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D7D4CE] pb-5">
          <Link
            aria-label="Về trang chủ cà phuê"
            className="font-brand text-3xl text-[#542C2D]"
            href="/"
          >
            cà phuê
          </Link>
          <button
            className="rounded-md border border-[#542C2D] px-5 py-3 text-sm font-medium text-[#542C2D] transition-colors hover:bg-[#BDF3F4]"
            disabled={logoutPending}
            onClick={handleSignOut}
            type="button"
          >
            {logoutPending ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </header>

        {pageState.status === "loading" && (
          <p className="py-12 text-[#65625E]" role="status">
            Đang xác minh tài khoản và tải hồ sơ...
          </p>
        )}

        {pageState.status === "error" && (
          <section className="mt-8 rounded-xl border border-[#D7D4CE] bg-white p-6 sm:p-8">
            <h1 className="text-2xl font-medium tracking-tight text-[#542C2D]">
              Chưa thể tải trang đối tác
            </h1>
            <p className="mt-4 break-words text-sm leading-6 text-red-700" role="alert">
              {pageState.message}
            </p>
            <button
              className="button-primary mt-6"
              onClick={() => {
                setPageState({ status: "loading" });
                setRetryAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Thử lại
            </button>
          </section>
        )}

        {pageState.status === "ready" && (
          <section className="mt-8">
            <p className="mb-2 text-sm text-[#542C2D]">khu vực đối tác</p>
            <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
              Hồ sơ quán của bạn
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#65625E]">
              Theo dõi trạng thái xét duyệt của từng hồ sơ đối tác.
            </p>
            {logoutError && (
              <p className="mt-5 text-sm text-red-700" role="alert">
                {logoutError}
              </p>
            )}

            <div className="mt-7 space-y-5">
              {pageState.applications.map((application) => (
                <article
                  className="rounded-xl border border-[#D7D4CE] bg-white p-5 sm:p-7"
                  key={application.id}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-sm text-[#65625E]">
                        {positionLabels[application.position] ?? application.position}
                      </p>
                      <h2 className="mt-1 text-xl font-medium tracking-tight text-[#542C2D]">
                        {application.cafe_name}
                      </h2>
                      <p className="mt-2 text-sm leading-6 text-[#65625E]">
                        {application.cafe_address}
                      </p>
                    </div>
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs ${
                        application.status === "approved"
                          ? "bg-[#BDF3F4] text-[#263F3F]"
                          : application.status === "rejected"
                            ? "bg-[#F1E5E3] text-[#542C2D]"
                            : "bg-[#F2EEE6] text-[#542C2D]"
                      }`}
                    >
                      {application.status === "approved"
                        ? "Đã duyệt"
                        : application.status === "rejected"
                          ? "Đã từ chối"
                          : application.status === "pending"
                            ? "Chờ duyệt"
                            : application.status}
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-[#65625E]">
                    Ngày gửi: {formatDate(application.created_at)}
                  </p>
                  {application.status === "pending" && (
                    <p className="mt-5 border-t border-[#E8E5DF] pt-4 text-base font-medium text-[#542C2D]">
                      Hồ sơ đang chờ xét duyệt.
                    </p>
                  )}
                  {application.status === "approved" && (
                    <div className="mt-5 border-t border-[#E8E5DF] pt-4">
                      <p className="text-base font-medium text-[#542C2D]">
                        Chào mừng bạn đến với cà phuê!
                      </p>
                      <p className="mt-2 text-sm text-[#65625E]">
                        Quán được duyệt:{" "}
                        <span className="font-medium text-[#542C2D]">
                          {application.cafe_name}
                        </span>
                      </p>
                    </div>
                  )}
                  {application.status === "rejected" && (
                    <div className="mt-5 border-t border-[#E8E5DF] pt-4">
                      <p className="text-sm font-medium text-[#542C2D]">
                        Hồ sơ chưa được duyệt.
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[#65625E]">
                        Lý do: {application.rejection_reason || "Chưa có lý do được cung cấp."}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>

          </section>
        )}
      </div>
    </main>
  );
}
