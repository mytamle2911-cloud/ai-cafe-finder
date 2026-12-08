"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CustomerNavigation } from "@/components/customer/CustomerNavigation";
import {
  cancelMyReservation,
  listMyReservationsWithDetails,
  ReservationServiceError,
  type CustomerReservationDetails,
  type ReservationStatus,
} from "@/lib/reservations";
import { supabase } from "@/lib/supabase";

type LoadState = "checking" | "loading" | "ready" | "error";

const statusLabels: Record<ReservationStatus, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã giữ bàn",
  checked_in: "Đang sử dụng bàn",
  completed: "Đã hoàn tất",
  cancelled: "Đã hủy",
  rejected: "Lượt đặt thử đã bị từ chối",
  expired: "Đã hết thời gian giữ",
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Chưa có thời gian"
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function isCancellable(status: ReservationStatus): boolean {
  return status === "pending" || status === "confirmed";
}

function ReservationCountdown({ deadline }: { deadline: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  const deadlineMs = new Date(deadline).getTime();
  if (!Number.isFinite(deadlineMs)) {
    return <span>Chưa có thời hạn hợp lệ.</span>;
  }
  if (now === null) return <span>Đang tính thời gian còn lại...</span>;

  const remainingSeconds = Math.max(0, Math.ceil((deadlineMs - now) / 1000));
  if (remainingSeconds === 0) {
    return (
      <span>
        Đã qua thời hạn hiển thị. Hãy tải lại để xem trạng thái lượt đặt thử.
      </span>
    );
  }

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  return (
    <span>
      {minutes > 0 ? `${minutes} phút ` : ""}
      {seconds} giây
    </span>
  );
}

export default function MyReservationsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [reservationLoad, setReservationLoad] = useState<
    | {
        key: string;
        status: "ready";
        items: CustomerReservationDetails[];
      }
    | { key: string; status: "error"; message: string }
    | null
  >(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionId, setActionId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const requestKey = userId ? `${userId}:${refreshVersion}` : null;
  const currentLoad =
    requestKey && reservationLoad?.key === requestKey ? reservationLoad : null;
  const loadState: LoadState = !authChecked || !userId
    ? "checking"
    : currentLoad?.status ?? "loading";
  const reservations =
    currentLoad?.status === "ready" ? currentLoad.items : [];
  const loadError =
    currentLoad?.status === "error" ? currentLoad.message : "";

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      setAuthChecked(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (!userId) {
      router.replace(
        `/sign-in?role=customer&next=${encodeURIComponent("/reservations")}`,
      );
      return;
    }

    let active = true;
    void listMyReservationsWithDetails()
      .then((items) => {
        if (!active) return;
        setReservationLoad({
          key: `${userId}:${refreshVersion}`,
          status: "ready",
          items,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setReservationLoad({
          key: `${userId}:${refreshVersion}`,
          status: "error",
          message:
          error instanceof ReservationServiceError
            ? `Chưa thể tải lượt đặt bàn (mã lỗi ${error.code}).`
            : "Chưa thể tải lượt đặt bàn. Vui lòng thử lại.",
        });
      });

    return () => {
      active = false;
    };
  }, [authChecked, refreshVersion, router, userId]);

  async function cancelReservation(reservationId: string) {
    setActionId(reservationId);
    setErrorMessage("");
    try {
      const updated = await cancelMyReservation(reservationId);
      if (currentLoad?.status === "ready" && requestKey) {
        setReservationLoad({
          key: requestKey,
          status: "ready",
          items: currentLoad.items.map((item) =>
            item.id === reservationId ? { ...item, ...updated } : item,
          ),
        });
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ReservationServiceError
          ? `Chưa thể hủy lượt đặt (mã lỗi ${error.code}). Vui lòng tải lại trạng thái.`
          : "Chưa thể hủy lượt đặt. Vui lòng tải lại trạng thái.",
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <CustomerNavigation>
      <main className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D7D4CE] pb-5">
          <div>
            <p className="font-body text-sm text-[#542C2D]">góc của bạn</p>
            <h1 className="font-body mt-1 text-3xl font-medium text-[#542C2D] sm:text-4xl">
              Lượt đặt mô phỏng của tui
            </h1>
          </div>
          <button
            className="min-h-11 rounded border border-[#542C2D] px-4 text-sm text-[#542C2D] hover:bg-[#BDF3F4]/50"
            disabled={loadState === "loading"}
            onClick={() => setRefreshVersion((version) => version + 1)}
            type="button"
          >
            Tải lại trạng thái
          </button>
        </header>

        {loadState === "checking" || loadState === "loading" ? (
          <p className="mt-6 text-sm text-[#65625E]" role="status">
            Đang tải lượt đặt bàn...
          </p>
        ) : loadState === "error" ? (
          <div className="mt-6 rounded border border-red-300 bg-white p-4">
            <p className="text-sm text-red-800" role="alert">
              {loadError || errorMessage}
            </p>
            <button
              className="mt-3 min-h-10 text-sm text-[#542C2D] underline underline-offset-4"
              onClick={() => setRefreshVersion((version) => version + 1)}
              type="button"
            >
              Thử lại
            </button>
          </div>
        ) : reservations.length === 0 ? (
          <div className="mt-7 rounded-md border border-[#D7D4CE] bg-[#FFFEFC] px-6 py-12 text-center">
            <h2 className="font-body text-2xl font-medium text-[#542C2D]">
              Bạn chưa có lượt đặt bàn nào
            </h2>
            <p className="font-body mx-auto mt-2 max-w-md text-sm leading-6 text-[#65625E]">
              Khám phá một quán và chọn bàn đang có thể đặt để bắt đầu nhé.
            </p>
            <Link className="button-primary mt-5" href="/">
              Khám phá quán
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {errorMessage && (
              <p className="rounded border border-red-300 bg-white p-3 text-sm text-red-800" role="alert">
                {errorMessage}
              </p>
            )}
            {reservations.map((reservation) => (
              <article
                className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-5 sm:p-6"
                key={reservation.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-body text-xl font-medium text-[#542C2D]">
                      {reservation.cafe_name ?? "Quán cà phê"}
                    </h2>
                    {reservation.cafe_address && (
                      <p className="mt-1 text-sm leading-6 text-[#65625E]">
                        {reservation.cafe_address}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full border border-[#D7D4CE] bg-[#F2F0EA] px-3 py-1 text-sm text-[#542C2D]">
                    {statusLabels[reservation.status]}
                  </span>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-[#E8E4DC] pt-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#65625E]">Bàn</dt>
                    <dd className="mt-1 text-sm">
                      {reservation.seat_number
                        ? `Bàn ${reservation.seat_number}`
                        : "Không còn thông tin bàn"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65625E]">Số khách</dt>
                    <dd className="mt-1 text-sm">{reservation.party_size}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65625E]">Dự kiến đến</dt>
                    <dd className="mt-1 text-sm">
                      {formatDate(reservation.estimated_arrival_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65625E]">
                      {reservation.status === "pending"
                        ? "Thời gian chờ xác nhận mô phỏng"
                        : reservation.status === "confirmed"
                          ? "Bàn được giữ trong"
                          : "Tạo lúc"}
                    </dt>
                    <dd className="mt-1 text-sm">
                      {reservation.status === "pending" ||
                      reservation.status === "confirmed" ? (
                        <ReservationCountdown deadline={reservation.expires_at} />
                      ) : (
                        formatDate(reservation.created_at)
                      )}
                    </dd>
                  </div>
                </dl>

                {reservation.status === "pending" && (
                  <p className="mt-4 rounded bg-[#F2F0EA] p-3 text-sm leading-6 text-[#65625E]">
                    Lượt đặt thử đang chờ xác nhận mô phỏng. Bạn có thể hủy trong thời gian chờ.
                  </p>
                )}
                {reservation.status === "confirmed" && (
                  <div className="mt-4 rounded border border-[#A9D8D5] bg-[#BDF3F4]/30 p-4">
                    <p className="text-sm font-medium text-[#542C2D]">
                      Mã lượt đặt: <span className="text-lg">{reservation.id.slice(0, 8)}</span>
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#514947]">
                      Mã này chỉ dùng trong phiên bản trải nghiệm.
                    </p>
                    {reservation.cafe_address && (
                      <a
                        className="mt-2 inline-flex min-h-10 items-center text-sm text-[#542C2D] underline underline-offset-4"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(reservation.cafe_address)}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Chỉ đường trên Google Maps →
                      </a>
                    )}
                  </div>
                )}
                {reservation.status === "checked_in" && (
                  <p className="mt-4 rounded bg-[#F2F0EA] p-4 text-sm leading-6 text-[#542C2D]">
                    Đang sử dụng bàn. Chúc bạn cà phê vui vẻ!
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DC] pt-4">
                  <p className={`text-xs text-[#65625E] ${reservation.status === "confirmed" ? "sr-only" : ""}`}>
                    Mã lượt đặt: {reservation.id.slice(0, 8)}
                  </p>
                  {isCancellable(reservation.status) && (
                    <button
                      className="min-h-11 rounded border border-[#542C2D] px-4 text-sm text-[#542C2D] hover:bg-[#BDF3F4]/50"
                      disabled={actionId !== null}
                      onClick={() => void cancelReservation(reservation.id)}
                      type="button"
                    >
                      {actionId === reservation.id ? "Đang hủy..." : "Hủy lượt đặt"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </CustomerNavigation>
  );
}
