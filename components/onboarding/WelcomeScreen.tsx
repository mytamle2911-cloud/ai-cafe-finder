"use client";

import Image from "next/image";
import Link from "next/link";

type WelcomeScreenProps = {
  onGetStarted: () => void;
};

export function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <main className="welcome-screen min-h-dvh bg-white text-[#191919]">
      <div className="mx-auto grid min-h-dvh w-full max-w-7xl grid-rows-[1fr_auto] px-6 pb-6 pt-6 sm:px-10 sm:pb-8 lg:px-16">
        <section className="grid items-center gap-8 py-8 md:grid-cols-2 md:gap-10 lg:gap-16">
          <div className="order-1 flex justify-center md:justify-start">
            <h1 className="font-brand text-center text-6xl leading-none tracking-wide sm:text-7xl lg:text-8xl">
              cà phuê
            </h1>
          </div>

          <div className="order-2 mx-auto w-full max-w-[38rem]">
            <Image
              alt="Hai chú mèo nằm trong những chiếc tách cà phê"
              className="h-auto w-full object-contain"
              height={831}
              priority
              sizes="(max-width: 767px) 90vw, 50vw"
              src="/logo.jpg"
              width={1079}
            />
          </div>
        </section>

        <div className="flex justify-center">
          <div className="flex flex-col items-center gap-3">
            <button
              aria-label="Bắt đầu khám phá"
              className="button-primary group"
              onClick={onGetStarted}
              type="button"
            >
              Bắt đầu khám phá
              <span
                aria-hidden="true"
                className="text-lg transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
              >
                →
              </span>
            </button>
            <div className="font-body flex items-center gap-4 text-sm font-light">
              <Link
                className="text-[#555] underline decoration-[#A3A3A3] underline-offset-4 hover:text-[#3050B5] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3050B5]"
                href="/sign-in"
              >
                Đăng nhập
              </Link>
              <span aria-hidden="true" className="text-[#A3A3A3]">
                ·
              </span>
              <Link
                className="text-[#3050B5] underline decoration-[#3050B5]/40 underline-offset-4 hover:decoration-[#3050B5] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3050B5]"
                href="/sign-up"
              >
                Đăng ký
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
