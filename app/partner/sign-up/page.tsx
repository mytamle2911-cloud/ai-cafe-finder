"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { supabase, supabaseAnon } from "@/lib/supabase";

type Cafe = {
  id: string;
  name: string;
  address: string;
};

type ApplicationType = "existing_cafe" | "new_cafe";
type PartnerRole = "owner" | "manager";
type CafeLoadState = "loading" | "loaded" | "error";

const authErrorMessages: Record<string, string> = {
  email_address_invalid: "Địa chỉ email chưa hợp lệ.",
  email_not_confirmed:
    "Bạn cần xác nhận email trước khi có thể gửi hồ sơ. Hãy xác nhận email rồi thử lại.",
  invalid_credentials: "Email hoặc mật khẩu chưa chính xác.",
  over_email_send_rate_limit:
    "Bạn đã thử quá nhiều lần. Vui lòng chờ một chút rồi thử lại.",
  signup_disabled: "Hiện chưa thể tạo tài khoản mới.",
  user_already_exists:
    "Email này đã có tài khoản. Hãy dùng email khác hoặc đăng nhập bằng tài khoản đó.",
  weak_password: "Mật khẩu chưa đủ mạnh. Hãy thử một mật khẩu khác.",
};

function getAuthErrorMessage(error: AuthError) {
  return (
    authErrorMessages[error.code ?? ""] ??
    `Không thể xác thực tài khoản. Vui lòng thử lại. (Mã lỗi: ${error.code ?? "không xác định"})`
  );
}

export default function PartnerSignUpPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<PartnerRole | "">("");
  const [applicationType, setApplicationType] =
    useState<ApplicationType>("existing_cafe");
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [cafeLoadState, setCafeLoadState] =
    useState<CafeLoadState>("loading");
  const [cafeLoadError, setCafeLoadError] = useState("");
  const [cafeLoadAttempt, setCafeLoadAttempt] = useState(0);
  const [cafeSearch, setCafeSearch] = useState("");
  const [selectedCafeIds, setSelectedCafeIds] = useState<string[]>([]);
  const [newCafeName, setNewCafeName] = useState("");
  const [newCafeAddress, setNewCafeAddress] = useState("");
  const [accountCreated, setAccountCreated] = useState(false);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedApplicationCount, setSubmittedApplicationCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const submissionLock = useRef(false);

  useEffect(() => {
    let active = true;

    async function fetchCafes() {
      try {
        const { data, error } = await supabaseAnon
          .from("cafes")
          .select("id, name, address")
          .order("name");

        if (!active) {
          return;
        }

        if (error) {
          setCafeLoadError(
            `Dịch vụ trả về lỗi ${error.code || "không xác định"}.`,
          );
          setCafeLoadState("error");
          return;
        }

        setCafes(data ?? []);
        setCafeLoadError("");
        setCafeLoadState("loaded");
      } catch {
        if (active) {
          setCafeLoadError("Không thể kết nối đến cơ sở dữ liệu.");
          setCafeLoadState("error");
        }
      }
    }

    void fetchCafes();

    return () => {
      active = false;
    };
  }, [cafeLoadAttempt]);

  const matchingCafes = cafes.filter((cafe) =>
    `${cafe.name} ${cafe.address}`
      .toLocaleLowerCase("vi")
      .includes(cafeSearch.trim().toLocaleLowerCase("vi")),
  );

  const selectedCafes = selectedCafeIds
    .map((cafeId) => cafes.find((cafe) => cafe.id === cafeId))
    .filter((cafe): cafe is Cafe => cafe !== undefined);

  async function submitApplication(userId: string) {
    const applicationCafes =
      applicationType === "existing_cafe"
        ? selectedCafes
        : newCafeName.trim() && newCafeAddress.trim()
          ? [
              {
                id: null,
                name: newCafeName.trim(),
                address: newCafeAddress.trim(),
              },
            ]
          : [];

    if (applicationCafes.length === 0 || !role) {
      setErrorMessage(
        "Vui lòng kiểm tra lại vai trò và thông tin quán trước khi gửi hồ sơ.",
      );
      return;
    }

    if (applicationType === "existing_cafe") {
      const { data: existingApplications, error: existingError } = await supabase
        .from("cafe_partners")
        .select("cafe_id, status")
        .eq("user_id", userId)
        .in("cafe_id", applicationCafes.map((cafe) => cafe.id))
        .in("status", ["pending", "approved"]);

      if (existingError) {
        setErrorMessage(
          "Không thể kiểm tra hồ sơ đối tác hiện có. Vui lòng thử lại.",
        );
        return;
      }

      const existingCafeIds = new Set(
        (existingApplications ?? []).map((application) => application.cafe_id),
      );
      const duplicateCafes = applicationCafes.filter((cafe) =>
        existingCafeIds.has(cafe.id),
      );
      if (duplicateCafes.length > 0) {
        setErrorMessage(
          `Bạn đã có hồ sơ đang chờ hoặc đã được duyệt tại: ${duplicateCafes.map((cafe) => cafe.name).join(", ")}. Vui lòng bỏ chọn các quán này.`,
        );
        return;
      }
    }

    const applications = applicationCafes.map((cafe) => ({
      user_id: userId,
      full_name: fullName.trim(),
      phone: phone.trim(),
      position: role,
      cafe_id: cafe.id,
      cafe_name: cafe.name,
      cafe_address: cafe.address,
      application_type: applicationType,
      status: "pending",
    }));

    const { error } = await supabase
      .from("cafe_partners")
      .insert(applications);

    if (error) {
      setErrorMessage(
        `Không thể lưu hồ sơ đối tác. Vui lòng thử gửi lại. (Mã lỗi: ${error.code || "không xác định"}${error.message ? ` — ${error.message}` : ""})`,
      );
      return;
    }

    setSubmitted(true);
    setSubmittedApplicationCount(applications.length);
    setErrorMessage("");
    setNoticeMessage("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionLock.current || submitted) {
      return;
    }

    submissionLock.current = true;
    setPending(true);
    setErrorMessage("");
    setNoticeMessage("");
    let accountWasCreated = accountCreated;

    try {
      if (password !== confirmPassword) {
        setErrorMessage("Mật khẩu xác nhận chưa khớp.");
        return;
      }

      if (!/^\+?[\d\s().-]{8,20}$/.test(phone.trim())) {
        setErrorMessage("Vui lòng nhập số điện thoại hợp lệ.");
        return;
      }

      if (
        applicationType === "existing_cafe" &&
        (selectedCafeIds.length === 0 ||
          selectedCafes.length !== selectedCafeIds.length)
      ) {
        setErrorMessage("Vui lòng chọn ít nhất một quán cà phê.");
        return;
      }

      if (
        applicationType === "new_cafe" &&
        (!newCafeName.trim() || !newCafeAddress.trim())
      ) {
        setErrorMessage("Vui lòng nhập tên và địa chỉ quán.");
        return;
      }

      if (!role) {
        setErrorMessage("Vui lòng chọn vai trò của bạn tại quán.");
        return;
      }

      if (!accountCreated) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });

        if (error) {
          setErrorMessage(getAuthErrorMessage(error));
          return;
        }

        if (!data.user) {
          setErrorMessage(
            "Chưa tạo được tài khoản. Vui lòng kiểm tra thông tin và thử lại.",
          );
          return;
        }

        accountWasCreated = true;
        setAccountCreated(true);

        if (!data.session) {
          setNoticeMessage(
            "Tài khoản đã được tạo. Hãy xác nhận email, sau đó chọn gửi lại hồ sơ để tiếp tục.",
          );
          return;
        }
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();

      if (userError) {
        setErrorMessage(
          `Không thể xác minh phiên đăng nhập. Vui lòng thử lại. (Mã lỗi: ${userError.code || "không xác định"})`,
        );
        return;
      }

      let user = userData.user;

      if (!user) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setErrorMessage(getAuthErrorMessage(error));
          return;
        }

        if (!data.user) {
          setErrorMessage(
            "Không tìm thấy phiên đăng nhập hợp lệ. Vui lòng đăng nhập rồi thử lại.",
          );
          return;
        }

        user = data.user;
      }

      if (!user) {
        setErrorMessage(
          "Không tìm thấy người dùng đã xác thực. Vui lòng đăng nhập rồi thử lại.",
        );
        return;
      }

      await submitApplication(user.id);
    } catch {
      setErrorMessage(
        accountWasCreated
          ? "Đã tạo tài khoản nhưng không thể gửi hồ sơ do lỗi kết nối. Vui lòng thử gửi lại."
          : "Không thể kết nối đến dịch vụ đăng ký. Vui lòng thử lại.",
      );
    } finally {
      submissionLock.current = false;
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <main className="min-h-dvh bg-[#F7F6F2] px-5 py-10 text-[#242424] sm:px-8 sm:py-16">
        <section className="mx-auto w-full max-w-2xl border border-[#D7D4CE] bg-[#FFFEFC] p-6 sm:p-10">
          <Link
            aria-label="Về trang chủ cà phuê"
            className="font-brand inline-block text-3xl text-[#542C2D]"
            href="/"
          >
            cà phuê
          </Link>
          <div className="mt-8 border-t border-[#D7D4CE] pt-8">
            <p className="font-body text-xl font-medium text-[#542C2D]" role="status">
              {submittedApplicationCount === 1
                ? "Hồ sơ quán của bạn đang chờ xét duyệt."
                : `${submittedApplicationCount} hồ sơ quán của bạn đang chờ xét duyệt riêng biệt.`}
            </p>
            <Link className="button-primary mt-8" href="/">
              Về trang chủ
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424] sm:px-8 lg:px-12">
      <section className="mx-auto w-full max-w-3xl border border-[#D7D4CE] bg-[#FFFEFC] p-6 sm:p-10">
        <Link
          aria-label="Về trang chủ cà phuê"
          className="font-brand inline-block text-3xl text-[#542C2D]"
          href="/"
        >
          cà phuê
        </Link>

        <div className="mt-8 border-t border-[#D7D4CE] pt-8">
          <p className="font-body mb-2 text-sm text-[#542C2D]">
            dành cho đối tác
          </p>
          <h1 className="font-body text-3xl font-medium tracking-tight sm:text-4xl">
            Đăng ký đối tác quán cà phê
          </h1>
          <p className="font-body mt-4 text-base leading-7 text-[#65625E]">
            Gửi thông tin để cà phuê xét duyệt hồ sơ quán của bạn.
          </p>
        </div>

        <form className="mt-8 space-y-8" onSubmit={handleSubmit}>
          <fieldset className="space-y-5">
            <legend className="font-body mb-4 text-xl font-medium tracking-tight text-[#542C2D]">
              Thông tin tài khoản
            </legend>

            <div>
              <label className="font-body mb-2 block text-sm" htmlFor="full-name">
                Họ và tên
              </label>
              <input
                autoComplete="name"
                className="editorial-input w-full text-base"
                id="full-name"
                maxLength={150}
                onChange={(event) => setFullName(event.target.value)}
                required
                type="text"
                value={fullName}
                disabled={accountCreated}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="font-body mb-2 block text-sm" htmlFor="partner-email">
                  Email
                </label>
                <input
                  autoComplete="email"
                  className="editorial-input w-full text-base"
                  id="partner-email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                  disabled={accountCreated}
                />
              </div>
              <div>
                <label className="font-body mb-2 block text-sm" htmlFor="partner-phone">
                  Số điện thoại
                </label>
                <input
                  autoComplete="tel"
                  className="editorial-input w-full text-base"
                  id="partner-phone"
                  maxLength={20}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                  type="tel"
                  value={phone}
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="font-body mb-2 block text-sm" htmlFor="partner-password">
                  Mật khẩu
                </label>
                <input
                  autoComplete="new-password"
                  className="editorial-input w-full text-base"
                  id="partner-password"
                  minLength={6}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                  disabled={accountCreated}
                />
              </div>
              <div>
                <label
                  className="font-body mb-2 block text-sm"
                  htmlFor="partner-confirm-password"
                >
                  Xác nhận mật khẩu
                </label>
                <input
                  autoComplete="new-password"
                  className="editorial-input w-full text-base"
                  id="partner-confirm-password"
                  minLength={6}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmPassword}
                  disabled={accountCreated}
                />
              </div>
            </div>

            <fieldset>
              <legend className="font-body mb-2 block text-sm">Vai trò</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="cursor-pointer">
                  <input
                    checked={role === "owner"}
                    className="peer sr-only"
                    name="partner-role"
                    onChange={() => setRole("owner")}
                    type="radio"
                    value="owner"
                    required
                  />
                  <span className="block rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 text-sm peer-checked:border-[#542C2D] peer-checked:bg-[#BDF3F4] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#542C2D]">
                    Chủ quán
                  </span>
                </label>
                <label className="cursor-pointer">
                  <input
                    checked={role === "manager"}
                    className="peer sr-only"
                    name="partner-role"
                    onChange={() => setRole("manager")}
                    type="radio"
                    value="manager"
                    required
                  />
                  <span className="block rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 text-sm peer-checked:border-[#542C2D] peer-checked:bg-[#BDF3F4] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#542C2D]">
                    Quản lý
                  </span>
                </label>
              </div>
            </fieldset>
          </fieldset>

          <fieldset className="space-y-5">
            <legend className="font-body mb-4 text-xl font-medium tracking-tight text-[#542C2D]">
              Thông tin quán cà phê
            </legend>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="cursor-pointer">
                <input
                  checked={applicationType === "existing_cafe"}
                  className="peer sr-only"
                  name="application-type"
                  onChange={() => {
                    setApplicationType("existing_cafe");
                    setErrorMessage("");
                  }}
                  type="radio"
                  value="existing_cafe"
                />
                <span className="block rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 text-sm peer-checked:border-[#542C2D] peer-checked:bg-[#BDF3F4] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#542C2D]">
                  Quán đã có trên cà phuê
                </span>
              </label>
              <label className="cursor-pointer">
                <input
                  checked={applicationType === "new_cafe"}
                  className="peer sr-only"
                  name="application-type"
                  onChange={() => {
                    setApplicationType("new_cafe");
                    setErrorMessage("");
                  }}
                  type="radio"
                  value="new_cafe"
                />
                <span className="block rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 text-sm peer-checked:border-[#542C2D] peer-checked:bg-[#BDF3F4] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#542C2D]">
                  Đăng ký quán mới
                </span>
              </label>
            </div>

            {applicationType === "existing_cafe" ? (
              <div className="space-y-4">
                {cafeLoadState === "loading" && (
                  <p className="font-body text-sm text-[#65625E]" role="status">
                    Đang tải danh sách quán...
                  </p>
                )}
                {cafeLoadState === "error" && (
                  <div className="space-y-3" role="alert">
                    <p className="font-body text-sm text-red-700">
                      Không thể tải danh sách quán. {cafeLoadError} Vui lòng thử lại hoặc đăng ký quán mới.
                    </p>
                    <button
                      className="font-body text-sm text-[#542C2D] underline underline-offset-4"
                      onClick={() => {
                        setCafeLoadState("loading");
                        setCafeLoadAttempt((attempt) => attempt + 1);
                      }}
                      type="button"
                    >
                      Tải lại danh sách
                    </button>
                  </div>
                )}
                {cafeLoadState === "loaded" && (
                  <>
                    <div>
                      <label className="font-body mb-2 block text-sm" htmlFor="cafe-search">
                        Tìm quán theo tên hoặc địa chỉ
                      </label>
                      <input
                        autoComplete="off"
                        className="editorial-input w-full text-base"
                        id="cafe-search"
                        onChange={(event) => setCafeSearch(event.target.value)}
                        placeholder="Nhập tên hoặc địa chỉ quán"
                        type="search"
                        value={cafeSearch}
                      />
                    </div>
                    <div
                      aria-label="Chọn một hoặc nhiều quán cà phê"
                      className="max-h-56 space-y-2 overflow-y-auto"
                      role="group"
                    >
                      {matchingCafes.length > 0 ? (
                        matchingCafes.map((cafe) => (
                          <button
                            aria-pressed={selectedCafeIds.includes(cafe.id)}
                            className={`block w-full rounded-md border p-4 text-left transition-colors ${
                              selectedCafeIds.includes(cafe.id)
                                ? "border-[#542C2D] bg-[#BDF3F4]"
                                : "border-[#D7D4CE] bg-[#FFFEFC] hover:border-[#542C2D]"
                            }`}
                            key={cafe.id}
                            onClick={() => {
                              setSelectedCafeIds((current) =>
                                current.includes(cafe.id)
                                  ? current.filter((id) => id !== cafe.id)
                                  : [...current, cafe.id],
                              );
                              setErrorMessage("");
                            }}
                            type="button"
                          >
                            <span className="font-body block text-sm font-medium text-[#542C2D]">
                              {cafe.name}
                            </span>
                            <span className="font-body mt-1 block text-sm text-[#65625E]">
                              {cafe.address}
                            </span>
                            <span className="font-body mt-2 block text-xs text-[#542C2D]">
                              {selectedCafeIds.includes(cafe.id)
                                ? "Đã chọn · nhấn để bỏ chọn"
                                : "Nhấn để chọn"}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="font-body rounded-md border border-[#D7D4CE] p-4 text-sm text-[#65625E]">
                          Không tìm thấy quán phù hợp.
                        </p>
                      )}
                    </div>
                    <div aria-live="polite" className="space-y-2">
                      <p className="font-body text-sm text-[#542C2D]">
                        Đã chọn {selectedCafes.length} quán. Mỗi quán sẽ được
                        gửi thành một hồ sơ chờ duyệt riêng.
                      </p>
                      {selectedCafes.length > 0 && (
                        <ul className="space-y-1">
                          {selectedCafes.map((cafe) => (
                            <li
                              className="font-body text-sm text-[#65625E]"
                              key={cafe.id}
                            >
                              {cafe.name} · {cafe.address}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="font-body mb-2 block text-sm" htmlFor="new-cafe-name">
                    Tên quán
                  </label>
                  <input
                    className="editorial-input w-full text-base"
                    id="new-cafe-name"
                    maxLength={200}
                    onChange={(event) => setNewCafeName(event.target.value)}
                    required
                    type="text"
                    value={newCafeName}
                  />
                </div>
                <div>
                  <label
                    className="font-body mb-2 block text-sm"
                    htmlFor="new-cafe-address"
                  >
                    Địa chỉ quán
                  </label>
                  <input
                    className="editorial-input w-full text-base"
                    id="new-cafe-address"
                    maxLength={500}
                    onChange={(event) => setNewCafeAddress(event.target.value)}
                    required
                    type="text"
                    value={newCafeAddress}
                  />
                </div>
              </div>
            )}
          </fieldset>

          {errorMessage && (
            <p aria-live="polite" className="font-body text-sm leading-6 text-red-700" role="alert">
              {errorMessage}
            </p>
          )}
          {noticeMessage && (
            <p aria-live="polite" className="font-body text-sm leading-6 text-[#542C2D]" role="status">
              {noticeMessage}
            </p>
          )}

          <button
            className="button-primary w-full"
            disabled={pending || submitted}
            type="submit"
          >
            {pending
              ? "Đang gửi hồ sơ..."
              : accountCreated
                ? "Gửi lại hồ sơ"
                : "Tạo tài khoản và gửi hồ sơ"}
          </button>
        </form>

        <p className="font-body mt-6 text-center text-sm text-[#65625E]">
          Đã có tài khoản?{" "}
          <Link
            className="font-medium text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:decoration-[#542C2D]"
            href="/sign-in?role=partner"
          >
            Đăng nhập
          </Link>
        </p>
      </section>
    </main>
  );
}
