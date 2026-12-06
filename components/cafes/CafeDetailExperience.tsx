"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  findAvailableCafeTables,
  type AvailableCafeTablesResult,
  type AvailableTableRequirements,
} from "@/lib/availability";
import {
  CafeSearchError,
  calculateDistanceKm,
  searchCafes,
  type CafeBranch,
} from "@/lib/cafes";
import {
  CafeImageCarousel,
} from "@/components/cafes/CustomerDiscovery";
import { getCafeImages } from "@/lib/cafe-images";
import {
  TABLE_LOCATION_TYPES,
  TABLE_PURPOSES,
  TABLE_SPECIAL_FEATURES,
  TABLE_TYPES,
  SeatManagementError,
  type TableLocationType,
  type TableShape,
  type TablePurpose,
  type TableSpecialFeature,
  type TableType,
} from "@/lib/seats";
import { requestReservation, ReservationServiceError } from "@/lib/reservations";
import { supabase } from "@/lib/supabase";

type CafeDetails = CafeBranch & {
  phone: string | null;
  website: string | null;
  opening_hours: Record<string, string> | null;
};

const tableTypeLabels: Record<TableType, string> = {
  standard: "Bàn tiêu chuẩn",
  sofa: "Sofa",
  bar: "Bàn bar",
  communal: "Bàn dài",
};

const locationLabels: Record<TableLocationType, string> = {
  indoor: "Trong nhà",
  outdoor: "Ngoài trời",
  semi_outdoor: "Bán ngoài trời",
};

const shapeLabels: Record<TableShape, string> = {
  round: "Tròn",
  square: "Vuông",
  rectangular: "Chữ nhật",
};

const purposeLabels: Record<TablePurpose, string> = {
  studying: "Học bài",
  working: "Làm việc",
  chatting: "Trò chuyện",
  group_meetings: "Họp nhóm",
  relaxing: "Thư giãn",
  dating: "Hẹn hò",
};

const featureLabels: Record<TableSpecialFeature, string> = {
  window_side: "Cạnh cửa sổ",
  quiet_corner: "Góc yên tĩnh",
  privacy: "Riêng tư",
  nice_view: "Có view đẹp",
  natural_light: "Ánh sáng tự nhiên",
  balcony: "Ban công",
  air_conditioning: "Máy lạnh",
  covered_seating: "Có mái che",
};

const dayLabels: Record<string, string> = {
  monday: "Thứ Hai",
  tuesday: "Thứ Ba",
  wednesday: "Thứ Tư",
  thursday: "Thứ Năm",
  friday: "Thứ Sáu",
  saturday: "Thứ Bảy",
  sunday: "Chủ Nhật",
};

function isTableShape(value: string | null): value is TableShape {
  return value === "round" || value === "square" || value === "rectangular";
}

function isTableType(value: string | null): value is TableType {
  return value !== null && TABLE_TYPES.includes(value as TableType);
}

function isLocationType(value: string | null): value is TableLocationType {
  return value !== null && TABLE_LOCATION_TYPES.includes(value as TableLocationType);
}

function isTablePurpose(value: string): value is TablePurpose {
  return TABLE_PURPOSES.includes(value as TablePurpose);
}

function isTableSpecialFeature(value: string): value is TableSpecialFeature {
  return TABLE_SPECIAL_FEATURES.includes(value as TableSpecialFeature);
}

function getReservationErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.toLocaleLowerCase("en") : "";
  if (message.includes("display name")) {
    return "Hãy cập nhật tên hiển thị trong tài khoản trước khi đặt bàn.";
  }
  if (message.includes("active reservation hold")) {
    return "Bàn vừa được người khác giữ. Vui lòng tải lại tình trạng bàn.";
  }
  if (message.includes("not physically available")) {
    return "Bàn này vừa được cập nhật trạng thái. Vui lòng chọn bàn khác.";
  }
  if (message.includes("exceeds table capacity")) {
    return "Số khách vượt quá sức chứa của bàn đã chọn.";
  }
  if (error instanceof ReservationServiceError) {
    return `Chưa thể gửi yêu cầu đặt bàn (mã lỗi ${error.code}).`;
  }
  return "Chưa thể gửi yêu cầu đặt bàn. Vui lòng tải lại tình trạng bàn và thử lại.";
}

function estimatedArrivalAt(): string {
  return new Date(Date.now() + 5 * 60_000).toISOString();
}

function getAlternativeErrorMessage(error: unknown): string {
  if (
    error instanceof SeatManagementError ||
    error instanceof CafeSearchError
  ) {
    return `Chưa thể kiểm tra bàn ở các chi nhánh khác (mã lỗi ${error.code}).`;
  }
  return "Chưa thể kiểm tra bàn ở các chi nhánh khác. Vui lòng thử lại.";
}

export function CafeDetailExperience({ cafe }: { cafe: CafeDetails }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryPartySize = Number(searchParams.get("partySize"));
  const [partySize, setPartySize] = useState(
    Number.isInteger(queryPartySize) && queryPartySize > 0 ? queryPartySize : 2,
  );
  const [laptopFriendly, setLaptopFriendly] = useState(searchParams.get("laptop") === "true");
  const [powerOutlet, setPowerOutlet] = useState(searchParams.get("power") === "true");
  const [tableShape, setTableShape] = useState<TableShape | "">(
    isTableShape(searchParams.get("shape")) ? searchParams.get("shape") as TableShape : "",
  );
  const [tableType, setTableType] = useState<TableType | "">(
    isTableType(searchParams.get("type")) ? searchParams.get("type") as TableType : "",
  );
  const [locationType, setLocationType] = useState<TableLocationType | "">(
    isLocationType(searchParams.get("location")) ? searchParams.get("location") as TableLocationType : "",
  );
  const [purposes, setPurposes] = useState<TablePurpose[]>(
    searchParams.get("purposes")?.split(",").filter(isTablePurpose) ?? [],
  );
  const [specialFeatures, setSpecialFeatures] = useState<TableSpecialFeature[]>(
    searchParams.get("features")?.split(",").filter(isTableSpecialFeature) ?? [],
  );
  const [tableResultState, setTableResultState] = useState<{
    key: string;
    result: AvailableCafeTablesResult;
  } | null>(null);
  const [tableErrorState, setTableErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [reservationError, setReservationError] = useState("");
  const [reservingTableId, setReservingTableId] = useState<string | null>(null);
  const [reservationNotice, setReservationNotice] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [alternativeState, setAlternativeState] = useState<{
    key: string;
    status: "ready" | "partial_error" | "error";
    items: { branch: CafeBranch; matchingTableCount: number; distanceKm: number | null }[];
    errorMessage: string | null;
  } | null>(null);
  const images = getCafeImages(cafe);

  const requirements = useMemo<AvailableTableRequirements>(
    () => ({
      minimumCapacity: partySize,
      ...(laptopFriendly && { laptopFriendly: true }),
      ...(powerOutlet && { powerOutlet: true }),
      ...(tableShape && { tableShape }),
      ...(tableType && { tableType }),
      ...(locationType && { locationType }),
      ...(purposes.length > 0 && { purposes }),
      ...(specialFeatures.length > 0 && { specialFeatures }),
    }),
    [
      laptopFriendly,
      locationType,
      partySize,
      powerOutlet,
      purposes,
      specialFeatures,
      tableShape,
      tableType,
    ],
  );
  const requestKey = JSON.stringify([cafe.id, requirements, refreshVersion]);
  const tableResult =
    tableResultState?.key === requestKey ? tableResultState.result : null;
  const tableError =
    tableErrorState?.key === requestKey ? tableErrorState.message : "";
  const loadingTables = !tableResult && !tableError;
  const alternativeKey = `${requestKey}:${tableResult?.hasTableData ?? "loading"}:${tableResult?.tables.length ?? "loading"}`;
  const userCoordinates = useMemo(() => {
    const latitudeValue = searchParams.get("lat");
    const longitudeValue = searchParams.get("lon");
    if (!latitudeValue || !longitudeValue) return null;
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
      ? { latitude, longitude }
      : null;
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    void findAvailableCafeTables(cafe.id, requirements)
      .then((result) => {
        if (active) setTableResultState({ key: requestKey, result });
      })
      .catch((error: unknown) => {
        if (active) {
          setTableErrorState({
            key: requestKey,
            message:
              error instanceof SeatManagementError
                ? `Chưa thể tải tình trạng bàn (mã lỗi ${error.code}).`
                : "Chưa thể tải tình trạng bàn. Vui lòng thử lại.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [cafe.id, refreshVersion, requestKey, requirements]);

  useEffect(() => {
    if (!tableResult || tableResult.tables.length > 0 || !cafe.brand_slug) {
      return;
    }

    let active = true;
    void searchCafes()
      .then(async (branches) => {
        const sameBrandBranches = branches.filter(
          (branch) =>
            branch.brand_slug === cafe.brand_slug && branch.id !== cafe.id,
        );
        const results = await Promise.allSettled(
          sameBrandBranches.map(async (branch) => {
            const result = await findAvailableCafeTables(branch.id, requirements);
            if (result.tables.length === 0) return null;

            const branchCoordinates =
              branch.latitude !== null &&
              branch.latitude >= -90 &&
              branch.latitude <= 90 &&
              branch.longitude !== null &&
              branch.longitude >= -180 &&
              branch.longitude <= 180
                ? {
                    latitude: branch.latitude,
                    longitude: branch.longitude,
                  }
                : null;
            return {
              branch,
              matchingTableCount: result.tables.length,
              distanceKm:
                userCoordinates && branchCoordinates
                  ? calculateDistanceKm(
                      userCoordinates.latitude,
                      userCoordinates.longitude,
                      branchCoordinates.latitude,
                      branchCoordinates.longitude,
                    )
                  : null,
            };
          }),
        );
        const alternatives = results.flatMap((result) =>
          result.status === "fulfilled" && result.value ? [result.value] : [],
        );
        const failedResult = results.find(
          (result) => result.status === "rejected",
        );
        const errorMessage =
          failedResult?.status === "rejected"
            ? getAlternativeErrorMessage(failedResult.reason)
            : null;
        if (active) {
          setAlternativeState({
            key: alternativeKey,
            status:
              errorMessage === null
                ? "ready"
                : alternatives.length > 0
                  ? "partial_error"
                  : "error",
            items: alternatives
              .sort(
                (a, b) =>
                  (a.distanceKm ?? Number.POSITIVE_INFINITY) -
                    (b.distanceKm ?? Number.POSITIVE_INFINITY) ||
                  a.branch.name.localeCompare(b.branch.name, "vi"),
              ),
            errorMessage,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setAlternativeState({
            key: alternativeKey,
            status: "error",
            items: [],
            errorMessage: getAlternativeErrorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    alternativeKey,
    cafe.brand_slug,
    cafe.id,
    requirements,
    tableResult,
    userCoordinates,
  ]);

  function getAlternativeHref(branchId: string): string {
    const params = new URLSearchParams({ partySize: String(partySize) });
    if (laptopFriendly) params.set("laptop", "true");
    if (powerOutlet) params.set("power", "true");
    if (tableShape) params.set("shape", tableShape);
    if (tableType) params.set("type", tableType);
    if (locationType) params.set("location", locationType);
    if (purposes.length) params.set("purposes", purposes.join(","));
    if (specialFeatures.length) params.set("features", specialFeatures.join(","));
    if (userCoordinates) {
      params.set("lat", String(userCoordinates.latitude));
      params.set("lon", String(userCoordinates.longitude));
    }
    return `/cafes/${encodeURIComponent(branchId)}?${params.toString()}`;
  }

  function clearReservationNotice() {
    setReservationNotice(null);
  }

  async function reserveTable(seatId: string) {
    setReservationError("");
    setReservationNotice(null);
    setReservingTableId(seatId);
    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) {
        throw new Error(`Chưa thể xác minh phiên đăng nhập: ${sessionError.message}`);
      }
      if (!sessionData.session) {
        router.push(
          `/sign-in?role=customer&next=${encodeURIComponent(`/cafes/${cafe.id}`)}`,
        );
        return;
      }

      const reservation = await requestReservation(
        seatId,
        partySize,
        estimatedArrivalAt(),
      );
      setReservationNotice({
        key: requestKey,
        message: `Yêu cầu đặt bàn đã được gửi. Mã lượt đặt: ${reservation.id.slice(0, 8)}. Quán sẽ xác nhận trong thời gian giữ bàn.`,
      });
      router.refresh();
    } catch (error) {
      setReservationError(getReservationErrorMessage(error));
    } finally {
      setReservingTableId(null);
    }
  }

  const openingHours = Object.entries(cafe.opening_hours ?? {}).filter(
    ([day, hours]) => dayLabels[day] && typeof hours === "string",
  ).sort(
    ([firstDay], [secondDay]) =>
      Object.keys(dayLabels).indexOf(firstDay) -
      Object.keys(dayLabels).indexOf(secondDay),
  );

  return (
    <div>
      <Link
        className="font-body inline-flex min-h-11 items-center gap-2 text-sm text-[#542C2D] underline underline-offset-4"
        href="/"
      >
        <span aria-hidden="true">←</span> Về trang khám phá
      </Link>

      <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
        <section className="min-w-0">
          <div className="overflow-hidden rounded-md border border-[#D7D4CE]">
            <CafeImageCarousel branch={cafe} images={images} />
          </div>
          <div className="mt-5">
            {cafe.brand_slug && (
              <p className="font-body text-xs uppercase tracking-[0.12em] text-[#65625E]">
                {cafe.name.split(" – ")[0]}
              </p>
            )}
            <h1 className="font-body mt-1 text-3xl font-medium leading-tight text-[#542C2D] sm:text-4xl">
              {cafe.name}
            </h1>
            <p className="font-body mt-3 text-sm leading-6 text-[#65625E]">
              {cafe.area && <span className="font-medium text-[#333]">{cafe.area} · </span>}
              {cafe.address}
            </p>
            <div className="font-body mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[#65625E]">
              {cafe.rating !== null ? (
                <span className="text-[#542C2D]">★ {cafe.rating.toFixed(1)}</span>
              ) : (
                <span>Chưa có đánh giá</span>
              )}
              {cafe.review_count !== null && (
                <span>{cafe.review_count} lượt đánh giá</span>
              )}
              {cafe.price_range && <span>{cafe.price_range}</span>}
            </div>
            {cafe.description && (
              <p className="font-body mt-5 text-base leading-7 text-[#444]">
                {cafe.description}
              </p>
            )}

            <dl className="mt-6 grid gap-3 border-t border-[#D7D4CE] pt-5 sm:grid-cols-2">
              {cafe.has_wifi !== null && (
                <div>
                  <dt className="text-xs text-[#65625E]">Wi-Fi</dt>
                  <dd className="mt-1 text-sm">{cafe.has_wifi ? "Có" : "Không"}</dd>
                </div>
              )}
              {cafe.has_power_outlets !== null && (
                <div>
                  <dt className="text-xs text-[#65625E]">Ổ cắm điện</dt>
                  <dd className="mt-1 text-sm">{cafe.has_power_outlets ? "Có" : "Không"}</dd>
                </div>
              )}
              {cafe.is_laptop_friendly !== null && (
                <div>
                  <dt className="text-xs text-[#65625E]">Phù hợp làm việc</dt>
                  <dd className="mt-1 text-sm">{cafe.is_laptop_friendly ? "Có" : "Không"}</dd>
                </div>
              )}
              {cafe.phone && (
                <div>
                  <dt className="text-xs text-[#65625E]">Điện thoại</dt>
                  <dd className="mt-1 text-sm">{cafe.phone}</dd>
                </div>
              )}
              {cafe.website && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#65625E]">Trang web</dt>
                  <dd className="mt-1 break-all text-sm">
                    <a
                      className="text-[#542C2D] underline underline-offset-4"
                      href={cafe.website}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {cafe.website}
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {openingHours.length > 0 && (
              <section className="mt-6 border-t border-[#D7D4CE] pt-5">
                <h2 className="font-body text-lg font-medium text-[#542C2D]">
                  Giờ mở cửa
                </h2>
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {openingHours.map(([day, hours]) => (
                    <div className="flex justify-between gap-3 text-sm" key={day}>
                      <dt className="text-[#65625E]">{dayLabels[day]}</dt>
                      <dd>{hours.replace("-", " – ")}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </div>
        </section>

        <section
          aria-labelledby="available-tables-heading"
          className="h-fit min-w-0 rounded-md border border-[#D7D4CE] bg-[#FFFEFC] p-5 sm:p-6"
        >
          <p className="font-body text-sm text-[#542C2D]">đặt chỗ ngay</p>
          <h2
            className="font-body mt-1 text-2xl font-medium text-[#542C2D]"
            id="available-tables-heading"
          >
            Chọn bàn phù hợp
          </h2>
          <p className="font-body mt-2 text-sm leading-6 text-[#65625E]">
            Chỉ hiển thị bàn đang được quán xác nhận là có thể đặt. Yêu cầu mới sẽ chờ quán xác nhận.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <span className="font-body mb-2 block text-sm text-[#542C2D]">
                Số khách
              </span>
              <div className="flex min-h-12 items-center justify-between rounded border border-[#D7D4CE] bg-white">
                <button
                  aria-label="Giảm số khách"
                  className="size-12 text-xl text-[#542C2D] disabled:text-[#AAA]"
                  disabled={partySize <= 1}
                  onClick={() => {
                    clearReservationNotice();
                    setPartySize((size) => Math.max(1, size - 1));
                  }}
                  type="button"
                >
                  −
                </button>
                <span aria-live="polite" className="font-medium">
                  {partySize}
                </span>
                <button
                  aria-label="Tăng số khách"
                  className="size-12 text-xl text-[#542C2D]"
                  onClick={() => {
                    clearReservationNotice();
                    setPartySize((size) =>
                      size < Number.MAX_SAFE_INTEGER ? size + 1 : size,
                    );
                  }}
                  type="button"
                >
                  +
                </button>
              </div>
            </div>
            <label className="font-body text-sm text-[#542C2D]">
              Kiểu bàn
              <select
                className="editorial-input mt-2 w-full"
                onChange={(event) =>
                  {
                    clearReservationNotice();
                    setTableType((event.target.value || "") as TableType | "");
                  }
                }
                value={tableType}
              >
                <option value="">Mọi kiểu bàn</option>
                {TABLE_TYPES.map((type) => (
                  <option key={type} value={type}>{tableTypeLabels[type]}</option>
                ))}
              </select>
            </label>
            <label className="font-body text-sm text-[#542C2D]">
              Hình dáng
              <select
                className="editorial-input mt-2 w-full"
                onChange={(event) =>
                  {
                    clearReservationNotice();
                    setTableShape((event.target.value || "") as TableShape | "");
                  }
                }
                value={tableShape}
              >
                <option value="">Mọi hình dáng</option>
                {Object.entries(shapeLabels).map(([shape, label]) => (
                  <option key={shape} value={shape}>{label}</option>
                ))}
              </select>
            </label>
            <label className="font-body text-sm text-[#542C2D]">
              Khu vực bàn
              <select
                className="editorial-input mt-2 w-full"
                onChange={(event) =>
                  {
                    clearReservationNotice();
                    setLocationType(
                      (event.target.value || "") as TableLocationType | "",
                    );
                  }
                }
                value={locationType}
              >
                <option value="">Trong hoặc ngoài trời</option>
                {TABLE_LOCATION_TYPES.map((type) => (
                  <option key={type} value={type}>{locationLabels[type]}</option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
            <legend className="sr-only">Tiện ích bàn</legend>
            {[
              {
                key: "laptop",
                label: "Phù hợp học/làm việc",
                checked: laptopFriendly,
                setter: setLaptopFriendly,
              },
              {
                key: "power",
                label: "Có ổ cắm điện",
                checked: powerOutlet,
                setter: setPowerOutlet,
              },
            ].map(({ key, label, checked, setter }) => (
              <label className="font-body inline-flex min-h-11 items-center gap-2 text-sm" key={key}>
                <input
                  checked={checked}
                  className="size-4 accent-[#542C2D]"
                  onChange={(event) => {
                    clearReservationNotice();
                    setter(event.target.checked);
                  }}
                  type="checkbox"
                />
                {label}
              </label>
            ))}
          </fieldset>

          <details className="mt-3 border-t border-[#E8E4DC] pt-3">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-[#542C2D]">
              Mục đích và tiện ích bàn
            </summary>
            <fieldset className="mt-3">
              <legend className="mb-2 text-xs text-[#65625E]">Phù hợp với</legend>
              <div className="flex flex-wrap gap-2">
                {TABLE_PURPOSES.map((purpose) => (
                  <button
                    aria-pressed={purposes.includes(purpose)}
                    className={`min-h-10 rounded-full border px-3 text-xs ${
                      purposes.includes(purpose)
                        ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]"
                        : "border-[#D7D4CE] bg-white text-[#444]"
                    }`}
                    key={purpose}
                    onClick={() => {
                      clearReservationNotice();
                      setPurposes((current) =>
                        current.includes(purpose)
                          ? current.filter((value) => value !== purpose)
                          : [...current, purpose],
                      );
                    }}
                    type="button"
                  >
                    {purposeLabels[purpose]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-4">
              <legend className="mb-2 text-xs text-[#65625E]">
                Tiện ích đặc biệt
              </legend>
              <div className="flex flex-wrap gap-2">
                {TABLE_SPECIAL_FEATURES.map((feature) => (
                  <button
                    aria-pressed={specialFeatures.includes(feature)}
                    className={`min-h-10 rounded-full border px-3 text-xs ${
                      specialFeatures.includes(feature)
                        ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]"
                        : "border-[#D7D4CE] bg-white text-[#444]"
                    }`}
                    key={feature}
                    onClick={() => {
                      clearReservationNotice();
                      setSpecialFeatures((current) =>
                        current.includes(feature)
                          ? current.filter((value) => value !== feature)
                          : [...current, feature],
                      );
                    }}
                    type="button"
                  >
                    {featureLabels[feature]}
                  </button>
                ))}
              </div>
            </fieldset>
          </details>

          <div className="mt-5 border-t border-[#E8E4DC] pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-body text-base font-medium text-[#542C2D]">
                Bàn có thể đặt
              </h3>
              <button
                className="min-h-10 text-sm text-[#542C2D] underline underline-offset-4"
                onClick={() => {
                  clearReservationNotice();
                  setRefreshVersion((version) => version + 1);
                }}
                type="button"
              >
                Làm mới tiêu chí
              </button>
            </div>

            {loadingTables ? (
              <p className="mt-4 text-sm text-[#65625E]" role="status">
                Đang kiểm tra tình trạng bàn...
              </p>
            ) : tableError ? (
              <div className="mt-4 rounded border border-red-300 bg-white p-3 text-sm text-red-800" role="alert">
                {tableError}
                <button
                  className="ml-2 underline"
                  onClick={() => setRefreshVersion((version) => version + 1)}
                  type="button"
                >
                  Thử lại
                </button>
              </div>
            ) : tableResult?.tables.length === 0 ? (
              <div className="mt-4 space-y-4">
                <p className="rounded bg-[#F2F0EA] p-3 text-sm leading-6 text-[#65625E]">
                  {!tableResult.hasTableData
                    ? "Quán chưa cập nhật tình trạng bàn; chưa thể xác nhận bàn có thể đặt."
                    : tableResult.availableTableCount === 0
                      ? "Hiện quán chưa có bàn có thể đặt."
                      : "Hiện không có bàn trống phù hợp với các tiêu chí đã chọn."}
                </p>
                {cafe.brand_slug && (
                  <section aria-label="Chi nhánh cùng thương hiệu có bàn phù hợp">
                    <h3 className="font-medium text-[#542C2D]">
                      {tableResult.availableTableCount === 0
                        ? "Thử một chi nhánh khác"
                        : "Chi nhánh khác có bàn phù hợp"}
                    </h3>
                    {alternativeState?.key !== alternativeKey ? (
                      <p className="mt-2 text-sm text-[#65625E]" role="status">
                        Đang kiểm tra các chi nhánh cùng thương hiệu...
                      </p>
                    ) : (
                      <>
                        {(alternativeState.status === "error" ||
                          alternativeState.status === "partial_error") && (
                          <div
                            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-red-300 bg-white p-3 text-sm text-red-800"
                            role="alert"
                          >
                            <span>{alternativeState.errorMessage}</span>
                            <button
                              className="min-h-10 shrink-0 underline underline-offset-4"
                              onClick={() =>
                                setRefreshVersion((version) => version + 1)
                              }
                              type="button"
                            >
                              Thử lại
                            </button>
                          </div>
                        )}
                        {alternativeState.status !== "error" &&
                        alternativeState.items.length > 0 ? (
                      <ul className="mt-3 space-y-3">
                        {alternativeState.items.map((item) => {
                          const branchImages = getCafeImages(item.branch);
                          const href = getAlternativeHref(item.branch.id);
                          return (
                            <li
                              className="overflow-hidden rounded border border-[#D7D4CE] bg-white"
                              key={item.branch.id}
                            >
                              <div className="grid sm:grid-cols-[8rem_minmax(0,1fr)]">
                                <div className="overflow-hidden">
                                  <CafeImageCarousel
                                    branch={item.branch}
                                    images={branchImages}
                                  />
                                </div>
                                <div className="min-w-0 p-3">
                                  <h4 className="font-medium text-[#542C2D]">
                                    {item.branch.name}
                                  </h4>
                                  <p className="mt-1 text-sm leading-5 text-[#65625E]">
                                    {item.branch.address}
                                  </p>
                                  <p className="mt-2 text-xs text-[#65625E]">
                                    {item.matchingTableCount} bàn phù hợp
                                    {item.distanceKm !== null &&
                                      ` · ${item.distanceKm < 1
                                        ? `${Math.round(item.distanceKm * 1000)} m`
                                        : `${item.distanceKm.toFixed(1)} km`}`}
                                  </p>
                                  <Link
                                    className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-[#542C2D] underline underline-offset-4"
                                    href={href}
                                  >
                                    Xem bàn phù hợp →
                                  </Link>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                        ) : alternativeState.status === "ready" ? (
                      <div className="mt-2 rounded border border-[#E8E4DC] p-3">
                        <p className="text-sm leading-6 text-[#65625E]">
                          Chưa có chi nhánh cùng thương hiệu nào xác nhận bàn phù hợp.
                          Bạn có thể quay lại khám phá hoặc điều chỉnh tiêu chí.
                        </p>
                        <Link
                          className="mt-2 inline-flex min-h-10 items-center text-sm text-[#542C2D] underline underline-offset-4"
                          href="/"
                        >
                          Quay lại khám phá
                        </Link>
                      </div>
                        ) : null}
                      </>
                    )}
                  </section>
                )}
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {tableResult?.tables.map((table) => (
                  <li
                    className="rounded border border-[#D7D4CE] bg-white p-4"
                    key={table.id}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#542C2D]">
                          Bàn {table.seat_number}
                        </p>
                        <p className="mt-1 text-sm text-[#65625E]">
                          {table.capacity} chỗ
                          {table.table_type && ` · ${tableTypeLabels[table.table_type] ?? "Bàn"}`}
                          {table.table_shape && ` · ${shapeLabels[table.table_shape]}`}
                          {table.location_type && ` · ${locationLabels[table.location_type]}`}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                          {table.laptop_friendly === true && (
                            <span className="rounded-full bg-[#BDF3F4]/60 px-2 py-1 text-[#542C2D]">
                              Hợp làm việc
                            </span>
                          )}
                          {table.has_power_outlet === true && (
                            <span className="rounded-full bg-[#BDF3F4]/60 px-2 py-1 text-[#542C2D]">
                              Có ổ cắm
                            </span>
                          )}
                          {table.purposes?.map((purpose) => (
                            <span
                              className="rounded-full border border-[#D7D4CE] px-2 py-1 text-[#542C2D]"
                              key={purpose}
                            >
                              {purposeLabels[purpose]}
                            </span>
                          ))}
                          {table.special_features?.map((feature) => (
                            <span
                              className="rounded-full border border-[#D7D4CE] px-2 py-1 text-[#542C2D]"
                              key={feature}
                            >
                              {featureLabels[feature]}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        className="button-primary min-h-11 px-4"
                        disabled={reservingTableId !== null}
                        onClick={() => void reserveTable(table.id)}
                        type="button"
                      >
                        {reservingTableId === table.id
                          ? "Đang gửi..."
                          : "Đặt bàn ngay"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {reservationError && (
            <p className="mt-4 text-sm text-red-800" role="alert">
              {reservationError}
            </p>
          )}
          {reservationNotice?.key === requestKey && (
            <div className="mt-4 rounded border border-[#A9D8D5] bg-[#BDF3F4]/35 p-3 text-sm leading-6 text-[#542C2D]" role="status">
              <p>{reservationNotice.message}</p>
              <Link
                className="mt-2 inline-flex min-h-10 items-center font-medium underline underline-offset-4"
                href="/reservations"
              >
                Xem lượt đặt của tui →
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
