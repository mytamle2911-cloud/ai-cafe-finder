"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type AuthMode = "sign-in" | "sign-up";
type AccountType = "customer" | "partner";

const errorMessages: Record<string, string> = {
  email_address_invalid: "Địa chỉ email chưa hợp lệ.",
  email_not_confirmed: "Bạn cần xác nhận email trước khi đăng nhập.",
  invalid_credentials: "Email hoặc mật khẩu chưa chính xác.",
  over_email_send_rate_limit:
    "Bạn đã thử quá nhiều lần. Vui lòng chờ một chút rồi thử lại.",
  signup_disabled: "Hiện chưa thể tạo tài khoản mới.",
  user_already_exists: "Email này đã có tài khoản. Hãy đăng nhập nhé.",
  weak_password: "Mật khẩu chưa đủ mạnh. Hãy thử một mật khẩu khác.",
};

const emailConfirmationMessage =
  "Tài khoản đã được tạo nhưng Supabase vẫn yêu cầu xác nhận email. Hãy tắt “Confirm email” trong Supabase Dashboard → Authentication → Sign In / Providers → Email để đăng nhập ngay sau khi đăng ký.";

function getErrorMessage(error: AuthError) {
  return (
    errorMessages[error.code ?? ""] ??
    `Chưa thể hoàn tất yêu cầu. Vui lòng thử lại. (Mã lỗi: ${error.code ?? "không xác định"})`
  );
}

function getSafeNextPath(value: string | null): string | null {
  if (value === "/" || value === "/reservations") return value;
  if (
    value &&
    /^\/cafes\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
  ) {
    return value;
  }
  return null;
}

function RoleIcon({ role }: { role: AccountType }) {
  if (role === "customer") {
    return (
      <svg aria-hidden="true" className="size-6" fill="none" viewBox="0 0 24 24">
        <path
          d="M4 10.5 12 4l8 6.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 6 18.5v-8Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.6"
        />
        <path
          d="M9.5 20v-6h5v6M8 9h8"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.6"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="size-6" fill="none" viewBox="0 0 24 24">
      <path
        d="M5 10h14l-1.2 9H6.2L5 10ZM4 10l2-5h12l2 5M8 10v9m8-9v9M3.5 10h17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="M9 5c0-1 .6-1.5 1.5-1.5S12 4 12 5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function RoleSelection({
  selected,
  onChange,
  mode,
}: {
  selected: AccountType | null;
  onChange: (role: AccountType) => void;
  mode: AuthMode;
}) {
  return (
    <fieldset className="mt-7 space-y-3">
      <legend className="font-body mb-3 text-sm font-medium text-[#542C2D]">
        {mode === "sign-in" ? "Bạn đăng nhập với vai trò nào?" : "Chọn loại tài khoản"}
      </legend>
      {(
        [
          {
            role: "customer",
            title: "Người dùng",
            description: "Tìm quán, tìm bàn, đi cà phê.",
          },
          {
            role: "partner",
            title: "Đối tác cà phê",
            description: "Quản lý quán và chỗ ngồi.",
          },
        ] as const
      ).map(({ role, title, description }) => (
        <label className="block cursor-pointer" key={role}>
          <input
            checked={selected === role}
            className="peer sr-only"
            name={`${mode}-account-type`}
            onChange={() => onChange(role)}
            type="radio"
            value={role}
          />
          <span className="flex items-start gap-4 rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 transition-colors peer-checked:border-[#542C2D] peer-checked:bg-[#BDF3F4] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#542C2D] sm:p-5">
            <span className="mt-0.5 shrink-0 text-[#542C2D]">
              <RoleIcon role={role} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-body block text-base font-medium tracking-tight text-[#542C2D]">
                {title}
              </span>
              <span className="font-body mt-1 block text-sm leading-6 text-[#65625E]">
                {description}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                selected === role
                  ? "border-[#542C2D] bg-[#542C2D] text-white"
                  : "border-[#B8B4AC] text-transparent"
              }`}
            >
              <svg className="size-3" fill="none" viewBox="0 0 12 12">
                <path
                  d="m2.5 6 2.2 2.2 4.8-4.8"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                />
              </svg>
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function AuthScreen({
  mode,
}: {
  mode: AuthMode;
}) {
  const isSignUp = mode === "sign-up";
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryRole = searchParams.get("role");
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const initialRole =
    queryRole === "customer" || queryRole === "partner" ? queryRole : null;
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedRole, setSelectedRole] = useState<AccountType | null>(null);
  const accountType = selectedRole ?? initialRole;
  const [showRegistration, setShowRegistration] = useState(false);
  const [roleMismatchMessage, setRoleMismatchMessage] = useState("");

  function getAuthLink(path: string): string {
    const params = new URLSearchParams();
    if (accountType) params.set("role", accountType);
    if (nextPath) params.set("next", nextPath);
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }

  function changeAccountType(role: AccountType) {
    setSelectedRole(role);
    setRoleMismatchMessage("");
    setErrorMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorMessage("");
    setSuccessMessage("");
    setRoleMismatchMessage("");

    if (!accountType) {
      setErrorMessage("Vui lòng chọn loại tài khoản trước khi tiếp tục.");
      setPending(false);
      return;
    }

    if (isSignUp && accountType !== "customer") {
      router.push("/partner/sign-up");
      setPending(false);
      return;
    }

    if (isSignUp && !username.trim()) {
      setErrorMessage("Vui lòng nhập tên người dùng.");
      setPending(false);
      return;
    }

    if (isSignUp && password !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận chưa khớp.");
      setPending(false);
      return;
    }

    try {
      const result = isSignUp
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: { username: username.trim() },
            },
          })
        : await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

      if (result.error) {
        setErrorMessage(getErrorMessage(result.error));
        return;
      }

      if (result.data.session && isSignUp) {
        router.replace(nextPath ?? "/");
        router.refresh();
        return;
      }

      if (result.data.session) {
        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          setErrorMessage(
            "Đăng nhập thành công nhưng chưa thể xác minh danh tính. Vui lòng thử lại.",
          );
          return;
        }

        const { data: adminEntries, error: adminError } = await supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", userData.user.id)
          .limit(1);

        if (adminError) {
          setErrorMessage(
            "Đăng nhập thành công nhưng chưa thể kiểm tra quyền Admin. Vui lòng thử lại.",
          );
          return;
        }

        if (adminEntries.length > 0) {
          router.replace("/admin");
          router.refresh();
          return;
        }

        const { data: partnerApplications, error: partnerError } = await supabase
          .from("cafe_partners")
          .select("id, status")
          .eq("user_id", userData.user.id)
          .limit(100);

        if (partnerError) {
          setErrorMessage(
            "Đăng nhập thành công nhưng chưa thể kiểm tra hồ sơ đối tác. Vui lòng thử lại.",
          );
          return;
        }

        const isPartner = partnerApplications.length > 0;
        if (accountType === "partner" && !isPartner) {
          setRoleMismatchMessage(
            "Tài khoản này chưa có hồ sơ đối tác cà phê. Hãy chọn “Người dùng” để tiếp tục, hoặc đăng ký đối tác để gửi hồ sơ quán.",
          );
          return;
        }
        if (accountType === "customer" && isPartner) {
          setRoleMismatchMessage(
            "Tài khoản này có hồ sơ đối tác cà phê. Hãy chọn “Đối tác cà phê” để xem trạng thái hồ sơ và quản lý các chi nhánh đã được duyệt.",
          );
          return;
        }

        router.replace(isPartner ? "/partner" : nextPath ?? "/");
        router.refresh();
        return;
      }

      if (isSignUp && result.data.user) {
        setSuccessMessage(emailConfirmationMessage);
        return;
      }

      setErrorMessage("Chưa tạo được phiên đăng nhập. Vui lòng thử lại.");
    } catch {
      setErrorMessage("Không thể kết nối đến dịch vụ đăng nhập. Vui lòng thử lại.");
    } finally {
      setPending(false);
    }
  }

  if (isSignUp && !showRegistration) {
    return (
      <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424] sm:px-8 lg:px-12">
        <div className="mx-auto grid min-h-[calc(100dvh-4rem)] w-full max-w-6xl items-center gap-10 md:grid-cols-2 lg:gap-20">
          <section className="mx-auto w-full max-w-md">
            <Link
              aria-label="Về trang chủ cà phuê"
              className="font-brand inline-block text-3xl text-[#542C2D]"
              href="/"
            >
              cà phuê
            </Link>

            <div className="mt-8 border-t border-[#D7D4CE] pt-8 sm:mt-12">
              <p className="font-body mb-2 text-sm text-[#542C2D]">bắt đầu hành trình</p>
              <h1 className="font-body text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
                Bạn đến cà phuê với vai trò nào?
              </h1>
              <p className="font-body mt-4 text-base leading-7 text-[#65625E]">
                Chọn loại tài khoản phù hợp để tiếp tục.
              </p>
            </div>

            <RoleSelection
              mode={mode}
              onChange={changeAccountType}
              selected={accountType}
            />

            <button
              className="button-primary mt-6 w-full"
              disabled={!accountType}
              onClick={() => {
                if (accountType === "partner") {
                  router.push("/partner/sign-up");
                } else if (accountType === "customer") {
                  setShowRegistration(true);
                }
              }}
              type="button"
            >
              Tiếp tục
            </button>

            <p className="font-body mt-6 text-center text-sm text-[#65625E]">
              Đã có tài khoản?{" "}
              <Link
                className="font-medium text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:decoration-[#542C2D]"
                href={getAuthLink("/sign-in")}
              >
                Đăng nhập
              </Link>
            </p>
          </section>

          <div className="mx-auto w-full max-w-md">
            <div className="relative mx-auto aspect-square w-full max-w-[25rem]">
              <Image
                alt="Mèo con ló đầu khỏi chiếc cốc cà phê"
                className="object-contain"
                fill
                priority
                sizes="(max-width: 767px) 80vw, 400px"
                src="/illustrations/element2.jpg"
              />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424] sm:px-8 lg:px-12">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] w-full max-w-6xl items-center gap-10 md:grid-cols-2 lg:gap-20">
        <section className="order-2 mx-auto w-full max-w-md md:order-1">
          <Link
            aria-label="Về trang chủ cà phuê"
            className="font-brand inline-block text-3xl text-[#542C2D]"
            href="/"
          >
            cà phuê
          </Link>

          <div className="mt-8 border-t border-[#D7D4CE] pt-8 sm:mt-12">
            {isSignUp && (
              <button
                className="font-body mb-5 text-sm text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:decoration-[#542C2D]"
                onClick={() => setShowRegistration(false)}
                type="button"
              >
                ← Quay lại chọn loại tài khoản
              </button>
            )}
            <p className="font-body mb-2 text-sm text-[#542C2D]">
              {isSignUp ? "bắt đầu hành trình" : "mừng bạn quay lại"}
            </p>
            <h1 className="font-body text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
              {isSignUp ? "tạo tài khoản" : "đăng nhập"}
            </h1>
            <p className="font-body mt-4 text-base leading-7 text-[#65625E]">
              {isSignUp
                ? "Tạo một góc nhỏ của riêng bạn để bắt đầu khám phá."
                : "Đăng nhập để tiếp tục hành trình tìm quán hợp gu."}
            </p>
          </div>

          {!isSignUp && (
            <RoleSelection
              mode={mode}
              onChange={changeAccountType}
              selected={accountType}
            />
          )}

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            {isSignUp && (
              <div>
                <label
                  className="font-body mb-2 block text-sm"
                  htmlFor="sign-up-username"
                >
                  Tên người dùng
                </label>
                <input
                  autoComplete="nickname"
                  className="editorial-input w-full text-base"
                  id="sign-up-username"
                  name="username"
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Tên bạn muốn mọi người gọi"
                  required
                  type="text"
                  value={username}
                />
              </div>
            )}

            <div>
              <label
                className="font-body mb-2 block text-sm"
                htmlFor={`${mode}-email`}
              >
                Email
              </label>
              <input
                autoComplete="email"
                className="editorial-input w-full text-base"
                id={`${mode}-email`}
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="ban@email.com"
                required
                type="email"
                value={email}
              />
            </div>

            <div>
              <label
                className="font-body mb-2 block text-sm"
                htmlFor={`${mode}-password`}
              >
                Mật khẩu
              </label>
              <input
                autoComplete={isSignUp ? "new-password" : "current-password"}
                className="editorial-input w-full text-base"
                id={`${mode}-password`}
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Nhập mật khẩu"
                required
                type="password"
                value={password}
                minLength={6}
              />
            </div>

            {isSignUp && (
              <div>
                <label
                  className="font-body mb-2 block text-sm"
                  htmlFor="sign-up-confirm-password"
                >
                  Xác nhận mật khẩu
                </label>
                <input
                  autoComplete="new-password"
                  className="editorial-input w-full text-base"
                  id="sign-up-confirm-password"
                  name="confirm-password"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  required
                  type="password"
                  value={confirmPassword}
                  minLength={6}
                />
              </div>
            )}

            {errorMessage && (
              <p
                aria-live="polite"
                className="font-body text-sm leading-6 text-red-700"
                role="alert"
              >
                {errorMessage}
              </p>
            )}

            {roleMismatchMessage && (
              <p
                aria-live="polite"
                className="font-body rounded-md border border-[#D7D4CE] bg-[#BDF3F4]/40 p-4 text-sm leading-6 text-[#542C2D]"
                role="alert"
              >
                {roleMismatchMessage}
              </p>
            )}
            {roleMismatchMessage && accountType === "partner" && (
              <Link
                className="font-body inline-block text-sm font-medium text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:decoration-[#542C2D]"
                href="/partner/sign-up"
              >
                Đăng ký đối tác cà phê
              </Link>
            )}

            {successMessage && (
              <p
                aria-live="polite"
                className="font-body text-sm leading-6 text-[#542C2D]"
                role="status"
              >
                {successMessage}
              </p>
            )}

            <button
              className="button-primary w-full"
              disabled={pending || !accountType}
              type="submit"
            >
              {pending
                ? "Đang xử lý..."
                : isSignUp
                  ? "Tạo tài khoản"
                  : "Đăng nhập"}
            </button>
          </form>

          <p className="font-body mt-6 text-center text-sm text-[#65625E]">
            {isSignUp ? "Đã có tài khoản?" : "Bạn chưa có tài khoản?"}{" "}
            <Link
              className="font-medium text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:decoration-[#542C2D]"
              href={getAuthLink(isSignUp ? "/sign-in" : "/sign-up")}
            >
              {isSignUp ? "Đăng nhập" : "Đăng ký"}
            </Link>
          </p>
        </section>

        <div className="order-1 mx-auto w-full max-w-md md:order-2">
          <div className="relative mx-auto aspect-square w-full max-w-[25rem]">
            <Image
              alt={
                isSignUp
                  ? "Mèo con ló đầu khỏi chiếc cốc cà phê"
                  : "Nhân vật vẽ tay ló đầu khỏi tách cà phê nóng"
              }
              className="object-contain"
              fill
              priority
              sizes="(max-width: 767px) 80vw, 400px"
              src={
                isSignUp
                  ? "/illustrations/element2.jpg"
                  : "/illustrations/element1.jpg"
              }
            />
          </div>
        </div>
      </div>
    </main>
  );
}
