"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type AuthMode = "sign-in" | "sign-up";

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

export function AuthScreen({ mode }: { mode: AuthMode }) {
  const isSignUp = mode === "sign-up";
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorMessage("");
    setSuccessMessage("");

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

      if (result.data.session) {
        router.replace("/");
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

  return (
    <main className="min-h-dvh bg-white px-5 py-8 text-[#191919] sm:px-8 lg:px-12">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] w-full max-w-6xl items-center gap-10 md:grid-cols-2 lg:gap-20">
        <section className="order-2 mx-auto w-full max-w-md md:order-1">
          <Link
            aria-label="Về trang chủ cà phuê"
            className="font-brand inline-block text-3xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3050B5]"
            href="/"
          >
            cà phuê
          </Link>

          <div className="mt-10 sm:mt-14">
            <p className="font-body mb-2 text-sm font-light text-[#3050B5]">
              {isSignUp ? "bắt đầu hành trình" : "mừng bạn quay lại"}
            </p>
            <h1 className="font-display text-5xl leading-tight sm:text-6xl">
              {isSignUp ? "tạo tài khoản" : "đăng nhập"}
            </h1>
            <p className="font-body mt-4 text-base font-light leading-7 text-[#555]">
              {isSignUp
                ? "Tạo một góc nhỏ của riêng bạn để bắt đầu khám phá."
                : "Đăng nhập để tiếp tục hành trình tìm quán hợp gu."}
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            {isSignUp && (
              <div>
                <label
                  className="font-body mb-2 block text-sm font-light"
                  htmlFor="sign-up-username"
                >
                  Tên người dùng
                </label>
                <input
                  autoComplete="nickname"
                  className="font-body min-h-12 w-full rounded-xl border border-[#D8D8D8] bg-white px-4 text-base font-light outline-none transition-colors placeholder:text-[#8A8A8A] focus:border-[#3050B5] focus:ring-2 focus:ring-[#3050B5]/20"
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
                className="font-body mb-2 block text-sm font-light"
                htmlFor={`${mode}-email`}
              >
                Email
              </label>
              <input
                autoComplete="email"
                className="font-body min-h-12 w-full rounded-xl border border-[#D8D8D8] bg-white px-4 text-base font-light outline-none transition-colors placeholder:text-[#8A8A8A] focus:border-[#3050B5] focus:ring-2 focus:ring-[#3050B5]/20"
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
                className="font-body mb-2 block text-sm font-light"
                htmlFor={`${mode}-password`}
              >
                Mật khẩu
              </label>
              <input
                autoComplete={isSignUp ? "new-password" : "current-password"}
                className="font-body min-h-12 w-full rounded-xl border border-[#D8D8D8] bg-white px-4 text-base font-light outline-none transition-colors placeholder:text-[#8A8A8A] focus:border-[#3050B5] focus:ring-2 focus:ring-[#3050B5]/20"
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
                  className="font-body mb-2 block text-sm font-light"
                  htmlFor="sign-up-confirm-password"
                >
                  Xác nhận mật khẩu
                </label>
                <input
                  autoComplete="new-password"
                  className="font-body min-h-12 w-full rounded-xl border border-[#D8D8D8] bg-white px-4 text-base font-light outline-none transition-colors placeholder:text-[#8A8A8A] focus:border-[#3050B5] focus:ring-2 focus:ring-[#3050B5]/20"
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

            {successMessage && (
              <p
                aria-live="polite"
                className="font-body text-sm leading-6 text-[#3050B5]"
                role="status"
              >
                {successMessage}
              </p>
            )}

            <button
              className="button-primary w-full"
              disabled={pending}
              type="submit"
            >
              {pending
                ? "Đang xử lý..."
                : isSignUp
                  ? "Tạo tài khoản"
                  : "Đăng nhập"}
            </button>
          </form>

          <p className="font-body mt-6 text-center text-sm font-light text-[#555]">
            {isSignUp ? "Đã có tài khoản?" : "Bạn chưa có tài khoản?"}{" "}
            <Link
              className="font-medium text-[#3050B5] underline decoration-[#3050B5]/40 underline-offset-4 hover:decoration-[#3050B5] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3050B5]"
              href={isSignUp ? "/sign-in" : "/sign-up"}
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
