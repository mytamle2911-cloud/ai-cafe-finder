"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  calculateDistanceKm,
  type CafeBranch,
} from "@/lib/cafes";
import { getCafeImages } from "@/lib/cafe-images";
import {
  findAvailableCafeTables,
  getCafeAvailability,
  type AvailableTableRequirements,
} from "@/lib/availability";
import { SeatManagementError, type TablePurpose } from "@/lib/seats";
import { supabase } from "@/lib/supabase";

type Coordinates = { latitude: number; longitude: number };
type CafeGroup = { key: string; title: string; branches: CafeBranch[] };
type AiSearchPayload = {
  status?: string;
  cafes?: unknown;
  clarification?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCafeBranch(value: unknown): CafeBranch | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.address !== "string"
  ) {
    return null;
  }

  const nullableString = (field: unknown) =>
    typeof field === "string" ? field : null;
  const nullableNumber = (field: unknown) =>
    typeof field === "number" && Number.isFinite(field) ? field : null;
  const images = Array.isArray(value.image_urls)
    ? value.image_urls.filter((image): image is string => typeof image === "string")
    : null;

  return {
    id: value.id,
    name: value.name,
    address: value.address,
    area: nullableString(value.area),
    description: nullableString(value.description),
    price_range: nullableString(value.price_range),
    image_url: nullableString(value.image_url),
    image_urls: images,
    brand_slug: nullableString(value.brand_slug),
    latitude: nullableNumber(value.latitude),
    longitude: nullableNumber(value.longitude),
    rating: nullableNumber(value.rating),
    review_count:
      typeof value.review_count === "number" &&
      Number.isInteger(value.review_count)
        ? value.review_count
        : null,
    has_wifi: typeof value.has_wifi === "boolean" ? value.has_wifi : null,
    has_power_outlets:
      typeof value.has_power_outlets === "boolean"
        ? value.has_power_outlets
        : null,
    is_laptop_friendly:
      typeof value.is_laptop_friendly === "boolean"
        ? value.is_laptop_friendly
        : null,
  };
}

function isValidCoordinates(
  coordinates: Coordinates | null,
): coordinates is Coordinates {
  return (
    coordinates !== null &&
    Number.isFinite(coordinates.latitude) &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    Number.isFinite(coordinates.longitude) &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  );
}

function stableBranchSort(a: CafeBranch, b: CafeBranch): number {
  return (
    a.name.localeCompare(b.name, "vi") ||
    a.address.localeCompare(b.address, "vi") ||
    a.id.localeCompare(b.id)
  );
}

function getGroupTitle(cafe: CafeBranch): string {
  return cafe.brand_slug
    ? cafe.name.split(" – ")[0] || cafe.name
    : cafe.name;
}

function branchDistance(
  branch: CafeBranch,
  coordinates: Coordinates | null,
): number | null {
  if (
    !isValidCoordinates(coordinates) ||
    branch.latitude === null ||
    branch.longitude === null
  ) {
    return null;
  }
  return calculateDistanceKm(
    coordinates.latitude,
    coordinates.longitude,
    branch.latitude,
    branch.longitude,
  );
}

function formatDistance(distanceKm: number): string {
  return distanceKm < 1
    ? `${Math.round(distanceKm * 1000)} m`
    : `${distanceKm.toFixed(1)} km`;
}

function groupBranches(
  cafes: CafeBranch[],
  coordinates: Coordinates | null,
  radiusKm: number | null,
): CafeGroup[] {
  const groups = new Map<string, CafeBranch[]>();
  for (const cafe of cafes) {
    const key = cafe.brand_slug ? `brand:${cafe.brand_slug}` : `cafe:${cafe.id}`;
    groups.set(key, [...(groups.get(key) ?? []), cafe]);
  }

  return [...groups.entries()]
    .map(([key, branches]) => {
      const sortedBranches = [...branches].sort((a, b) => {
        const distanceA = branchDistance(a, coordinates);
        const distanceB = branchDistance(b, coordinates);
        if (distanceA !== null || distanceB !== null) {
          if (distanceA === null) return 1;
          if (distanceB === null) return -1;
          return distanceA - distanceB || stableBranchSort(a, b);
        }
        return stableBranchSort(a, b);
      });

      const visibleBranches =
        radiusKm === null || !isValidCoordinates(coordinates)
          ? sortedBranches
          : sortedBranches.filter((branch) => {
              const distance = branchDistance(branch, coordinates);
              return distance !== null && distance <= radiusKm;
            });

      return {
        key,
        title: getGroupTitle(sortedBranches[0]),
        branches: visibleBranches,
      };
    })
    .filter((group) => group.branches.length > 0)
    .sort((a, b) => a.title.localeCompare(b.title, "vi"));
}

export function CafeImageCarousel({
  branch,
  images,
}: {
  branch: CafeBranch;
  images: string[];
}) {
  const [index, setIndex] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const touchStart = useRef<number | null>(null);

  function showImage(nextIndex: number) {
    setIndex((nextIndex + images.length) % images.length);
    setImageFailed(false);
  }

  const currentImage = images[index];
  const safeImage =
    currentImage?.startsWith("/") && !currentImage.startsWith("//")
      ? currentImage
      : null;

  return (
    <div
      aria-label={`Ảnh ${branch.name}`}
      className="relative aspect-[4/3] overflow-hidden bg-[#EEEAE2]"
      onTouchEnd={(event) => {
        if (touchStart.current === null) return;
        const endX = event.changedTouches[0]?.clientX;
        if (endX === undefined) return;
        const difference = endX - touchStart.current;
        if (difference > 45) showImage(index - 1);
        if (difference < -45) showImage(index + 1);
        touchStart.current = null;
      }}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null;
      }}
    >
      {safeImage && !imageFailed ? (
        <Image
          alt={`Ảnh ${branch.name}, ${index + 1} trên ${images.length}`}
          className="object-cover"
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          src={safeImage}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div
          aria-label={`Chưa có ảnh hiển thị cho ${branch.name}`}
          className="flex h-full items-center justify-center text-[#542C2D]"
          role="img"
        >
          <svg aria-hidden="true" className="size-12" fill="none" viewBox="0 0 40 40">
            <path
              d="M10 17h19v10a8 8 0 0 1-8 8h-3a8 8 0 0 1-8-8V17Zm19 3h2a4 4 0 0 1 0 8h-3M15 12c-2-2 2-3 0-5m7 5c-2-2 2-3 0-5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
        </div>
      )}

      {images.length > 1 && (
        <>
          <button
            aria-label="Ảnh trước"
            className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#F7F6F2]/90 text-xl text-[#542C2D] shadow-sm hover:bg-white"
            onClick={() => showImage(index - 1)}
            type="button"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            aria-label="Ảnh tiếp theo"
            className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#F7F6F2]/90 text-xl text-[#542C2D] shadow-sm hover:bg-white"
            onClick={() => showImage(index + 1)}
            type="button"
          >
            <span aria-hidden="true">›</span>
          </button>
          <div
            aria-label={`Ảnh ${index + 1} trên ${images.length}`}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2 rounded-full bg-[#242424]/55 px-3 py-2"
            role="group"
          >
            {images.map((image, imageIndex) => (
              <button
                aria-label={`Xem ảnh ${imageIndex + 1}`}
                aria-pressed={imageIndex === index}
                className={`size-2.5 rounded-full ${
                  imageIndex === index ? "bg-white" : "bg-white/55"
                }`}
                key={`${image}-${imageIndex}`}
                onClick={() => showImage(imageIndex)}
                type="button"
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function statusMessage(
  availability: Awaited<ReturnType<typeof getCafeAvailability>> | null,
): string {
  if (!availability) return "Đang kiểm tra tình trạng bàn...";
  if (!availability.hasTableData) return "Quán chưa cập nhật tình trạng bàn";
  if (availability.tables.length === 0) return "Hiện chưa có bàn trống";
  return `Còn ${availability.tables.length} bàn phù hợp để đặt`;
}

function CafeCard({
  group,
  branch,
  coordinates,
  showBranches,
  onToggleBranches,
  onSelect,
}: {
  group: CafeGroup;
  branch: CafeBranch;
  coordinates: Coordinates | null;
  showBranches: boolean;
  onToggleBranches: () => void;
  onSelect: (branchId: string) => void;
}) {
  const [availabilityRefresh, setAvailabilityRefresh] = useState(0);
  const [availabilityState, setAvailabilityState] = useState<
    | {
        branchId: string;
        result: Awaited<ReturnType<typeof getCafeAvailability>>;
      }
    | { branchId: string; error: string }
    | null
  >(null);
  const images = getCafeImages(branch);

  useEffect(() => {
    let active = true;
    void getCafeAvailability(branch.id)
      .then((result) => {
        if (active) setAvailabilityState({ branchId: branch.id, result });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAvailabilityState({
          branchId: branch.id,
          error:
            error instanceof SeatManagementError
              ? `Chưa thể kiểm tra tình trạng bàn (mã lỗi ${error.code}).`
              : "Chưa thể kiểm tra tình trạng bàn. Vui lòng thử lại sau.",
        });
      });

    return () => {
      active = false;
    };
  }, [availabilityRefresh, branch.id]);

  const currentAvailability =
    availabilityState?.branchId === branch.id ? availabilityState : null;
  const availability =
    currentAvailability && "result" in currentAvailability
      ? currentAvailability.result
      : null;
  const availabilityError =
    currentAvailability && "error" in currentAvailability
      ? currentAvailability.error
      : "";
  const checkingAvailability = currentAvailability === null;
  const checkAvailability = () =>
    setAvailabilityRefresh((revision) => revision + 1);

  const distance = branchDistance(branch, coordinates);
  const detailParams = new URLSearchParams();
  if (isValidCoordinates(coordinates)) {
    detailParams.set("lat", String(coordinates.latitude));
    detailParams.set("lon", String(coordinates.longitude));
  }
  const detailQuery = detailParams.size > 0
    ? `?${detailParams.toString()}`
    : "";

  return (
    <article className="flex min-w-0 flex-col rounded-md border border-[#D7D4CE] bg-[#FFFEFC]">
      <div className="overflow-hidden rounded-t-[5px]">
        <CafeImageCarousel branch={branch} images={images} />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-body text-xs uppercase tracking-[0.12em] text-[#65625E]">
              {group.branches.length > 1 ? group.title : "quán cà phê"}
            </p>
            <h2 className="font-body mt-1 break-words text-xl font-medium leading-snug text-[#542C2D] sm:text-2xl">
              {branch.name}
            </h2>
          </div>
          {typeof branch.rating === "number" &&
            Number.isFinite(branch.rating) && (
            <span className="shrink-0 rounded border border-[#D7D4CE] px-2 py-1 text-sm text-[#542C2D]">
              ★ {branch.rating.toFixed(1)}
            </span>
          )}
        </div>

        <p className="font-body mt-3 flex items-start gap-2 text-sm leading-6 text-[#65625E] lg:min-h-12">
          <span aria-hidden="true" className="text-[#542C2D]">⌖</span>
          <span className="min-w-0 break-words">
            {branch.area && <span className="font-medium text-[#333]">{branch.area} · </span>}
            {branch.address}
          </span>
        </p>

        <div className="font-body mt-3 flex min-h-6 min-w-0 flex-wrap gap-x-3 gap-y-1 text-sm text-[#65625E]">
          {typeof branch.review_count === "number" &&
            Number.isFinite(branch.review_count) && (
            <span className="break-words">{branch.review_count} lượt đánh giá</span>
          )}
          {branch.price_range && (
            <span className="break-words">{branch.price_range}</span>
          )}
          {distance !== null && (
            <span className="break-words">Cách bạn {formatDistance(distance)}</span>
          )}
        </div>

        <div className="mt-4 border-t border-[#E8E4DC] pt-3">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <span className="font-body text-sm text-[#542C2D]" aria-live="polite">
              {checkingAvailability
                ? statusMessage(null)
                : availabilityError
                  ? "Chưa thể xác định tình trạng bàn"
                  : statusMessage(availability)}
            </span>
            <button
              className="min-h-10 rounded px-2 text-sm text-[#542C2D] underline underline-offset-4 hover:bg-[#BDF3F4]/40"
              disabled={checkingAvailability}
              onClick={checkAvailability}
              type="button"
            >
              {availability ? "Kiểm tra lại" : "Kiểm tra bàn"}
            </button>
          </div>
          {availabilityError && (
            <p className="mt-2 text-sm text-red-800" role="alert">
              {availabilityError}
            </p>
          )}
        </div>

        {group.branches.length > 1 && (
          <div className="mt-4">
            <button
              aria-expanded={showBranches}
              className="min-h-10 text-left text-sm font-medium text-[#542C2D] underline underline-offset-4"
              onClick={onToggleBranches}
              type="button"
            >
              {showBranches
                ? "Thu gọn chi nhánh"
                : `Xem ${group.branches.length} chi nhánh`}
            </button>
            {showBranches && (
              <ul className="mt-2 space-y-1 border-l-2 border-[#BDF3F4] pl-3">
                {group.branches.map((option) => (
                  <li key={option.id}>
                    <button
                      aria-current={option.id === branch.id ? "true" : undefined}
                      className={`min-h-11 w-full rounded px-2 text-left text-sm ${
                        option.id === branch.id
                          ? "bg-[#BDF3F4] font-medium text-[#542C2D]"
                          : "text-[#444] hover:bg-[#BDF3F4]/50"
                      }`}
                      onClick={() => onSelect(option.id)}
                      type="button"
                    >
                      <span className="break-words">{option.name}</span>
                      {option.id === branch.id && (
                        <span className="ml-2 text-xs">· đang xem</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-auto pt-5">
          <Link
            className="button-primary w-full"
            href={`/cafes/${encodeURIComponent(branch.id)}${detailQuery}`}
          >
            Xem quán và chọn bàn
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function CustomerDiscovery({ cafes }: { cafes: CafeBranch[] }) {
  const [keyword, setKeyword] = useState("");
  const [area, setArea] = useState("");
  const [priceRange, setPriceRange] = useState("");
  const [wifiOnly, setWifiOnly] = useState(false);
  const [powerOnly, setPowerOnly] = useState(false);
  const [tablePowerOnly, setTablePowerOnly] = useState(false);
  const [laptopOnly, setLaptopOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [outdoorOnly, setOutdoorOnly] = useState(false);
  const [tablePurposes, setTablePurposes] = useState<TablePurpose[]>([]);
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationPending, setLocationPending] = useState(false);
  const [tableMatches, setTableMatches] = useState<{
    key: string;
    branchIds: Set<string>;
  } | null>(null);
  const [tableMatchError, setTableMatchError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [aiQuery, setAiQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CafeBranch[] | null>(null);
  const [searchMessage, setSearchMessage] = useState("");
  const [searchPending, setSearchPending] = useState(false);
  const [selectedBranches, setSelectedBranches] = useState<
    Record<string, string>
  >({});
  const [expandedBranchGroupKey, setExpandedBranchGroupKey] = useState<
    string | null
  >(null);

  const sourceCafes = searchResults ?? cafes;
  const tableRequirements = useMemo<AvailableTableRequirements>(() => ({
    ...(outdoorOnly && { locationType: "outdoor" as const }),
    ...(tablePurposes.length > 0 && {
      purposes: tablePurposes,
    }),
    ...(tablePowerOnly && { powerOutlet: true }),
  }), [outdoorOnly, tablePowerOnly, tablePurposes]);
  const hasTablePreferences = Object.keys(tableRequirements).length > 0;
  const shouldCheckTableMatches = availableOnly || hasTablePreferences;
  const tableMatchKey = JSON.stringify([
    sourceCafes.map(({ id }) => id),
    availableOnly,
    tableRequirements,
  ]);
  const currentTableMatchError =
    tableMatchError?.key === tableMatchKey ? tableMatchError.message : "";
  const areas = useMemo(
    () =>
      [...new Set(cafes.map(({ area: cafeArea }) => cafeArea).filter(
        (value): value is string => Boolean(value?.trim()),
      ))].sort((a, b) => a.localeCompare(b, "vi")),
    [cafes],
  );
  const prices = useMemo(
    () =>
      [...new Set(cafes.map(({ price_range: price }) => price).filter(
        (value): value is string => Boolean(value?.trim()),
      ))].sort((a, b) => a.localeCompare(b, "vi")),
    [cafes],
  );

  useEffect(() => {
    if (!shouldCheckTableMatches) {
      return;
    }

    let active = true;
    void Promise.all(
      sourceCafes.map(async (cafe) => {
        const result = await findAvailableCafeTables(
          cafe.id,
          tableRequirements,
        );
        return result.tables.length > 0 ? cafe.id : null;
      }),
    )
      .then((matches) => {
        if (active) {
          setTableMatches({
            key: tableMatchKey,
            branchIds: new Set(matches.filter((id): id is string => id !== null)),
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setTableMatchError(
          {
            key: tableMatchKey,
            message: error instanceof SeatManagementError
              ? `Chưa thể kiểm tra bàn phù hợp (mã lỗi ${error.code}).`
              : "Chưa thể kiểm tra tình trạng bàn. Vui lòng thử lại.",
          },
        );
      });

    return () => {
      active = false;
    };
  }, [
    shouldCheckTableMatches,
    sourceCafes,
    tableMatchKey,
    tableRequirements,
  ]);

  const filteredCafes = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLocaleLowerCase("vi");
    return sourceCafes.filter((cafe) => {
      const matchesKeyword =
        !normalizedKeyword ||
        `${cafe.name} ${cafe.address} ${cafe.area ?? ""}`
          .toLocaleLowerCase("vi")
          .includes(normalizedKeyword);
      return (
        matchesKeyword &&
        (!area || cafe.area === area) &&
        (!priceRange || cafe.price_range === priceRange) &&
        (!wifiOnly || cafe.has_wifi === true) &&
        (!powerOnly || cafe.has_power_outlets === true) &&
        (!laptopOnly || cafe.is_laptop_friendly === true) &&
        (!shouldCheckTableMatches ||
          (tableMatches?.key === tableMatchKey &&
            tableMatches.branchIds.has(cafe.id)))
      );
    });
  }, [
    area,
    laptopOnly,
    keyword,
    powerOnly,
    priceRange,
    shouldCheckTableMatches,
    sourceCafes,
    tableMatchKey,
    tableMatches,
    wifiOnly,
  ]);
  const groups = useMemo(
    () => groupBranches(filteredCafes, coordinates, radiusKm),
    [coordinates, filteredCafes, radiusKm],
  );

  function locateUser(applyNearbyRadius = false) {
    setLocationMessage("");
    if (!navigator.geolocation) {
      setLocationMessage("Trình duyệt này chưa hỗ trợ chia sẻ vị trí.");
      return;
    }
    setLocationPending(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) => {
        const nextCoordinates = {
          latitude: position.latitude,
          longitude: position.longitude,
        };
        if (!isValidCoordinates(nextCoordinates)) {
          setLocationMessage("Vị trí nhận được không hợp lệ. Bạn có thể thử lại.");
          setLocationPending(false);
          return;
        }
        setCoordinates(nextCoordinates);
        setSelectedBranches({});
        if (applyNearbyRadius) setRadiusKm(5);
        setLocationMessage("Đã dùng vị trí của bạn để sắp xếp chi nhánh gần nhất.");
        setLocationPending(false);
      },
      (error) => {
        const reason =
          error.code === error.PERMISSION_DENIED
            ? "Bạn chưa cấp quyền vị trí."
            : error.code === error.TIMEOUT
              ? "Yêu cầu vị trí đã hết thời gian."
              : "Chưa thể lấy vị trí hiện tại.";
        setLocationMessage(`${reason} Bạn vẫn có thể tìm quán bằng bộ lọc.`);
        setLocationPending(false);
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
    );
  }

  function toggleNearby() {
    if (radiusKm !== null) {
      setRadiusKm(null);
      return;
    }
    if (!isValidCoordinates(coordinates)) {
      locateUser(true);
      return;
    }
    setRadiusKm(5);
  }

  function togglePurpose(purpose: TablePurpose) {
    setTablePurposes((current) =>
      current.includes(purpose)
        ? current.filter((value) => value !== purpose)
        : [...current, purpose],
    );
  }

  const quickFilters = [
    {
      label: locationPending ? "Đang lấy vị trí..." : "Gần tui",
      active: radiusKm !== null || locationPending,
      onClick: toggleNearby,
    },
    {
      label: "Còn bàn",
      active: availableOnly,
      onClick: () => setAvailableOnly((value) => !value),
    },
    {
      label: "Học tập",
      active: tablePurposes.includes("studying"),
      onClick: () => togglePurpose("studying"),
    },
    {
      label: "Làm việc",
      active: tablePurposes.includes("working"),
      onClick: () => togglePurpose("working"),
    },
    {
      label: "Trò chuyện",
      active: tablePurposes.includes("chatting"),
      onClick: () => togglePurpose("chatting"),
    },
    {
      label: "Ngoài trời",
      active: outdoorOnly,
      onClick: () => setOutdoorOnly((value) => !value),
    },
    {
      label: "Có ổ điện",
      active: tablePowerOnly,
      onClick: () => setTablePowerOnly((value) => !value),
    },
  ];

  async function runAiSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchPending(true);
    setSearchMessage("");
    setSearchResults(null);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) {
        throw new Error(`Chưa thể xác minh phiên đăng nhập: ${sessionError.message}`);
      }
      if (!sessionData.session) {
        setSearchMessage("Đăng nhập để dùng tìm kiếm bằng mô tả.");
        return;
      }

      const response = await fetch("/api/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({
          query: aiQuery,
          ...(isValidCoordinates(coordinates) && {
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
          }),
        }),
      });
      const payload: unknown = await response.json();
      if (!isRecord(payload)) {
        throw new Error("Phản hồi tìm kiếm không đúng định dạng.");
      }
      const result = payload as AiSearchPayload;
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("Phiên đăng nhập hết hạn. Đăng nhập lại để dùng tìm kiếm mô tả.");
        }
        throw new Error(
          `Tìm kiếm chưa thành công (mã ${response.status}). Vui lòng thử lại.`,
        );
      }

      if (result.status === "clarification_required") {
        const clarification = Array.isArray(result.clarification)
          ? result.clarification.filter(
              (item): item is string => typeof item === "string",
            )
          : [];
        setSearchResults([]);
        setSearchMessage(
          clarification.length > 0
            ? clarification.join(" ")
            : "Mình cần thêm thông tin để tìm đúng quán.",
        );
        return;
      }

      const rawCafes = Array.isArray(result.cafes) ? result.cafes : [];
      const parsedCafes = rawCafes.map(toCafeBranch);
      if (parsedCafes.some((cafe) => cafe === null)) {
        throw new Error("Một số kết quả tìm kiếm thiếu thông tin cần thiết.");
      }
      setSearchResults(parsedCafes.filter((cafe): cafe is CafeBranch => cafe !== null));
      setSearchMessage(
        parsedCafes.length === 0
          ? "Không tìm thấy quán phù hợp với mô tả này."
          : `Đã tìm thấy ${parsedCafes.length} chi nhánh phù hợp.`,
      );
    } catch (error) {
      setSearchMessage(
        error instanceof Error
          ? "Không thể kết nối dịch vụ tìm kiếm. Vui lòng thử lại sau."
          : "Đã xảy ra lỗi khi tìm kiếm.",
      );
      setSearchResults(null);
    } finally {
      setSearchPending(false);
    }
  }

  function resetSearch() {
    setSearchResults(null);
    setSearchMessage("");
    setAiQuery("");
  }

  return (
    <section aria-label="Tìm quán cà phê">
      <div className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-4 sm:p-6">
        <div className="grid gap-4">
          <label className="font-body text-sm text-[#542C2D] sm:col-span-2 lg:col-span-3">
            Tìm quán, địa chỉ hoặc khu vực
            <input
              className="editorial-input mt-2 w-full"
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Ví dụ: quán yên tĩnh ở Thảo Điền"
              type="search"
              value={keyword}
            />
          </label>
          <div aria-label="Lọc nhanh" className="flex flex-wrap gap-2">
            {quickFilters.map((filter) => (
              <button
                aria-pressed={filter.active}
                className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${
                  filter.active
                    ? "border-[#542C2D] bg-[#BDF3F4] font-medium text-[#542C2D]"
                    : "border-[#D7D4CE] bg-white text-[#514947] hover:bg-[#BDF3F4]/40"
                }`}
                key={filter.label}
                onClick={filter.onClick}
                type="button"
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        <details className="mt-4 border-t border-[#E8E4DC] pt-3">
          <summary className="min-h-10 cursor-pointer content-center text-sm font-medium text-[#542C2D]">
            Bộ lọc khác
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="font-body text-sm text-[#542C2D]">
              Khu vực
              <select
                className="editorial-input mt-2 w-full"
                onChange={(event) => setArea(event.target.value)}
                value={area}
              >
                <option value="">Tất cả khu vực</option>
                {areas.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="font-body text-sm text-[#542C2D]">
              Khoảng giá
              <select
                className="editorial-input mt-2 w-full"
                onChange={(event) => setPriceRange(event.target.value)}
                value={priceRange}
              >
                <option value="">Mọi mức giá</option>
                {prices.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            {coordinates && (
              <label className="font-body text-sm text-[#542C2D]">
                Bán kính gần tui
                <select
                  className="editorial-input mt-2 w-full"
                  onChange={(event) =>
                    setRadiusKm(event.target.value ? Number(event.target.value) : null)
                  }
                  value={radiusKm ?? ""}
                >
                  <option value="">Không giới hạn</option>
                  {[3, 5, 10, 25].map((distance) => (
                    <option key={distance} value={distance}>{distance} km</option>
                  ))}
                </select>
              </label>
            )}
            <fieldset className="flex flex-wrap gap-x-4 gap-y-1 sm:col-span-2">
              <legend className="sr-only">Tiện ích quán</legend>
              {[
                { key: "wifi", label: "Có Wi-Fi", checked: wifiOnly, setter: setWifiOnly },
                { key: "cafe-power", label: "Quán có ổ cắm", checked: powerOnly, setter: setPowerOnly },
                { key: "laptop", label: "Hợp làm việc", checked: laptopOnly, setter: setLaptopOnly },
              ].map(({ key, label, checked, setter }) => (
                <label
                  className="font-body inline-flex min-h-11 items-center gap-2 text-sm text-[#444]"
                  key={key}
                >
                  <input
                    checked={checked}
                    className="size-4 accent-[#542C2D]"
                    onChange={(event) => setter(event.target.checked)}
                    type="checkbox"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
        </details>
      </div>

      <form
        className="mt-5 grid gap-3 rounded-md border border-[#D7D4CE] bg-[#F2F0EA] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:p-5"
        onSubmit={runAiSearch}
      >
        <label className="font-body text-sm text-[#542C2D]">
          Tìm bằng mô tả
          <input
            className="editorial-input mt-2 w-full"
            maxLength={500}
            onChange={(event) => setAiQuery(event.target.value)}
            placeholder="Mô tả quán hoặc chỗ ngồi bạn đang tìm"
            required
            value={aiQuery}
          />
        </label>
        <button
          className="min-h-12 rounded border border-[#542C2D] px-5 text-sm font-medium text-[#542C2D] hover:bg-[#BDF3F4]/50"
          disabled={searchPending}
          type="submit"
        >
          {searchPending ? "Đang tìm..." : "Tìm theo mô tả"}
        </button>
        <p className="font-body text-xs leading-5 text-[#65625E] sm:col-span-2">
          Tìm kiếm mô tả cần đăng nhập; thông tin bàn trống luôn được kiểm tra từ dữ liệu chi nhánh.
        </p>
      </form>

      {(locationMessage || searchMessage || currentTableMatchError ||
        (shouldCheckTableMatches && tableMatches?.key !== tableMatchKey)) && (
        <div className="mt-4 space-y-2" aria-live="polite">
          {locationMessage && (
            <p className="font-body text-sm text-[#65625E]">{locationMessage}</p>
          )}
          {shouldCheckTableMatches && tableMatches?.key !== tableMatchKey &&
            !tableMatchError && (
              <p className="font-body text-sm text-[#65625E]" role="status">
                Đang kiểm tra bàn theo tiêu chí đã chọn...
              </p>
            )}
          {currentTableMatchError && (
            <p className="font-body text-sm text-red-800" role="alert">
              {currentTableMatchError}
            </p>
          )}
          {searchMessage && (
            <p className="font-body text-sm text-[#542C2D]">
              {searchMessage}
              {searchMessage.includes("Đăng nhập") && (
                <>
                  {" "}
                  <Link
                    className="underline underline-offset-4"
                    href={`/sign-in?role=customer&next=${encodeURIComponent("/")}`}
                  >
                    Đăng nhập
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
      )}

      <div className="mb-5 mt-7 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="font-body text-sm text-[#65625E]">
          {`Tìm thấy ${groups.length} quán`}
          {coordinates && " · Ưu tiên chi nhánh gần nhất"}
        </p>
        {searchResults !== null && (
          <button
            className="min-h-11 rounded px-3 text-sm text-[#542C2D] underline underline-offset-4"
            onClick={resetSearch}
            type="button"
          >
            Xóa kết quả tìm kiếm
          </button>
        )}
      </div>

      {shouldCheckTableMatches && tableMatches?.key !== tableMatchKey &&
      !currentTableMatchError ? (
        <div className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] px-6 py-14 text-center">
          <p className="font-body text-sm text-[#65625E]" role="status">
            Đang tìm chi nhánh có bàn phù hợp...
          </p>
        </div>
      ) : groups.length > 0 ? (
        <div
          className={`cafe-discovery-grid ${
            expandedBranchGroupKey ? "cafe-discovery-grid--expanded" : ""
          }`}
        >
          {groups.map((group) => {
            const chosenId = selectedBranches[group.key];
            const branch =
              group.branches.find(({ id }) => id === chosenId) ??
              group.branches[0];
            const showBranches = expandedBranchGroupKey === group.key;
            return (
              <CafeCard
                branch={branch}
                coordinates={coordinates}
                group={group}
                key={`${group.key}:${branch.id}`}
                onToggleBranches={() =>
                  setExpandedBranchGroupKey((current) =>
                    current === group.key ? null : group.key,
                  )
                }
                onSelect={(branchId) =>
                  {
                    setSelectedBranches((current) => ({
                      ...current,
                      [group.key]: branchId,
                    }));
                    setExpandedBranchGroupKey(null);
                  }
                }
                showBranches={showBranches}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-md border border-[#D7D4CE] bg-[#FFFEFC] px-6 py-14 text-center">
          <h2 className="font-body text-2xl font-medium text-[#542C2D]">
            Chưa tìm thấy quán phù hợp
          </h2>
          <p className="font-body mx-auto mt-2 max-w-md text-sm leading-6 text-[#65625E]">
            Thử thay đổi khu vực, khoảng giá hoặc mô tả để khám phá thêm nhé.
          </p>
          <button
            className="mt-5 min-h-11 rounded border border-[#542C2D] px-4 text-sm text-[#542C2D] hover:bg-[#BDF3F4]/50"
            onClick={() => {
              setKeyword("");
              setArea("");
              setPriceRange("");
              setWifiOnly(false);
              setPowerOnly(false);
              setLaptopOnly(false);
              setTablePowerOnly(false);
              setAvailableOnly(false);
              setOutdoorOnly(false);
              setTablePurposes([]);
              setRadiusKm(null);
              resetSearch();
            }}
            type="button"
          >
            Xóa bộ lọc
          </button>
        </div>
      )}
    </section>
  );
}
