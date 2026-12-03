"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, supabaseAnon } from "@/lib/supabase";

type PartnerApplication = {
  id: string;
  user_id: string;
  cafe_id: string | null;
  full_name: string;
  phone: string;
  cafe_name: string;
  cafe_address: string;
  position: string;
  application_type: string;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};

type AccessState = "loading" | "admin" | "error";
type StatusFilter = "all" | "pending" | "approved" | "rejected";
type DecisionStatus = "approved" | "rejected";

const statusLabels: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
};

const applicationTypeLabels: Record<string, string> = {
  existing_cafe: "Quán đã có",
  new_cafe: "Quán mới",
};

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

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Đã xảy ra lỗi không xác định.";
}

export default function PartnerApplicationsPage() {
  const router = useRouter();
  const [access, setAccess] = useState<AccessState>("loading");
  const [accessError, setAccessError] = useState("");
  const [applications, setApplications] = useState<PartnerApplication[]>([]);
  const [validCafeIds, setValidCafeIds] = useState<Set<string>>(new Set());
  const [cafeIdsError, setCafeIdsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedApplication, setSelectedApplication] =
    useState<PartnerApplication | null>(null);
  const [decision, setDecision] = useState<DecisionStatus | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionPending, setActionPending] = useState(false);

  const verifyAdminAccess = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError) {
      throw userError;
    }

    if (!userData.user) {
      router.replace("/sign-in");
      return false;
    }

    const { data: adminEntry, error: adminError } = await supabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError) {
      throw adminError;
    }

    if (!adminEntry) {
      router.replace("/");
      return false;
    }

    return true;
  }, [router]);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const { data, error } = await supabase
        .from("cafe_partners")
        .select(
          "id, user_id, cafe_id, full_name, phone, cafe_name, cafe_address, position, application_type, status, rejection_reason, created_at, updated_at",
        )
        .order("created_at", { ascending: false });

      if (error) {
        throw error;
      }

      setApplications((data ?? []) as PartnerApplication[]);
    } catch (error) {
      setLoadError(
        `Không thể tải hồ sơ đối tác: ${getErrorMessage(error)}`,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const isAdmin = await verifyAdminAccess();

        if (!active || !isAdmin) {
          return;
        }

        setAccess("admin");
        const { data, error } = await supabaseAnon.from("cafes").select("id");

        if (!active) {
          return;
        }

        if (error) {
          setCafeIdsError(
            `Không thể xác minh quán hiện có: ${error.message}`,
          );
        } else {
          setValidCafeIds(new Set((data ?? []).map((cafe) => cafe.id)));
        }

        await loadApplications();
      } catch (error) {
        if (active) {
          setAccess("error");
          setAccessError(getErrorMessage(error));
          setLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [loadApplications, verifyAdminAccess]);

  const counts = useMemo(
    () => ({
      total: applications.length,
      pending: applications.filter((application) => application.status === "pending")
        .length,
      approved: applications.filter((application) => application.status === "approved")
        .length,
      rejected: applications.filter((application) => application.status === "rejected")
        .length,
    }),
    [applications],
  );

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");

    return applications.filter((application) => {
      const matchesName = application.cafe_name
        .toLocaleLowerCase("vi")
        .includes(query);
      const matchesStatus =
        statusFilter === "all" || application.status === statusFilter;
      return matchesName && matchesStatus;
    });
  }, [applications, search, statusFilter]);

  function closeDialog() {
    setSelectedApplication(null);
    setDecision(null);
    setRejectionReason("");
    setActionError("");
  }

  async function handleDecision() {
    if (!selectedApplication || !decision || actionPending) {
      return;
    }

    const reason = rejectionReason.trim();
    if (decision === "rejected" && !reason) {
      setActionError("Vui lòng nhập lý do từ chối hồ sơ.");
      return;
    }

    if (
      decision === "approved" &&
      (selectedApplication.application_type !== "existing_cafe" ||
        !selectedApplication.cafe_id)
    ) {
      setActionError("Chỉ có thể duyệt hồ sơ gắn với quán hiện có.");
      return;
    }

    setActionPending(true);
    setActionError("");

    try {
      const isAdmin = await verifyAdminAccess();
      if (!isAdmin) {
        return;
      }

      if (decision === "approved") {
        const { data: cafe, error: cafeError } = await supabaseAnon
          .from("cafes")
          .select("id")
          .eq("id", selectedApplication.cafe_id!)
          .maybeSingle();

        if (cafeError) {
          throw new Error(
            `Không thể xác minh quán hiện có: ${cafeError.message}`,
          );
        }

        if (!cafe) {
          throw new Error("Quán được liên kết không còn tồn tại.");
        }
      }

      const updateValues =
        decision === "approved"
          ? { status: "approved", updated_at: new Date().toISOString() }
          : {
              status: "rejected",
              rejection_reason: reason,
              updated_at: new Date().toISOString(),
            };
      const { data, error } = await supabase
        .from("cafe_partners")
        .update(updateValues)
        .eq("id", selectedApplication.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error(
          "Hồ sơ không còn ở trạng thái chờ duyệt. Hãy tải lại danh sách.",
        );
      }

      closeDialog();
      await loadApplications();
    } catch (error) {
      setActionError(`Không thể cập nhật hồ sơ: ${getErrorMessage(error)}`);
    } finally {
      setActionPending(false);
    }
  }

  if (access === "loading") {
    return (
      <main className="min-h-dvh bg-[#F7F6F2] px-5 py-10 text-[#242424]">
        <p className="font-body mx-auto max-w-7xl text-[#65625E]" role="status">
          Đang kiểm tra quyền truy cập...
        </p>
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="min-h-dvh bg-[#F7F6F2] px-5 py-10 text-[#242424]">
        <section className="mx-auto max-w-3xl rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-6">
          <Link className="font-brand text-3xl text-[#542C2D]" href="/">
            cà phuê
          </Link>
          <p className="mt-6 text-red-700" role="alert">
            Không thể xác minh quyền Admin: {accessError}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424] sm:px-8 sm:py-12 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D7D4CE] pb-5">
          <Link
            aria-label="Về trang chủ cà phuê"
            className="font-brand text-3xl text-[#542C2D]"
            href="/"
          >
            cà phuê
          </Link>
          <nav aria-label="Điều hướng Admin" className="font-body flex gap-4 text-sm">
            <Link
              className="text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4"
              href="/admin"
            >
              Trang Admin
            </Link>
            <Link className="text-[#542C2D] underline underline-offset-4" href="/">
              Trang chủ
            </Link>
          </nav>
        </header>

        <section className="mt-8">
          <p className="font-body mb-2 text-sm text-[#542C2D]">
            khu vực quản trị
          </p>
          <h1 className="font-body text-3xl font-medium tracking-tight sm:text-4xl">
            Quản lý đối tác
          </h1>
          <p className="font-body mt-3 max-w-2xl text-sm leading-6 text-[#65625E]">
            Xem xét hồ sơ đăng ký đối tác quán cà phê.
          </p>
        </section>

        {cafeIdsError && (
          <p className="mt-6 rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 text-sm text-red-700" role="alert">
            {cafeIdsError} Hồ sơ hiện có sẽ không thể duyệt cho đến khi xác minh được quán.
          </p>
        )}

        <section
          aria-label="Tổng quan hồ sơ"
          className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {[
            ["Tổng hồ sơ", counts.total],
            ["Chờ duyệt", counts.pending],
            ["Đã duyệt", counts.approved],
            ["Đã từ chối", counts.rejected],
          ].map(([label, count]) => (
            <div
              className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 sm:p-5"
              key={label}
            >
              <p className="font-body text-sm text-[#65625E]">{label}</p>
              <p className="mt-2 text-2xl font-medium text-[#542C2D]">
                {count}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-7 rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <div>
              <label className="font-body mb-2 block text-sm" htmlFor="cafe-search">
                Tìm theo tên quán
              </label>
              <input
                className="editorial-input w-full text-base"
                id="cafe-search"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nhập tên quán"
                type="search"
                value={search}
              />
            </div>
            <div>
              <label className="font-body mb-2 block text-sm" htmlFor="status-filter">
                Trạng thái
              </label>
              <select
                className="editorial-input w-full text-base"
                id="status-filter"
                onChange={(event) =>
                  setStatusFilter(event.target.value as StatusFilter)
                }
                value={statusFilter}
              >
                <option value="all">Tất cả</option>
                <option value="pending">Chờ duyệt</option>
                <option value="approved">Đã duyệt</option>
                <option value="rejected">Đã từ chối</option>
              </select>
            </div>
          </div>

          {loadError && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D7D4CE] p-4">
              <p className="text-sm text-red-700" role="alert">
                {loadError}
              </p>
              <button
                className="font-body text-sm font-medium text-[#542C2D] underline underline-offset-4"
                onClick={() => void loadApplications()}
                type="button"
              >
                Thử tải lại
              </button>
            </div>
          )}

          {loading ? (
            <p className="font-body py-12 text-center text-sm text-[#65625E]" role="status">
              Đang tải hồ sơ...
            </p>
          ) : !loadError && filteredApplications.length === 0 ? (
            <p className="font-body py-12 text-center text-sm text-[#65625E]">
              {applications.length === 0
                ? "Chưa có hồ sơ đối tác nào."
                : "Không tìm thấy hồ sơ phù hợp."}
            </p>
          ) : !loadError ? (
            <div className="mt-5 overflow-x-auto">
              <table className="font-body w-full min-w-[1050px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D7D4CE] text-[#65625E]">
                    <th className="px-3 py-3 font-medium">Người đăng ký</th>
                    <th className="px-3 py-3 font-medium">Điện thoại</th>
                    <th className="px-3 py-3 font-medium">Quán</th>
                    <th className="px-3 py-3 font-medium">Địa chỉ</th>
                    <th className="px-3 py-3 font-medium">Vai trò</th>
                    <th className="px-3 py-3 font-medium">Loại hồ sơ</th>
                    <th className="px-3 py-3 font-medium">Ngày gửi</th>
                    <th className="px-3 py-3 font-medium">Trạng thái</th>
                    <th className="px-3 py-3 font-medium">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredApplications.map((application) => (
                    <tr
                      className="border-b border-[#E8E5DF] last:border-0"
                      key={application.id}
                    >
                      <td className="px-3 py-4 font-medium">{application.full_name}</td>
                      <td className="px-3 py-4">{application.phone}</td>
                      <td className="px-3 py-4">{application.cafe_name}</td>
                      <td className="max-w-64 px-3 py-4">{application.cafe_address}</td>
                      <td className="px-3 py-4">
                        {positionLabels[application.position] ?? application.position}
                      </td>
                      <td className="px-3 py-4">
                        {applicationTypeLabels[application.application_type] ??
                          application.application_type}
                      </td>
                      <td className="px-3 py-4">{formatDate(application.created_at)}</td>
                      <td className="px-3 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs ${
                            application.status === "approved"
                              ? "bg-[#BDF3F4] text-[#263F3F]"
                              : application.status === "rejected"
                                ? "bg-[#F1E5E3] text-[#542C2D]"
                                : "bg-[#F2EEE6] text-[#542C2D]"
                          }`}
                        >
                          {statusLabels[application.status] ?? application.status}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <button
                          className="font-medium text-[#542C2D] underline underline-offset-4"
                          onClick={() => {
                            setSelectedApplication(application);
                            setActionError("");
                          }}
                          type="button"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>

      {selectedApplication && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#242424]/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !actionPending) {
              closeDialog();
            }
          }}
        >
          <section
            aria-labelledby="application-dialog-title"
            aria-modal="true"
            className="my-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-md border border-[#D7D4CE] bg-[#F7F6F2] p-5 shadow-xl sm:p-8"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-body mb-2 text-sm text-[#542C2D]">
                  {decision ? "xác nhận xử lý" : "chi tiết hồ sơ"}
                </p>
                <h2
                  className="font-body text-2xl font-medium tracking-tight text-[#542C2D]"
                  id="application-dialog-title"
                >
                  {decision === "approved"
                    ? "Duyệt hồ sơ đối tác?"
                    : decision === "rejected"
                      ? "Từ chối hồ sơ đối tác?"
                      : selectedApplication.cafe_name}
                </h2>
              </div>
              <button
                aria-label="Đóng"
                className="rounded-md border border-[#D7D4CE] px-3 py-2 text-sm"
                disabled={actionPending}
                onClick={closeDialog}
                type="button"
              >
                Đóng
              </button>
            </div>

            {decision ? (
              <div className="mt-6 space-y-4">
                <p className="font-body text-sm leading-6 text-[#65625E]">
                  {decision === "approved"
                    ? `Bạn xác nhận duyệt hồ sơ của ${selectedApplication.full_name} cho quán ${selectedApplication.cafe_name}?`
                    : `Bạn xác nhận từ chối hồ sơ của ${selectedApplication.full_name}?`}
                </p>
                {decision === "rejected" && (
                  <div>
                    <label
                      className="font-body mb-2 block text-sm"
                      htmlFor="rejection-reason"
                    >
                      Lý do từ chối <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      className="editorial-input min-h-28 w-full py-3"
                      id="rejection-reason"
                      maxLength={2000}
                      onChange={(event) => setRejectionReason(event.target.value)}
                      required
                      value={rejectionReason}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  ["Người đăng ký", selectedApplication.full_name],
                  ["ID người dùng", selectedApplication.user_id],
                  ["Điện thoại", selectedApplication.phone],
                  ["Tên quán", selectedApplication.cafe_name],
                  ["Địa chỉ quán", selectedApplication.cafe_address],
                  [
                    "Vai trò",
                    positionLabels[selectedApplication.position] ??
                      selectedApplication.position,
                  ],
                  [
                    "Loại hồ sơ",
                    applicationTypeLabels[selectedApplication.application_type] ??
                      selectedApplication.application_type,
                  ],
                  ["ID quán", selectedApplication.cafe_id ?? "Chưa liên kết"],
                  ["Trạng thái", statusLabels[selectedApplication.status] ?? selectedApplication.status],
                  ["Ngày gửi", formatDate(selectedApplication.created_at)],
                  ["Cập nhật lần cuối", formatDate(selectedApplication.updated_at)],
                  ["Lý do từ chối", selectedApplication.rejection_reason || "Không có"],
                ].map(([label, value]) => (
                  <div
                    className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4"
                    key={label}
                  >
                    <p className="font-body text-xs text-[#65625E]">{label}</p>
                    <p className="mt-1 break-words text-sm">{value}</p>
                  </div>
                ))}
              </div>
            )}

            {actionError && (
              <p className="mt-5 text-sm text-red-700" role="alert">
                {actionError}
              </p>
            )}

            <div className="mt-7 flex flex-wrap justify-end gap-3">
              {decision ? (
                <>
                  <button
                    className="rounded-md border border-[#D7D4CE] px-5 py-3 text-sm"
                    disabled={actionPending}
                    onClick={() => {
                      setDecision(null);
                      setActionError("");
                    }}
                    type="button"
                  >
                    Quay lại
                  </button>
                  <button
                    className="button-primary"
                    disabled={actionPending}
                    onClick={() => void handleDecision()}
                    type="button"
                  >
                    {actionPending
                      ? "Đang cập nhật..."
                      : decision === "approved"
                        ? "Xác nhận duyệt"
                        : "Xác nhận từ chối"}
                  </button>
                </>
              ) : (
                selectedApplication.status === "pending" && (
                  <>
                    {selectedApplication.application_type === "new_cafe" ? (
                      <p className="mr-auto self-center text-sm text-[#65625E]">
                        Cần tạo quán mới trước khi duyệt
                      </p>
                    ) : (
                      <button
                        className="button-primary"
                        disabled={
                          !selectedApplication.cafe_id ||
                          !validCafeIds.has(selectedApplication.cafe_id) ||
                          Boolean(cafeIdsError)
                        }
                        onClick={() => {
                          setDecision("approved");
                          setActionError("");
                        }}
                        type="button"
                      >
                        Duyệt hồ sơ
                      </button>
                    )}
                    <button
                      className="rounded-md border border-[#542C2D] px-5 py-3 text-sm font-medium text-[#542C2D]"
                      onClick={() => {
                        setDecision("rejected");
                        setRejectionReason("");
                        setActionError("");
                      }}
                      type="button"
                    >
                      Từ chối
                    </button>
                  </>
                )
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
