import { Suspense } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-[#F7F6F2] px-5 py-8 text-[#242424]">
          <p className="font-body mx-auto max-w-md text-sm text-[#65625E]">
            Đang tải trang đăng ký...
          </p>
        </main>
      }
    >
      <AuthScreen mode="sign-up" />
    </Suspense>
  );
}
