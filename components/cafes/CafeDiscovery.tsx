"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";

export type Cafe = {
  id: string;
  name: string;
  address: string;
  area: string | null;
  rating: number | null;
  review_count: number | null;
  price_range: string | null;
  image_url: string | null;
};

type Filters = {
  areas: string[];
  prices: string[];
};

const EMPTY_FILTERS: Filters = { areas: [], prices: [] };

const CAFE_PHOTOS: Record<string, string> = {
  "Cott.ON Hub (Coworking and Cafe)": "/cafes/cotton.JPG",
  "Every Half Coffee Roasters – Tú Xương": "/cafes/everyhalf.JPG",
  "Hoff Specialty Coffee by BeanHop – Võ Thị Sáu": "/cafes/hoff.JPG",
  "Make Room Café – Nguyễn Bỉnh Khiêm": "/cafes/makeroom.JPG",
  "Sipply Coffee Roastery": "/cafes/sipply.JPG",
};

function filterCafes(cafes: Cafe[], filters: Filters) {
  return cafes.filter((cafe) => {
    const matchesArea =
      filters.areas.length === 0 ||
      (cafe.area !== null && filters.areas.includes(cafe.area));
    const matchesPrice =
      filters.prices.length === 0 ||
      (cafe.price_range !== null && filters.prices.includes(cafe.price_range));

    return matchesArea && matchesPrice;
  });
}

function toggleValue(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

function FilterChip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={selected}
      className={`filter-chip min-h-11 rounded border px-4 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#542C2D] ${
        selected
          ? "border-[#542C2D] bg-[#542C2D] text-white"
          : "border-[#D7D4CE] bg-[#FFFEFC] text-[#242424] hover:border-[#542C2D] hover:bg-[#BDF3F4]/30"
      }`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

export function CafeDiscovery({ cafes }: { cafes: Cafe[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);

  const areas = useMemo(
    () =>
      [...new Set(cafes.map((cafe) => cafe.area).filter(
        (area): area is string => Boolean(area?.trim()),
      ))].sort((a, b) => a.localeCompare(b, "vi")),
    [cafes],
  );
  const prices = useMemo(
    () =>
      [...new Set(cafes.map((cafe) => cafe.price_range).filter(
        (price): price is string => Boolean(price?.trim()),
      ))].sort((a, b) => a.localeCompare(b, "vi")),
    [cafes],
  );

  const visibleCafes = useMemo(
    () => filterCafes(cafes, filters),
    [cafes, filters],
  );
  const draftResultCount = useMemo(
    () => filterCafes(cafes, draftFilters).length,
    [cafes, draftFilters],
  );
  const activeFilterCount = filters.areas.length + filters.prices.length;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  function openFilters() {
    setDraftFilters({
      areas: [...filters.areas],
      prices: [...filters.prices],
    });
    setIsOpen(true);
  }

  function clearAllFilters() {
    setFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
  }

  function applyFilters() {
    setFilters({
      areas: [...draftFilters.areas],
      prices: [...draftFilters.prices],
    });
    setIsOpen(false);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p aria-live="polite" className="font-body text-sm text-[#65625E]">
          {`Tìm thấy ${visibleCafes.length} quán cà phê`}
        </p>
        <button
          aria-haspopup="dialog"
          className="filter-open-button inline-flex min-h-11 items-center gap-2 rounded border border-[#542C2D] bg-transparent px-4 text-sm text-[#542C2D] transition-colors hover:bg-[#BDF3F4]/40"
          onClick={openFilters}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            viewBox="0 0 20 20"
          >
            <path
              d="M3 5h14M5.5 10h9M8 15h4"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.7"
            />
          </svg>
          Bộ lọc
          {activeFilterCount > 0 && (
            <span className="flex size-5 items-center justify-center rounded-sm bg-[#542C2D] text-xs text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      <dialog
        aria-labelledby="cafe-filter-title"
        className="cafe-filter-dialog"
        onCancel={() => setIsOpen(false)}
        onClose={() => setIsOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
        }}
        ref={dialogRef}
      >
        <div className="filter-dialog-content">
          <header className="mb-7 flex items-start justify-between gap-4">
            <div>
              <p className="font-body mb-1 text-sm text-[#542C2D]">
                chọn theo gu của bạn
              </p>
              <h2
                className="font-body text-3xl font-medium tracking-tight"
                id="cafe-filter-title"
              >
                Bộ lọc
              </h2>
            </div>
            <button
              aria-label="Đóng bộ lọc"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded text-2xl text-[#65625E] hover:bg-[#BDF3F4]/40"
              onClick={() => setIsOpen(false)}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>

          <div className="filter-dialog-options space-y-7">
            <fieldset>
              <legend className="font-body mb-3 text-xl font-medium tracking-tight">Khu vực</legend>
              {areas.length > 0 ? (
                <div className="flex flex-wrap gap-2.5">
                  {areas.map((area) => (
                    <FilterChip
                      key={area}
                      label={area}
                      onClick={() =>
                        setDraftFilters((current) => ({
                          ...current,
                          areas: toggleValue(current.areas, area),
                        }))
                      }
                      selected={draftFilters.areas.includes(area)}
                    />
                  ))}
                </div>
              ) : (
                <p className="font-body text-sm text-[#65625E]">
                  Chưa có dữ liệu khu vực.
                </p>
              )}
            </fieldset>

            <fieldset>
              <legend className="font-body mb-3 text-xl font-medium tracking-tight">
                Khoảng giá
              </legend>
              {prices.length > 0 ? (
                <div className="flex flex-wrap gap-2.5">
                  {prices.map((price) => (
                    <FilterChip
                      key={price}
                      label={price}
                      onClick={() =>
                        setDraftFilters((current) => ({
                          ...current,
                          prices: toggleValue(current.prices, price),
                        }))
                      }
                      selected={draftFilters.prices.includes(price)}
                    />
                  ))}
                </div>
              ) : (
                <p className="font-body text-sm text-[#65625E]">
                  Chưa có dữ liệu khoảng giá.
                </p>
              )}
            </fieldset>
          </div>

          <footer className="filter-dialog-footer mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#D7D4CE] pt-5">
            <button
              className="font-body min-h-11 rounded px-3 text-sm text-[#542C2D] underline decoration-[#542C2D]/50 underline-offset-4 hover:bg-[#BDF3F4]/30"
              onClick={clearAllFilters}
              type="button"
            >
              Xóa tất cả
            </button>
            <button
              className="button-primary min-w-44"
              onClick={applyFilters}
              type="button"
            >
              Xem {draftResultCount} kết quả
            </button>
          </footer>
        </div>
      </dialog>

      {visibleCafes.length > 0 ? (
        <div className="cafe-grid grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleCafes.map((cafe) => (
            <article
              key={cafe.id}
              className="cafe-card flex h-full flex-col overflow-hidden transition-colors hover:border-[#542C2D]"
            >
              <div className="cafe-card-photo relative aspect-[4/3] overflow-hidden bg-[#F3F0E9]">
                {CAFE_PHOTOS[cafe.name] ? (
                  <Image
                    alt={`Ảnh ${cafe.name}`}
                    className="object-cover"
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    src={CAFE_PHOTOS[cafe.name]}
                  />
                ) : (
                  <div
                    aria-label={`Chưa có ảnh ${cafe.name}`}
                    className="flex h-full items-center justify-center text-[#542C2D]"
                    role="img"
                  >
                    <svg aria-hidden="true" className="size-10" fill="none" viewBox="0 0 40 40">
                      <path d="M10 17h19v10a8 8 0 0 1-8 8h-3a8 8 0 0 1-8-8V17Zm19 3h2a4 4 0 0 1 0 8h-3M15 12c-2-2 2-3 0-5m7 5c-2-2 2-3 0-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                    </svg>
                  </div>
                )}
                <span
                  aria-hidden="true"
                  className="absolute right-4 top-4 flex size-10 items-center justify-center rounded bg-[#BDF3F4] text-[#542C2D]"
                >
                  <svg className="size-5" fill="none" viewBox="0 0 24 24">
                    <path
                      d="M20.8 8.7c0 5.2-8.8 10-8.8 10s-8.8-4.8-8.8-10a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                  </svg>
                </span>
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 left-4 rounded border border-[#D7D4CE] bg-[#F7F6F2] px-3 py-1 text-xs text-[#542C2D]"
                >
                  ☕ cà phuê
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <h2 className="cafe-card-title font-body mb-4 text-2xl font-medium leading-tight tracking-tight text-[#242424]">
                  {cafe.name}
                </h2>

                <div className="font-body mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#444]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#542C2D]">
                    <span aria-hidden="true">★</span>
                    <span>{cafe.rating ?? "Chưa có đánh giá"}</span>
                  </span>
                  <span aria-hidden="true" className="text-[#B6B0A6]">·</span>
                  <span>
                    {cafe.review_count === null
                      ? "Chưa có lượt đánh giá"
                      : `${cafe.review_count} lượt đánh giá`}
                  </span>
                  <span aria-hidden="true" className="text-[#B6B0A6]">·</span>
                  <span className="font-medium text-[#242424]">
                    {cafe.price_range ?? "Chưa có dữ liệu giá"}
                  </span>
                </div>

                <p className="font-body mb-5 flex items-start gap-2 text-sm leading-6 text-[#65625E]">
                  <svg
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-[#542C2D]"
                    fill="none"
                    viewBox="0 0 20 20"
                  >
                    <path
                      d="M16 8.3c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                    />
                    <circle cx="10" cy="8" r="2" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <span>
                    {cafe.area && <span className="font-medium text-[#333]">{cafe.area} · </span>}
                    {cafe.address}
                  </span>
                </p>

                <div className="mt-auto border-t border-[#E8E4DC] pt-4">
                  <button
                    aria-label={`Khám phá quán ${cafe.name}; trang chi tiết chưa khả dụng`}
                    className="cafe-card-action button-primary w-full"
                    disabled
                    title="Trang chi tiết quán chưa khả dụng"
                    type="button"
                  >
                    Khám phá quán
                    <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                      <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
                    </svg>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="filter-empty-state rounded-md border border-[#D7D4CE] px-6 py-14 text-center">
          <span aria-hidden="true" className="text-3xl">
            ☕
          </span>
          <h2 className="font-body mt-3 text-2xl font-medium tracking-tight">
            Chưa tìm thấy quán phù hợp
          </h2>
          <p className="font-body mx-auto mt-2 max-w-md text-sm leading-6 text-[#65625E]">
            Thử đổi khu vực hoặc khoảng giá để khám phá thêm quán nhé.
          </p>
          <button
            className="font-body mt-5 min-h-11 rounded border border-[#542C2D] px-4 text-sm text-[#542C2D] hover:bg-[#BDF3F4]/40"
            onClick={clearAllFilters}
            type="button"
          >
            Xóa bộ lọc
          </button>
        </div>
      )}
    </>
  );
}
