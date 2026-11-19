"use client";

import { useState } from "react";

type OnboardingFlowProps = {
  onBackToWelcome: () => void;
  onComplete: () => void;
};

const slides = [
  {
    eyebrow: "khám phá",
    title: "tìm quán hợp gu",
    description:
      "Khám phá những quán cà phê hợp với khu vực, túi tiền và tâm trạng của bạn.",
    illustration: "discover",
    label: "Nét vẽ bản đồ, đường đi và ghim địa điểm quán cà phê",
  },
  {
    eyebrow: "góc của bạn",
    title: "một góc dành cho bạn",
    description:
      "Học bài, làm việc hay tám chuyện — luôn có một quán phù hợp.",
    illustration: "space",
    label: "Nét vẽ chiếc bàn, ghế ngồi, máy tính và tách cà phê",
  },
  {
    eyebrow: "đúng gu",
    title: "bớt tìm, thêm chill",
    description: "Tìm không gian, tiện ích và kiểu chỗ ngồi đúng ý bạn.",
    illustration: "enjoy",
    label: "Nét vẽ tách cà phê cùng những ngôi sao nhỏ",
  },
] as const;

function SlideIllustration({
  kind,
  label,
}: {
  kind: (typeof slides)[number]["illustration"];
  label: string;
}) {
  return (
    <svg
      aria-label={label}
      className="h-full w-full overflow-visible"
      fill="none"
      role="img"
      viewBox="0 0 480 360"
    >
      {kind === "discover" && (
        <>
          <path
            d="M92 235c36-8 39-41 75-42 32-1 35 26 63 23 29-3 33-37 66-37 29 0 40 22 88 8"
            stroke="#3050B5"
            strokeDasharray="2 11"
            strokeLinecap="round"
            strokeWidth="4"
          />
          <path
            d="M107 202c-8-34 7-72 35-91 29-20 73-16 98 7 11 10 18 24 21 38"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M114 207c-5-31 9-65 35-82 25-16 63-14 84 7 9 9 15 20 18 32"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M235 163c-17 0-30 13-30 29 0 22 30 48 30 48s30-26 30-48c0-16-13-29-30-29Z"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M237 167c-15 0-26 11-26 25 0 18 25 40 25 40"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="2"
          />
          <circle cx="235" cy="191" r="8" stroke="#191919" strokeWidth="3" />
          <path
            d="M324 111c-15 1-27 12-27 26 0 18 24 39 24 39s27-20 27-38c0-15-10-26-24-27Z"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M167 267c20 8 40 8 57 3m116-4c17 3 33-1 46-9"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="4"
          />
          <path
            d="m360 99 5 10 11 2-8 7 2 11-10-5-9 5 2-11-8-7 11-2 4-10Z"
            stroke="#191919"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <circle cx="130" cy="124" r="3" fill="#3050B5" />
          <circle cx="378" cy="216" r="3" fill="#191919" />
        </>
      )}

      {kind === "space" && (
        <>
          <path
            d="M90 251c61-4 127 4 190 1 43-2 78-7 111-4"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M96 256c59-3 126 5 185 2 42-2 78-6 108-3"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
          <path
            d="m130 255-5 51m12-51 1 51m121-51 5 51m-12-51-1 51"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M145 226c2-17 8-24 23-25h20m-43 26c2-12 8-17 20-18h21"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M155 225v-20c0-8 6-14 14-14h26v37h-40Zm1-3 40-1"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M232 248h89m-80 2 9-8h58l10 8m-60-8 7-6h38l7 6"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M354 223c-1-12 8-20 20-20 10 0 17 7 17 17v27h-37v-24Zm36 1h8c10 0 16 7 16 16s-8 17-18 17h-10m-29-26c2 2 5 2 8 1 3-2 6-2 9 0"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M368 190c-7-10 7-14 1-23m15 22c-7-10 7-14 1-22"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M112 180c8-13 12-16 25-18m-15 24c8-6 13-7 20-7"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="m300 126 4 9 10 2-8 6 2 10-9-5-9 5 2-10-8-6 10-2 6-9Z"
            stroke="#191919"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </>
      )}

      {kind === "enjoy" && (
        <>
          <path
            d="M156 178c28-5 110-4 143 1l-4 76c-1 19-17 31-37 32-20 2-54 1-72-4-17-4-25-14-26-30l-4-75Z"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M159 183c29-4 102-4 136 1m-131 5c32-3 99-2 126 1"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
          <path
            d="M299 195c18-4 39 4 40 22 1 16-16 31-43 29m42-46c20-5 35 6 35 21 0 14-12 24-31 27"
            stroke="#191919"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d="M192 164c-10-15 9-18 1-33m34 32c-11-15 9-18 1-34m32 35c-10-15 9-18 1-33"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path
            d="M180 278c31 7 76 8 105-1"
            stroke="#3050B5"
            strokeLinecap="round"
            strokeWidth="4"
          />
          <path
            d="m121 121 7 13 14 2-10 10 2 14-13-7-13 7 2-14-10-10 14-2 7-13Z"
            stroke="#191919"
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
          <path
            d="m355 111 5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2 5-10Z"
            stroke="#3050B5"
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
          <path
            d="M111 225c6 4 11 4 16 0m228 82c6-7 13-9 20-8m-20 8c7-1 12 1 17 6"
            stroke="#191919"
            strokeLinecap="round"
            strokeWidth="2.5"
          />
          <circle cx="352" cy="164" r="3" fill="#3050B5" />
          <circle cx="137" cy="294" r="3" fill="#191919" />
        </>
      )}
    </svg>
  );
}

export function OnboardingFlow({
  onBackToWelcome,
  onComplete,
}: OnboardingFlowProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = slides[activeSlide];
  const isLastSlide = activeSlide === slides.length - 1;

  function goBack() {
    if (activeSlide === 0) {
      onBackToWelcome();
      return;
    }

    setActiveSlide((current) => current - 1);
  }

  function goNext() {
    if (isLastSlide) {
      onComplete();
      return;
    }

    setActiveSlide((current) => current + 1);
  }

  return (
    <main className="onboarding-screen min-h-dvh overflow-hidden bg-white text-[#191919]">
      <div className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-6 pb-6 pt-5 sm:px-10 sm:pb-8 lg:px-16">
        <header className="flex min-h-11 items-center justify-between">
          <button
            aria-label="Quay lại"
            className="inline-flex min-h-11 min-w-11 items-center justify-start rounded-full text-sm font-light text-[#555] transition-colors hover:text-[#191919] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3050B5]"
            onClick={goBack}
            type="button"
          >
            <span aria-hidden="true" className="mr-2 text-lg">
              ←
            </span>
            Quay lại
          </button>

          <button
            className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-light text-[#555] transition-colors hover:bg-[#F5F5F5] hover:text-[#191919] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3050B5]"
            onClick={onComplete}
            type="button"
          >
            Bỏ qua
          </button>
        </header>

        <div
          aria-label={`Bước ${activeSlide + 1} trong ${slides.length}`}
          className="mx-auto mt-4 flex w-full max-w-7xl gap-2"
          role="group"
        >
          {slides.map((item, index) => (
            <span
              aria-current={index === activeSlide ? "step" : undefined}
              aria-label={`Bước ${index + 1}: ${item.eyebrow}`}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                index <= activeSlide ? "bg-[#3050B5]" : "bg-[#E8E8E8]"
              }`}
              key={item.eyebrow}
            />
          ))}
        </div>

        <div
          aria-live="polite"
          className="grid flex-1 items-center gap-2 py-4 lg:grid-cols-[1fr_1fr] lg:gap-16 lg:py-8"
        >
          <div className="mx-auto aspect-[1.32/1] w-full max-w-xl lg:aspect-[1.2/1]">
            <SlideIllustration
              key={slide.illustration}
              kind={slide.illustration}
              label={slide.label}
            />
          </div>

          <section className="mx-auto flex w-full max-w-xl flex-col lg:mx-0">
            <p className="mb-3 text-sm font-light text-[#3050B5]">
              {slide.eyebrow}
            </p>
            <h1
              className="font-display text-[clamp(2.6rem,9vw,5.25rem)] leading-[1.05] tracking-wide"
              key={slide.title}
            >
              {slide.title}
            </h1>
            <p className="mt-4 max-w-lg text-base font-light leading-7 text-[#555] sm:text-lg sm:leading-8">
              {slide.description}
            </p>

            <div className="mt-7 flex items-center justify-between gap-4 sm:mt-9">
              <span className="text-sm font-light tabular-nums text-[#555]">
                0{activeSlide + 1} <span className="mx-1">/</span> 0
                {slides.length}
              </span>

              <button
                className="button-primary min-w-40"
                onClick={goNext}
                type="button"
              >
                {isLastSlide ? "Bắt đầu" : "Tiếp theo"}
                {!isLastSlide && <span aria-hidden="true">→</span>}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
