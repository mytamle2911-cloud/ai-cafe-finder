"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApprovedCafeBranch,
  CafeTable,
  CreateCafeTableInput,
  EditCafeTableInput,
  OccupancyStatus,
  SeatManagementError,
  TableLocationType,
  TablePurpose,
  TableShape,
  TableSize,
  TableSpecialFeature,
  TableType,
  createCafeTables,
  deleteCafeTable,
  editCafeTable,
  listApprovedCafeBranches,
  listApprovedCafeTables,
  updateCafeTableAvailability,
  updateCafeTablesAvailability,
} from "@/lib/seats";
import {
  CafeReservation,
  checkInReservation,
  completeReservation,
  confirmReservation,
  listCafeReservations,
  rejectReservation,
} from "@/lib/reservations";
import { supabase } from "@/lib/supabase";

type PartnerApplication = {
  id: string;
  cafe_id: string | null;
  cafe_name: string;
  cafe_address: string;
  position: string;
  status: string;
  rejection_reason: string | null;
  created_at: string;
};

type DashboardSection = "overview" | "tables" | "reservations" | "profile";

type PartnerWorkspaceProps = {
  applications: PartnerApplication[];
  logoutPending: boolean;
  logoutError: string;
  onSignOut: () => void;
};

const tableTypeOptions: { value: TableType; label: string }[] = [
  { value: "standard", label: "Bàn tiêu chuẩn" },
  { value: "sofa", label: "Sofa" },
  { value: "bar", label: "Bàn bar" },
  { value: "communal", label: "Bàn dài" },
];

const purposeOptions: { value: TablePurpose; label: string }[] = [
  { value: "studying", label: "Học tập" },
  { value: "working", label: "Làm việc" },
  { value: "chatting", label: "Trò chuyện" },
  { value: "group_meetings", label: "Họp nhóm" },
  { value: "relaxing", label: "Thư giãn" },
  { value: "dating", label: "Hẹn hò" },
];

const featureOptions: { value: TableSpecialFeature; label: string }[] = [
  { value: "window_side", label: "Cạnh cửa sổ" },
  { value: "quiet_corner", label: "Góc yên tĩnh" },
  { value: "privacy", label: "Riêng tư" },
  { value: "nice_view", label: "View đẹp" },
  { value: "natural_light", label: "Ánh sáng tự nhiên" },
  { value: "balcony", label: "Ban công" },
  { value: "air_conditioning", label: "Có máy lạnh" },
  { value: "covered_seating", label: "Có mái che" },
];

const locationOptions: { value: TableLocationType; label: string }[] = [
  { value: "indoor", label: "Trong nhà" },
  { value: "outdoor", label: "Ngoài trời" },
  { value: "semi_outdoor", label: "Bán ngoài trời" },
];

type DisplayTableStatus = OccupancyStatus | "reserved";

const statusOptions: { value: DisplayTableStatus; label: string }[] = [
  { value: "available", label: "Còn bàn" },
  { value: "occupied", label: "Đang có khách" },
  { value: "reserved", label: "Đang giữ bàn" },
  { value: "unavailable", label: "Tạm ngưng" },
  { value: "unknown", label: "Chưa cập nhật" },
];
const editableStatusOptions = statusOptions.filter(
  (option): option is { value: OccupancyStatus; label: string } =>
    option.value !== "reserved",
);
const locationSections = [
  ...locationOptions,
  { value: "unknown", label: "Chưa ghi khu vực" },
] as const;

const statusStyles: Record<DisplayTableStatus, string> = {
  available: "border-[#81B7A2] bg-[#EDF5EF] text-[#315E4A]",
  occupied: "border-[#C98776] bg-[#FAEEEA] text-[#804739]",
  reserved: "border-[#D6B86C] bg-[#FAF5E7] text-[#765D20]",
  unavailable: "border-[#B8B4AF] bg-[#EEECE8] text-[#625E59]",
  unknown: "border-[#C9C4BB] bg-[#F0EFEC] text-[#625E59]",
};

function getTableStatus(
  table: CafeTable,
  reservations: CafeReservation[],
): DisplayTableStatus {
  if (!table.is_active) return "unavailable";
  const tableReservations = reservations.filter(
    (reservation) => reservation.seat_id === table.id,
  );
  if (tableReservations.some((reservation) => reservation.status === "checked_in")) {
    return "occupied";
  }
  if (
    tableReservations.some((reservation) =>
      ["pending", "confirmed"].includes(reservation.status),
    )
  ) {
    return "reserved";
  }
  return table.occupancy_status;
}

function statusLabel(status: DisplayTableStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status;
}

function formatDeadline(value: string | null): string {
  if (!value) return "Không có thời hạn";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function TableIllustration({
  shape,
  status,
  capacity,
  type,
}: {
  shape: TableShape | null;
  status: DisplayTableStatus;
  capacity: number;
  type: TableType | null;
}) {
  const fill =
    status === "available"
      ? "#BDF3F4"
      : status === "reserved"
        ? "#E9D794"
        : status === "occupied"
          ? "#D5A193"
          : "#D7D3CC";

  const seats = Math.max(1, Math.min(capacity, 8));
  const chairs = Array.from({ length: seats }, (_, index) => {
    const angle = (Math.PI * 2 * index) / seats - Math.PI / 2;
    return {
      x: 42 + Math.cos(angle) * 29,
      y: 25 + Math.sin(angle) * 18,
    };
  });
  const tableShape = shape ?? (type === "sofa" ? "rectangular" : "square");

  return (
    <svg aria-hidden="true" viewBox="0 0 84 54" className="h-14 w-[84px]">
      {chairs.map((chair, index) => (
        <ellipse
          key={index}
          cx={chair.x}
          cy={chair.y}
          rx="4.5"
          ry="3.5"
          fill="#F7F6F2"
          stroke="#817873"
          strokeWidth="1.5"
        />
      ))}
      {tableShape === "round" ? (
        <ellipse cx="42" cy="25" rx="19" ry="13" fill={fill} stroke="#542C2D" strokeWidth="2" />
      ) : (
        <path
          d={tableShape === "square" ? "m25 14 34 4v19l-34-4V14Z" : "m18 17 48-5v24l-48 5V17Z"}
          fill={fill}
          stroke="#542C2D"
          strokeWidth="2"
        />
      )}
      {type === "sofa" && (
        <path d="M24 13v-4h36v5" fill="none" stroke="#542C2D" strokeWidth="2" />
      )}
      <path d="M28 20h28" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
    </svg>
  );
}

function ToggleChip({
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
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-lg border px-3 py-2 text-sm transition ${
        selected
          ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]"
          : "border-[#D7D2C9] bg-[#F7F6F2] text-[#514947] hover:border-[#542C2D]"
      }`}
    >
      {label}
    </button>
  );
}

function suggestedCode(index: number, tables: CafeTable[]): string {
  const maxNumber = tables.reduce((max, table) => {
    const match = table.seat_number.match(/^T-(\d+)$/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `T-${String(maxNumber + index + 1).padStart(3, "0")}`;
}

export default function PartnerWorkspace({
  applications,
  logoutPending,
  logoutError,
  onSignOut,
}: PartnerWorkspaceProps) {
  const [authenticatedUserId, setAuthenticatedUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [branches, setBranches] = useState<ApprovedCafeBranch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [branchSearch, setBranchSearch] = useState("");
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [reservations, setReservations] = useState<CafeReservation[]>([]);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [section, setSection] = useState<DashboardSection>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [branchSwitcherOpen, setBranchSwitcherOpen] = useState(false);
  const [bulkSelectionMode, setBulkSelectionMode] = useState(false);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [customCodes, setCustomCodes] = useState<string[]>([]);
  const [createType, setCreateType] = useState<TableType>("standard");
  const [createLocation, setCreateLocation] = useState<TableLocationType>("indoor");
  const [createCapacity, setCreateCapacity] = useState(2);
  const [createShape, setCreateShape] = useState<TableShape | null>(null);
  const [createSize, setCreateSize] = useState<TableSize | null>(null);
  const [createPurposes, setCreatePurposes] = useState<TablePurpose[]>([]);
  const [createFeatures, setCreateFeatures] = useState<TableSpecialFeature[]>([]);
  const [createLaptopFriendly, setCreateLaptopFriendly] = useState<boolean | null>(null);
  const [createPowerOutlet, setCreatePowerOutlet] = useState<boolean | null>(null);
  const [editForm, setEditForm] = useState<{
    table_type: TableType | "";
    location_type: TableLocationType | "";
    capacity: number;
    table_shape: TableShape | null;
    table_size: TableSize | null;
    purposes: TablePurpose[];
    special_features: TableSpecialFeature[];
    laptop_friendly: boolean | null;
    has_power_outlet: boolean | null;
  } | null>(null);
  const [reservationAction, setReservationAction] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const workspaceVersion = useRef(0);
  const authenticatedUserIdRef = useRef<string | null>(null);
  const manualBranchSelection = useRef(false);

  const activeBranch =
    branches.find((branch) => branch.cafe_id === activeBranchId) ?? null;
  const visibleBranches = useMemo(() => {
    const search = branchSearch.trim().toLocaleLowerCase("vi");
    if (!search) return branches;
    return branches.filter((branch) =>
      `${branch.cafe_name} ${branch.cafe_address ?? ""}`
        .toLocaleLowerCase("vi")
        .includes(search),
    );
  }, [branchSearch, branches]);

  const canAccessBranch = useCallback(
    (branchId: string, userId = authenticatedUserIdRef.current) =>
      authReady &&
      !!userId &&
      userId === authenticatedUserIdRef.current &&
      branches.some((branch) => branch.cafe_id === branchId),
    [authReady, branches],
  );

  const refreshWorkspace = useCallback(async (branchId: string) => {
    const userId = authenticatedUserIdRef.current;
    if (!userId || !canAccessBranch(branchId, userId)) return;
    const version = workspaceVersion.current;
    const sequence = ++requestSequence.current;
    setLoadingWorkspace(true);
    setError("");
    try {
      const [nextTables, nextReservations] = await Promise.all([
        listApprovedCafeTables(branchId),
        listCafeReservations(branchId),
      ]);
      if (
        sequence !== requestSequence.current ||
        version !== workspaceVersion.current ||
        authenticatedUserIdRef.current !== userId ||
        branchId !== activeBranchId ||
        !canAccessBranch(branchId, userId)
      ) return;
      setTables(nextTables);
      setReservations(nextReservations);
    } catch (loadError) {
      if (
        sequence !== requestSequence.current ||
        version !== workspaceVersion.current ||
        authenticatedUserIdRef.current !== userId ||
        branchId !== activeBranchId
      ) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải dữ liệu chi nhánh.",
      );
    } finally {
      if (
        sequence === requestSequence.current &&
        version === workspaceVersion.current &&
        authenticatedUserIdRef.current === userId
      ) setLoadingWorkspace(false);
    }
  }, [activeBranchId, canAccessBranch]);

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (authenticatedUserIdRef.current === nextUserId) {
        setAuthReady(true);
        return;
      }

      authenticatedUserIdRef.current = nextUserId;
      workspaceVersion.current += 1;
      requestSequence.current += 1;
      manualBranchSelection.current = false;
      setAuthenticatedUserId(nextUserId);
      setAuthReady(true);
      setBranches([]);
      setActiveBranchId(null);
      setBranchSearch("");
      setTables([]);
      setReservations([]);
      setSelectedTableId(null);
      setSelectedTableIds([]);
      setSection("overview");
      setMobileNavOpen(false);
      setBranchSwitcherOpen(false);
      setBulkSelectionMode(false);
      setLoadingWorkspace(false);
      setLoadingBranches(Boolean(nextUserId));
      setError("");
      setNotice("");
      setSaving(false);
      setShowCreateForm(false);
      setQuantity(1);
      setCustomCodes([]);
      setEditForm(null);
      setReservationAction(null);
    });

    void supabase.auth.getUser().then(({ data, error: userError }) => {
      if (!active) return;
      if (userError) {
        setError(`Không thể xác minh phiên đăng nhập: ${userError.message}`);
        setAuthReady(true);
        setLoadingBranches(false);
        return;
      }
      const nextUserId = data.user?.id ?? null;
      if (authenticatedUserIdRef.current !== nextUserId) {
        authenticatedUserIdRef.current = nextUserId;
        workspaceVersion.current += 1;
        requestSequence.current += 1;
        setAuthenticatedUserId(nextUserId);
        setBranches([]);
        setActiveBranchId(null);
        setTables([]);
        setReservations([]);
        setSelectedTableId(null);
        setSelectedTableIds([]);
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      workspaceVersion.current += 1;
      requestSequence.current += 1;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const userId = authenticatedUserId;
    if (!authReady || !userId) {
      return () => {
        active = false;
      };
    }
    const version = workspaceVersion.current;
    async function loadBranches() {
      setLoadingBranches(true);
      setError("");
      try {
        const authorized = await listApprovedCafeBranches();
        if (
          !active ||
          version !== workspaceVersion.current ||
          authenticatedUserIdRef.current !== userId
        ) return;
        setBranches(authorized);
        if (authorized.length === 1) {
          setActiveBranchId(authorized[0].cafe_id);
          return;
        }
        if (authorized.length === 0) {
          setActiveBranchId(null);
          return;
        }

        const preferenceKey = `caphue.active-branch.${userId}`;
        let lastBranchId: string | null = null;
        try {
          lastBranchId = window.localStorage.getItem(preferenceKey);
        } catch {
          setError("Không thể đọc chi nhánh đã lưu; vui lòng chọn thủ công nếu không xác định được vị trí.");
        }
        const lastAuthorized = authorized.find((branch) => branch.cafe_id === lastBranchId);
        const chooseFallback = () => {
          if (
            active &&
            version === workspaceVersion.current &&
            authenticatedUserIdRef.current === userId &&
            !manualBranchSelection.current &&
            lastAuthorized
          ) {
            setActiveBranchId(lastAuthorized.cafe_id);
          }
        };
        if (!navigator.geolocation) {
          chooseFallback();
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (
              !active ||
              version !== workspaceVersion.current ||
              authenticatedUserIdRef.current !== userId ||
              manualBranchSelection.current
            ) return;
            const { latitude, longitude } = position.coords;
            const withCoordinates = authorized.filter(
              (branch): branch is ApprovedCafeBranch & {
                latitude: number;
                longitude: number;
              } => branch.latitude !== null && branch.longitude !== null,
            );
            if (withCoordinates.length === 0) {
              chooseFallback();
              return;
            }
            const nearest = withCoordinates.reduce((best, branch) => {
              const distance = Math.hypot(branch.latitude - latitude, branch.longitude - longitude);
              const bestDistance = Math.hypot(best.latitude - latitude, best.longitude - longitude);
              return distance < bestDistance ? branch : best;
            });
            setActiveBranchId(nearest.cafe_id);
          },
          chooseFallback,
          { maximumAge: 0, timeout: 8000 },
        );
      } catch (loadError) {
        if (!active || version !== workspaceVersion.current) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không thể tải các chi nhánh đã duyệt.",
        );
      } finally {
        if (active && version === workspaceVersion.current) setLoadingBranches(false);
      }
    }
    void loadBranches();
    return () => {
      active = false;
    };
  }, [authReady, authenticatedUserId]);

  useEffect(() => {
    if (!activeBranchId || !authenticatedUserId) return;
    if (!canAccessBranch(activeBranchId, authenticatedUserId)) {
      return;
    }

    const branchId = activeBranchId;
    const userId = authenticatedUserId;
    const version = workspaceVersion.current;
    const sequence = ++requestSequence.current;
    let preferenceWriteFailed = false;
    try {
      window.localStorage.setItem(`caphue.active-branch.${userId}`, branchId);
    } catch {
      preferenceWriteFailed = true;
    }

    async function loadActiveBranch() {
      if (preferenceWriteFailed) {
        setError("Không thể lưu lựa chọn chi nhánh trên thiết bị này.");
      }
      setLoadingWorkspace(true);
      try {
        const [nextTables, nextReservations] = await Promise.all([
          listApprovedCafeTables(branchId),
          listCafeReservations(branchId),
        ]);
        if (
          version !== workspaceVersion.current ||
          sequence !== requestSequence.current ||
          authenticatedUserIdRef.current !== userId ||
          !canAccessBranch(branchId, userId)
        ) return;
        setTables(nextTables);
        setReservations(nextReservations);
      } catch (loadError) {
        if (
          version !== workspaceVersion.current ||
          sequence !== requestSequence.current ||
          authenticatedUserIdRef.current !== userId
        ) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không thể tải dữ liệu chi nhánh.",
        );
      } finally {
        if (
          version === workspaceVersion.current &&
          sequence === requestSequence.current &&
          authenticatedUserIdRef.current === userId
        ) setLoadingWorkspace(false);
      }
    }

    void loadActiveBranch();
  }, [activeBranchId, authenticatedUserId, canAccessBranch]);

  const activeReservations = reservations.filter((reservation) =>
    ["pending", "confirmed", "checked_in"].includes(reservation.status),
  );
  const protectedTableIds = useMemo(
    () =>
      new Set(
        activeReservations.map((reservation) => reservation.seat_id),
      ),
    [activeReservations],
  );
  const historyReservations = reservations.filter(
    (reservation) => !["pending", "confirmed", "checked_in"].includes(reservation.status),
  );

  function selectBranch(branchId: string) {
    if (!canAccessBranch(branchId)) {
      setError("Bạn không có quyền truy cập chi nhánh này.");
      return;
    }
    if (branchId === activeBranchId) {
      setBranchSwitcherOpen(false);
      return;
    }
    manualBranchSelection.current = true;
    workspaceVersion.current += 1;
    requestSequence.current += 1;
    setTables([]);
    setReservations([]);
    setSelectedTableId(null);
    setSelectedTableIds([]);
    setEditForm(null);
    setShowCreateForm(false);
    setReservationAction(null);
    setSaving(false);
    setBranchSearch("");
    setNotice("");
    setError("");
    setBranchSwitcherOpen(false);
    setActiveBranchId(branchId);
  }

  const effectiveStatuses = useMemo(
    () => tables.map((table) => getTableStatus(table, reservations)),
    [tables, reservations],
  );
  const metrics = useMemo(
    () => ({
      total: tables.length,
      available: effectiveStatuses.filter((status) => status === "available").length,
      occupied: effectiveStatuses.filter((status) => status === "occupied").length,
      reserved: effectiveStatuses.filter((status) => status === "reserved").length,
      unavailable: effectiveStatuses.filter((status) => status === "unavailable").length,
      unknown: effectiveStatuses.filter((status) => status === "unknown").length,
    }),
    [effectiveStatuses, tables.length],
  );

  function navigateTo(nextSection: DashboardSection) {
    setSection(nextSection);
    setMobileNavOpen(false);
    setShowCreateForm(false);
    setSelectedTableId(null);
    setSelectedTableIds([]);
    setEditForm(null);
    setBulkSelectionMode(false);
  }

  function toggleValue<T extends string>(
    values: T[],
    value: T,
    setValues: (next: T[]) => void,
  ) {
    setValues(
      values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value],
    );
  }

  function beginEdit(table: CafeTable) {
    setEditForm({
      table_type: table.table_type ?? "",
      location_type: table.location_type ?? "",
      capacity: table.capacity,
      table_shape: table.table_shape,
      table_size: table.table_size,
      purposes: table.purposes ?? [],
      special_features: table.special_features ?? [],
      laptop_friendly: table.laptop_friendly,
      has_power_outlet: table.has_power_outlet,
    });
  }

  async function createTables(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const branchId = activeBranchId;
    const userId = authenticatedUserIdRef.current;
    if (!branchId || !userId || !canAccessBranch(branchId, userId)) return;
    const version = workspaceVersion.current;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const inputs: CreateCafeTableInput[] = Array.from({ length: quantity }, (_, index) => ({
        seat_number: (customCodes[index] ?? suggestedCode(index, tables)).trim(),
        seat_type: createType,
        table_type: createType,
        location_type: createLocation,
        capacity: createCapacity,
        table_shape: createShape,
        table_size: createSize,
        laptop_friendly: createLaptopFriendly,
        has_power_outlet: createPowerOutlet,
        suitable_for: [],
        purposes: createPurposes,
        special_features: createFeatures,
      }));
      await createCafeTables(branchId, inputs);
      if (version !== workspaceVersion.current || authenticatedUserIdRef.current !== userId) return;
      setNotice(`Đã tạo ${inputs.length} bàn. Trạng thái ban đầu là chưa cập nhật.`);
      setShowCreateForm(false);
      setCustomCodes([]);
      await refreshWorkspace(branchId);
    } catch (saveError) {
      if (version === workspaceVersion.current && authenticatedUserIdRef.current === userId) {
        setError(
          saveError instanceof SeatManagementError
            ? saveError.message
            : saveError instanceof Error
              ? saveError.message
              : "Không thể tạo bàn.",
        );
      }
    } finally {
      if (version === workspaceVersion.current) setSaving(false);
    }
  }

  async function saveTableEdit(table: CafeTable) {
    const branchId = activeBranchId;
    const userId = authenticatedUserIdRef.current;
    if (!editForm || !branchId || !userId || !canAccessBranch(branchId, userId)) return;
    const version = workspaceVersion.current;
    setSaving(true);
    setError("");
    try {
      const changes: EditCafeTableInput = {
        capacity: editForm.capacity,
        table_shape: editForm.table_shape,
        table_size: editForm.table_size,
        laptop_friendly: editForm.laptop_friendly,
        has_power_outlet: editForm.has_power_outlet,
        purposes: editForm.purposes,
        special_features: editForm.special_features,
      };
      if (editForm.table_type) changes.table_type = editForm.table_type;
      if (editForm.location_type) changes.location_type = editForm.location_type;
      await editCafeTable(branchId, table.id, changes);
      if (version !== workspaceVersion.current || authenticatedUserIdRef.current !== userId) return;
      setEditForm(null);
      setNotice(`Đã cập nhật bàn ${table.seat_number}.`);
      await refreshWorkspace(branchId);
    } catch (saveError) {
      if (version === workspaceVersion.current && authenticatedUserIdRef.current === userId) {
        setError(saveError instanceof Error ? saveError.message : "Không thể cập nhật bàn.");
      }
    } finally {
      if (version === workspaceVersion.current) setSaving(false);
    }
  }

  async function removeTable(table: CafeTable) {
    const branchId = activeBranchId;
    const userId = authenticatedUserIdRef.current;
    if (!branchId || !userId || !canAccessBranch(branchId, userId)) return;
    if (
      !window.confirm(
        `Xóa bàn ${table.seat_number}? Bàn đang có lượt đặt hoặc khách đã nhận bàn sẽ không thể xóa.`,
      )
    ) {
      return;
    }
    const version = workspaceVersion.current;
    setSaving(true);
    setError("");
    try {
      await deleteCafeTable(branchId, table.id);
      if (version !== workspaceVersion.current || authenticatedUserIdRef.current !== userId) return;
      setSelectedTableId(null);
      setNotice(`Đã xóa bàn ${table.seat_number}.`);
      await refreshWorkspace(branchId);
    } catch (deleteError) {
      if (version === workspaceVersion.current && authenticatedUserIdRef.current === userId) {
        setError(deleteError instanceof Error ? deleteError.message : "Không thể xóa bàn.");
      }
    } finally {
      if (version === workspaceVersion.current) setSaving(false);
    }
  }

  async function setAvailability(
    tableIds: string[],
    status: OccupancyStatus,
  ) {
    const branchId = activeBranchId;
    const userId = authenticatedUserIdRef.current;
    if (!branchId || !userId || !canAccessBranch(branchId, userId) || tableIds.length === 0) return;
    const version = workspaceVersion.current;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (tableIds.length === 1) {
        await updateCafeTableAvailability(branchId, tableIds[0], status);
      } else {
        await updateCafeTablesAvailability(branchId, tableIds, status);
      }
      if (version !== workspaceVersion.current || authenticatedUserIdRef.current !== userId) return;
      setNotice(`Đã cập nhật trạng thái ${tableIds.length} bàn.`);
      setSelectedTableIds([]);
      await refreshWorkspace(branchId);
    } catch (updateError) {
      if (version === workspaceVersion.current && authenticatedUserIdRef.current === userId) {
        setError(
          updateError instanceof Error
            ? updateError.message
            : "Không thể cập nhật trạng thái bàn.",
        );
      }
    } finally {
      if (version === workspaceVersion.current) setSaving(false);
    }
  }

  async function performReservationAction(
    reservation: CafeReservation,
    action: "confirm" | "reject" | "check-in" | "complete",
  ) {
    const branchId = activeBranchId;
    const userId = authenticatedUserIdRef.current;
    if (!branchId || !userId || !canAccessBranch(branchId, userId)) return;
    const version = workspaceVersion.current;
    if (
      action === "complete" &&
      !window.confirm(
        "Xác nhận khách đã rời bàn? Sau khi hoàn tất, bàn sẽ trở lại trạng thái có thể đặt.",
      )
    ) {
      return;
    }
    setReservationAction(reservation.reservation_id);
    setError("");
    setNotice("");
    try {
      if (action === "confirm") {
        await confirmReservation(reservation.reservation_id);
      } else if (action === "reject") {
        await rejectReservation(reservation.reservation_id);
      } else if (action === "check-in") {
        await checkInReservation(reservation.reservation_id);
      } else {
        await completeReservation(reservation.reservation_id);
      }
      if (version !== workspaceVersion.current || authenticatedUserIdRef.current !== userId) return;
      setNotice("Đã cập nhật trạng thái lượt đặt chỗ.");
      await refreshWorkspace(branchId);
    } catch (actionError) {
      if (version === workspaceVersion.current && authenticatedUserIdRef.current === userId) {
        setError(
          actionError instanceof Error
            ? actionError.message
            : "Không thể xử lý lượt đặt chỗ.",
        );
      }
    } finally {
      if (version === workspaceVersion.current) setReservationAction(null);
    }
  }

  if (!authReady || loadingBranches) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#F7F6F2] p-6 text-sm text-[#6D6661]">
        Đang xác minh tài khoản và tải chi nhánh...
      </main>
    );
  }

  const navItems: { id: DashboardSection; label: string }[] = [
    { id: "overview", label: "Tổng quan" },
    { id: "tables", label: "Bàn & chỗ ngồi" },
    { id: "reservations", label: "Lượt đặt bàn" },
    { id: "profile", label: "Hồ sơ quán" },
  ];

  return (
    <main className="partner-dashboard min-h-dvh bg-[#F7F6F2] text-[#242424] lg:flex">
      <aside className="hidden min-h-dvh w-64 shrink-0 flex-col bg-[#542C2D] px-5 py-7 text-white lg:flex">
        <Link href="/" aria-label="Về trang chủ cà phuê" className="font-brand text-3xl text-white">
          cà phuê
        </Link>
        <p className="mt-1 text-[11px] uppercase tracking-[.18em] text-white/65">Không gian đối tác</p>
        <nav aria-label="Điều hướng đối tác" className="mt-10 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              aria-current={section === item.id ? "page" : undefined}
              className={`w-full rounded-md px-3 py-3 text-left text-sm transition ${
                section === item.id
                  ? "bg-[#BDF3F4] font-semibold text-[#542C2D]"
                  : "text-white/85 hover:bg-white/10"
              }`}
            >
              {item.label}
              {item.id === "reservations" && activeReservations.length > 0 && (
                <span className="float-right rounded-full bg-white/15 px-2 py-0.5 text-xs">
                  {activeReservations.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <button
          type="button"
          disabled={logoutPending}
          onClick={onSignOut}
          className="mt-auto rounded-md border border-white/35 px-3 py-3 text-left text-sm hover:bg-white/10 disabled:opacity-60"
        >
          {logoutPending ? "Đang đăng xuất..." : "Đăng xuất"}
        </button>
        {logoutError && <p role="alert" className="mt-3 text-xs text-[#FFD9D3]">{logoutError}</p>}
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-[#E1DDD5] bg-[#F7F6F2]/95 px-4 py-4 backdrop-blur sm:px-7 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-expanded={mobileNavOpen}
              aria-controls="partner-mobile-nav"
              onClick={() => setMobileNavOpen((open) => !open)}
              className="rounded-md border border-[#D7D2C9] px-3 py-2 text-sm text-[#542C2D] lg:hidden"
            >
              {mobileNavOpen ? "Đóng" : "Menu"}
            </button>
            <Link href="/" aria-label="Về trang chủ cà phuê" className="font-brand text-2xl text-[#542C2D] lg:hidden">
              cà phuê
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-[.14em] text-[#817873]">Chi nhánh đang quản lý</p>
              {activeBranch ? (
                <>
                  <h1 className="truncate text-lg font-semibold text-[#542C2D] sm:text-xl">{activeBranch.cafe_name}</h1>
                  <p className="truncate text-xs text-[#6D6661] sm:text-sm">{activeBranch.cafe_address || "Chưa có địa chỉ"}</p>
                </>
              ) : (
                <h1 className="text-lg font-semibold text-[#542C2D]">Chọn chi nhánh được duyệt</h1>
              )}
            </div>
            {branches.length > 1 && (
              <button
                type="button"
                aria-expanded={branchSwitcherOpen}
                aria-controls="partner-branch-switcher"
                onClick={() => setBranchSwitcherOpen((open) => !open)}
                className="shrink-0 rounded-md border border-[#542C2D] px-3 py-2 text-xs font-medium text-[#542C2D] hover:bg-[#BDF3F4] sm:text-sm"
              >
                Đổi chi nhánh
              </button>
            )}
          </div>
          {mobileNavOpen && (
            <nav id="partner-mobile-nav" aria-label="Điều hướng đối tác" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={section === item.id ? "page" : undefined}
                  className={`min-h-11 rounded-md px-3 py-2 text-left text-xs font-medium ${
                    section === item.id ? "bg-[#BDF3F4] text-[#542C2D]" : "border border-[#D7D2C9] bg-white text-[#542C2D]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button type="button" disabled={logoutPending} onClick={onSignOut} className="min-h-11 rounded-md border border-[#D7D2C9] bg-white px-3 py-2 text-left text-xs font-medium text-[#542C2D]">
                {logoutPending ? "Đang đăng xuất..." : "Đăng xuất"}
              </button>
            </nav>
          )}
          {branches.length > 1 && branchSwitcherOpen && (
            <div id="partner-branch-switcher" className="absolute inset-x-4 top-full z-40 mt-2 rounded-lg border border-[#D7D2C9] bg-white p-4 shadow-lg sm:inset-x-auto sm:right-7 sm:w-[min(34rem,calc(100vw-2rem))] lg:right-10">
              <label htmlFor="branch-search" className="mb-2 block text-sm font-medium text-[#542C2D]">
                Tìm chi nhánh theo tên hoặc địa chỉ
              </label>
              <input
                id="branch-search"
                type="search"
                value={branchSearch}
                onChange={(event) => setBranchSearch(event.target.value)}
                placeholder="Nhập tên quán hoặc địa chỉ"
                className="editorial-input w-full"
              />
              <div className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                {visibleBranches.map((branch) => (
                  <button
                    type="button"
                    key={branch.cafe_id}
                    onClick={() => selectBranch(branch.cafe_id)}
                    aria-current={branch.cafe_id === activeBranchId ? "true" : undefined}
                    className={`w-full rounded-md border px-3 py-2 text-left ${
                      branch.cafe_id === activeBranchId ? "border-[#542C2D] bg-[#BDF3F4]" : "border-transparent hover:bg-[#F7F6F2]"
                    }`}
                  >
                    <span className="block text-sm font-medium text-[#542C2D]">{branch.cafe_name}</span>
                    <span className="block text-xs text-[#6D6661]">{branch.cafe_address || "Chưa có địa chỉ"}</span>
                  </button>
                ))}
                {visibleBranches.length === 0 && <p className="py-3 text-sm text-[#6D6661]">Không tìm thấy chi nhánh phù hợp.</p>}
              </div>
            </div>
          )}
        </header>

        <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-5 sm:px-7 sm:py-7 lg:px-10 lg:py-9">
      {logoutError && (
        <p role="alert" className="rounded-md border border-[#C98776] bg-[#FAEEEA] p-3 text-sm text-[#804739]">
          {logoutError}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-[#C98776] bg-[#FAEEEA] p-4 text-sm text-[#804739]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-[#81B7A2] bg-[#EDF5EF] p-4 text-sm text-[#315E4A]">
          {notice}
        </p>
      )}

      {!activeBranchId ? (
        <p className="rounded-xl border border-[#E1DDD5] bg-white p-5 text-sm text-[#6D6661]">
          {branches.length === 0
            ? "Tài khoản hiện chưa có chi nhánh được duyệt."
            : "Chưa chọn chi nhánh. Hãy dùng mục Đổi chi nhánh để chọn thủ công."}
        </p>
      ) : (
        <>
          {section === "overview" ? (
            <section aria-labelledby="overview-title" className="space-y-6">
              <div>
                <p className="text-xs uppercase tracking-[.15em] text-[#817873]">Tổng quan chi nhánh</p>
                <h2 id="overview-title" className="mt-1 text-2xl font-semibold text-[#542C2D] sm:text-3xl">Hoạt động hôm nay</h2>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {[
                  ["Tổng số bàn", metrics.total],
                  ["Còn bàn", metrics.available],
                  ["Đang có khách", metrics.occupied],
                  ["Đang giữ bàn", metrics.reserved],
                  ["Tạm ngưng", metrics.unavailable],
                  ["Chưa cập nhật", metrics.unknown],
                ].map(([label, value]) => (
                  <article key={label} className="min-w-0 border-l-2 border-[#BDF3F4] bg-white px-4 py-4">
                    <p className="text-xs leading-5 text-[#6D6661]">{label}</p>
                    <p className="mt-2 text-2xl font-semibold tabular-nums text-[#542C2D]">{loadingWorkspace ? "—" : value}</p>
                  </article>
                ))}
              </div>
              <section className="border border-[#E1DDD5] bg-white p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-[#542C2D]">Bố trí bàn nhanh</h3>
                    <p className="mt-1 text-sm text-[#6D6661]">{tables.length} bàn · trạng thái theo chi nhánh hiện tại</p>
                  </div>
                  <button type="button" onClick={() => navigateTo("tables")} className="rounded-md border border-[#542C2D] px-4 py-2 text-sm font-medium text-[#542C2D] hover:bg-[#BDF3F4]">Quản lý bàn</button>
                </div>
                {loadingWorkspace ? (
                  <p className="mt-5 text-sm text-[#6D6661]">Đang tải dữ liệu bàn...</p>
                ) : tables.length === 0 ? (
                  <p className="mt-5 text-sm text-[#6D6661]">Chi nhánh chưa có bàn để hiển thị.</p>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                    {tables.slice().sort((a, b) => a.seat_number.localeCompare(b.seat_number, "vi", { numeric: true, sensitivity: "base" })).slice(0, 12).map((table) => {
                      const status = getTableStatus(table, reservations);
                      return (
                        <button key={table.id} type="button" onClick={() => { setSection("tables"); setSelectedTableIds([]); setEditForm(null); setSelectedTableId(table.id); }} className="flex min-h-24 min-w-0 flex-col items-center justify-center rounded-md border border-[#E1DDD5] px-2 py-2 text-center hover:border-[#542C2D]">
                          <TableIllustration shape={table.table_shape} status={status} capacity={table.capacity} type={table.table_type} />
                          <span className="max-w-full truncate text-xs font-semibold text-[#542C2D]">{table.seat_number}</span>
                          <span className="text-[11px] text-[#6D6661]">{statusLabel(status)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
              <button type="button" onClick={() => navigateTo("reservations")} className="flex w-full items-center justify-between border border-[#E1DDD5] bg-white px-4 py-4 text-left hover:border-[#542C2D] sm:px-6">
                <span>
                  <span className="block font-semibold text-[#542C2D]">Yêu cầu đặt bàn</span>
                  <span className="mt-1 block text-sm text-[#6D6661]">{activeReservations.length} lượt đang hoạt động</span>
                </span>
                <span aria-hidden="true" className="text-xl text-[#542C2D]">→</span>
              </button>
            </section>
          ) : section === "tables" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[#542C2D]">Sơ đồ bàn tự động</h3>
                  <p className="text-sm text-[#6D6661]">Chọn bàn để xem chi tiết và thao tác.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={bulkSelectionMode}
                    onClick={() => {
                      setBulkSelectionMode((enabled) => !enabled);
                      setSelectedTableIds([]);
                    }}
                    className={`min-h-11 rounded-md border px-3 py-2 text-sm font-medium ${
                      bulkSelectionMode ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]" : "border-[#D7D2C9] bg-white text-[#542C2D]"
                    }`}
                  >
                    {bulkSelectionMode ? "Đang chọn nhiều bàn" : "Chọn nhiều bàn"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(true)}
                    className="button-primary min-h-11"
                  >
                    ＋ Thêm bàn
                  </button>
                </div>
              </div>

              {showCreateForm && (
                <div
                  className="fixed inset-0 z-50 flex justify-end bg-black/35"
                  role="presentation"
                  onClick={() => !saving && setShowCreateForm(false)}
                >
                <form
                  onSubmit={createTables}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="create-tables-title"
                  onClick={(event) => event.stopPropagation()}
                  className="flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[#D7D2C9] bg-[#F7F6F2] shadow-xl"
                >
                  <div className="flex items-start justify-between border-b border-[#E1DDD5] bg-white px-5 py-4 sm:px-7">
                    <div>
                      <p className="text-xs uppercase tracking-[.14em] text-[#817873]">Bàn & chỗ ngồi</p>
                      <h3 id="create-tables-title" className="mt-1 text-xl font-semibold text-[#542C2D]">Thêm bàn mới</h3>
                    </div>
                    <button type="button" disabled={saving} onClick={() => setShowCreateForm(false)} aria-label="Đóng biểu mẫu" className="rounded-md border border-[#D7D2C9] px-3 py-2 text-sm text-[#542C2D]">Đóng</button>
                  </div>
                  <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-7">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setQuantity(1)} aria-pressed={quantity === 1} className={`rounded-md border px-4 py-2 text-sm ${quantity === 1 ? "border-[#542C2D] bg-[#BDF3F4] font-medium text-[#542C2D]" : "border-[#D7D2C9] bg-white text-[#542C2D]"}`}>Tạo một bàn</button>
                    <button type="button" onClick={() => setQuantity((current) => Math.max(2, current))} aria-pressed={quantity > 1} className={`rounded-md border px-4 py-2 text-sm ${quantity > 1 ? "border-[#542C2D] bg-[#BDF3F4] font-medium text-[#542C2D]" : "border-[#D7D2C9] bg-white text-[#542C2D]"}`}>Tạo nhiều bàn</button>
                  </div>
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="block text-sm font-medium text-[#542C2D]">
                      Số lượng bàn
                      <div className="mt-1 flex items-center gap-2">
                        <button type="button" disabled={quantity <= 1} aria-label="Giảm số lượng bàn" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="h-11 w-11 rounded-md border border-[#D7D2C9] bg-white disabled:opacity-50">−</button>
                        <input type="number" min={1} max={30} value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(30, Number(event.target.value) || 1)))} className="h-11 w-20 rounded-md border border-[#D7D2C9] bg-white px-3 text-center" />
                        <button type="button" disabled={quantity >= 30} aria-label="Tăng số lượng bàn" onClick={() => setQuantity((value) => Math.min(30, value + 1))} className="h-11 w-11 rounded-md border border-[#D7D2C9] bg-white disabled:opacity-50">＋</button>
                      </div>
                    </label>
                    <label className="block text-sm font-medium text-[#542C2D]">
                      Sức chứa mỗi bàn
                      <div className="mt-1 flex items-center gap-2">
                        <button type="button" aria-label="Giảm sức chứa" onClick={() => setCreateCapacity((value) => Math.max(1, value - 1))} className="h-10 w-10 rounded-lg border border-[#D7D2C9]">−</button>
                        <input type="number" min={1} max={100} value={createCapacity} onChange={(event) => setCreateCapacity(Math.max(1, Number(event.target.value) || 1))} className="h-10 w-20 rounded-lg border border-[#D7D2C9] px-3" />
                        <button type="button" aria-label="Tăng sức chứa" onClick={() => setCreateCapacity((value) => Math.min(100, value + 1))} className="h-10 w-10 rounded-lg border border-[#D7D2C9]">＋</button>
                      </div>
                    </label>
                  </div>

                  <div>
                    <p className="mb-2 text-sm font-medium text-[#542C2D]">Mã bàn (có thể chỉnh sửa từng mã)</p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {Array.from({ length: quantity }, (_, index) => (
                        <label key={index} className="text-xs text-[#6D6661]">
                          Mã bàn {index + 1}
                          <input
                            required
                            value={customCodes[index] ?? suggestedCode(index, tables)}
                            onChange={(event) =>
                              setCustomCodes((codes) => {
                                const next = [...codes];
                                next[index] = event.target.value;
                                return next;
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-[#D7D2C9] px-3 py-2 text-sm text-[#542C2D]"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-sm font-medium text-[#542C2D]">Loại bàn</p>
                    <div className="flex flex-wrap gap-2">
                      {tableTypeOptions.map((option) => (
                        <ToggleChip key={option.value} label={option.label} selected={createType === option.value} onClick={() => setCreateType(option.value)} />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-[#542C2D]">Khu vực</p>
                    <div className="flex flex-wrap gap-2">
                      {locationOptions.map((option) => (
                        <ToggleChip key={option.value} label={option.label} selected={createLocation === option.value} onClick={() => setCreateLocation(option.value)} />
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium text-[#542C2D]">Hình dáng bàn</legend>
                      <div className="flex flex-wrap gap-2">
                        {([{ value: "round", label: "Tròn" }, { value: "square", label: "Vuông" }, { value: "rectangular", label: "Chữ nhật" }] as const).map((option) => (
                          <button key={option.value} type="button" aria-pressed={createShape === option.value} onClick={() => setCreateShape(createShape === option.value ? null : option.value)} className={`min-h-11 rounded-md border px-3 text-sm ${createShape === option.value ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]" : "border-[#D7D2C9] bg-white text-[#514947]"}`}>{option.label}</button>
                        ))}
                        <button type="button" aria-pressed={createShape === null} onClick={() => setCreateShape(null)} className={`min-h-11 rounded-md border px-3 text-sm ${createShape === null ? "border-[#542C2D] bg-[#BDF3F4] text-[#542C2D]" : "border-[#D7D2C9] bg-white text-[#514947]"}`}>Chưa rõ</button>
                      </div>
                    </fieldset>
                    <label className="text-sm font-medium text-[#542C2D]">
                      Kích thước
                      <select value={createSize ?? ""} onChange={(event) => setCreateSize((event.target.value || null) as TableSize | null)} className="mt-1 block w-full rounded-lg border border-[#D7D2C9] bg-[#F7F6F2] px-3 py-2">
                        <option value="">Chưa xác định</option><option value="small">Nhỏ</option><option value="medium">Vừa</option><option value="large">Lớn</option>
                      </select>
                    </label>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-[#542C2D]">Phù hợp cho</p>
                    <div className="flex flex-wrap gap-2">
                      {purposeOptions.map((option) => (
                        <ToggleChip key={option.value} label={option.label} selected={createPurposes.includes(option.value)} onClick={() => toggleValue(createPurposes, option.value, setCreatePurposes)} />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-[#542C2D]">Tiện ích đặc biệt</p>
                    <div className="flex flex-wrap gap-2">
                      {featureOptions.map((option) => (
                        <ToggleChip key={option.value} label={option.label} selected={createFeatures.includes(option.value)} onClick={() => toggleValue(createFeatures, option.value, setCreateFeatures)} />
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-[#542C2D]">
                      Phù hợp dùng laptop
                      <select value={createLaptopFriendly === null ? "" : String(createLaptopFriendly)} onChange={(event) => setCreateLaptopFriendly(event.target.value === "" ? null : event.target.value === "true")} className="mt-1 block w-full rounded-lg border border-[#D7D2C9] bg-[#F7F6F2] px-3 py-2">
                        <option value="">Chưa xác định</option><option value="true">Có</option><option value="false">Không</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium text-[#542C2D]">
                      Ổ cắm điện
                      <select value={createPowerOutlet === null ? "" : String(createPowerOutlet)} onChange={(event) => setCreatePowerOutlet(event.target.value === "" ? null : event.target.value === "true")} className="mt-1 block w-full rounded-lg border border-[#D7D2C9] bg-[#F7F6F2] px-3 py-2">
                        <option value="">Chưa xác định</option><option value="true">Có</option><option value="false">Không</option>
                      </select>
                    </label>
                  </div>
                  </div>
                  <div className="border-t border-[#E1DDD5] bg-white px-5 py-4 sm:px-7">
                    <button disabled={saving} className="button-primary w-full">
                      {saving ? "Đang lưu..." : `Tạo ${quantity} bàn`}
                    </button>
                  </div>
                </form>
                </div>
              )}

              {selectedTableIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D7D2C9] bg-white p-3">
                  <span className="mr-2 text-sm text-[#542C2D]">Đã chọn {selectedTableIds.length} bàn</span>
                  {editableStatusOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      disabled={
                        saving ||
                        selectedTableIds.some((tableId) =>
                          protectedTableIds.has(tableId),
                        )
                      }
                      onClick={() =>
                        void setAvailability(selectedTableIds, option.value)
                      }
                      className="rounded-md border border-[#D7D2C9] px-3 py-1.5 text-xs text-[#542C2D] hover:bg-[#BDF3F4] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {option.label}
                    </button>
                  ))}
                  <button type="button" onClick={() => setSelectedTableIds([])} className="px-2 text-xs underline">Bỏ chọn</button>
                  {selectedTableIds.some((tableId) => protectedTableIds.has(tableId)) && (
                    <p className="w-full text-xs text-[#804739]">
                      Bỏ chọn bàn đang có lượt đặt hoặc khách đã nhận bàn trước khi cập nhật hàng loạt.
                    </p>
                  )}
                </div>
              )}

              {loadingWorkspace ? (
                <p className="rounded-xl border border-[#E1DDD5] bg-white p-5">Đang tải bàn và lượt đặt...</p>
              ) : tables.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#C9C4BB] bg-white p-8 text-center">
                  <h4 className="font-semibold text-[#542C2D]">Chi nhánh chưa có bàn</h4>
                  <p className="mt-1 text-sm text-[#6D6661]">Tạo bàn đầu tiên để khách có thể tìm chỗ ngồi phù hợp.</p>
                </div>
              ) : (
                locationSections.map((location) => {
                  const locationTables = tables.filter((table) =>
                    location.value === "unknown"
                      ? table.location_type === null
                      : table.location_type === location.value,
                  );
                  if (locationTables.length === 0) return null;
                  return (
                    <section key={location.value}>
                      <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#6D6661]">{location.label} · {locationTables.length}</h4>
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] justify-items-start gap-3">
                        {[...locationTables].sort((a, b) => a.seat_number.localeCompare(b.seat_number, "vi", { numeric: true, sensitivity: "base" })).map((table) => {
                          const status = getTableStatus(table, reservations);
                          const reservationProtected = reservations.some(
                            (reservation) =>
                              reservation.seat_id === table.id &&
                              ["pending", "confirmed", "checked_in"].includes(
                                reservation.status,
                              ),
                          );
                          const chosen = selectedTableIds.includes(table.id);
                          return (
                            <article key={table.id} className={`relative min-h-[190px] w-full max-w-[320px] rounded-md border p-3 transition ${selectedTableId === table.id ? "border-[#542C2D] bg-[#FBFAF7]" : "border-[#E1DDD5] bg-white"}`}>
                              {bulkSelectionMode && (
                                <label className="absolute right-3 top-3 flex min-h-11 items-center gap-2 rounded-md px-2 text-xs text-[#6D6661]">
                                  Chọn
                                  <input type="checkbox" checked={chosen} onChange={() => toggleValue(selectedTableIds, table.id, setSelectedTableIds)} aria-label={`Chọn bàn ${table.seat_number}`} />
                                </label>
                              )}
                              <button type="button" onClick={() => { setSelectedTableId(table.id); setEditForm(null); }} className="flex min-h-[162px] w-full min-w-0 flex-col items-center justify-center rounded-md px-2 py-2 text-center">
                                <TableIllustration shape={table.table_shape} status={status} capacity={table.capacity} type={table.table_type} />
                                <span className="block max-w-full truncate font-semibold text-[#542C2D]">{table.seat_number}</span>
                                <span className="mt-0.5 block text-xs text-[#6D6661]">{table.capacity} chỗ · {tableTypeOptions.find((option) => option.value === table.table_type)?.label ?? "Chưa ghi loại"}</span>
                                <span className={`mt-2 inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs ${statusStyles[status]}`}>{statusLabel(status)}</span>
                              </button>
                              {selectedTableId === table.id && (
                                <div className="fixed inset-0 z-40 bg-black/30" role="presentation" onClick={() => { setSelectedTableId(null); setEditForm(null); }}>
                                <div role="dialog" aria-modal="true" aria-labelledby="selected-table-title" onClick={(event) => event.stopPropagation()} className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-xl border border-[#D7D2C9] bg-[#F7F6F2] p-5 shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[min(100%,30rem)] sm:rounded-none sm:p-7">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      <p className="text-xs uppercase tracking-[.14em] text-[#817873]">Chi tiết bàn</p>
                                      <h4 id="selected-table-title" className="mt-1 text-xl font-semibold text-[#542C2D]">{table.seat_number}</h4>
                                    </div>
                                    <button type="button" onClick={() => { setSelectedTableId(null); setEditForm(null); }} aria-label="Đóng chi tiết bàn" className="min-h-11 rounded-md border border-[#D7D2C9] px-3 text-sm text-[#542C2D]">Đóng</button>
                                  </div>
                                  <div className="mt-4 flex items-center gap-4">
                                    <TableIllustration shape={table.table_shape} status={status} capacity={table.capacity} type={table.table_type} />
                                    <div>
                                      <p className="text-sm text-[#542C2D]">{table.capacity} chỗ · {tableTypeOptions.find((option) => option.value === table.table_type)?.label ?? "Chưa ghi loại"}</p>
                                      <p className={`mt-2 inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs ${statusStyles[status]}`}>{statusLabel(status)}</p>
                                    </div>
                                  </div>
                                  <div className="mt-5 flex flex-wrap gap-2">
                                  <div className="flex flex-wrap gap-2">
                                    {editableStatusOptions.map((option) => (
                                      <button
                                        key={option.value}
                                        type="button"
                                        disabled={saving || reservationProtected}
                                        onClick={() =>
                                          void setAvailability(
                                            [table.id],
                                            option.value,
                                          )
                                        }
                                        className="rounded-md border border-[#D7D2C9] px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {option.label}
                                      </button>
                                    ))}
                                    <button type="button" onClick={() => beginEdit(table)} className="min-h-11 rounded-md border border-[#D7D2C9] px-3 py-2 text-sm">Chỉnh sửa</button>
                                    <button type="button" onClick={() => void removeTable(table)} disabled={saving} className="min-h-11 rounded-md border border-[#C98776] px-3 py-2 text-sm text-[#804739]">Xóa</button>
                                  </div>
                                  {reservationProtected && (
                                    <p className="mt-2 text-xs text-[#804739]">
                                      Bàn đang có lượt đặt hoặc khách đã nhận bàn; không thể cập nhật thủ công.
                                    </p>
                                  )}
                                  <p className="mt-3 text-xs text-[#6D6661]">
                                    {table.purposes?.length ? `Phù hợp: ${table.purposes.map((value) => purposeOptions.find((option) => option.value === value)?.label ?? value).join(", ")}` : "Chưa có mục đích sử dụng"}
                                  </p>
                                  <p className="mt-1 text-xs text-[#6D6661]">
                                    {table.special_features?.length ? `Tiện ích: ${table.special_features.map((value) => featureOptions.find((option) => option.value === value)?.label ?? value).join(", ")}` : "Chưa có tiện ích đặc biệt"}
                                  </p>
                                  {editForm && (
                                    <div className="mt-5 space-y-3 border-t border-[#E1DDD5] pt-5">
                                      <label className="block text-xs font-medium">Sức chứa
                                        <input type="number" min={1} max={100} value={editForm.capacity} onChange={(event) => setEditForm({ ...editForm, capacity: Math.max(1, Number(event.target.value) || 1) })} className="mt-1 block w-full rounded-md border border-[#D7D2C9] px-2 py-1.5" />
                                      </label>
                                      <fieldset>
                                        <legend className="mb-2 text-sm font-medium">Loại bàn</legend>
                                        <div className="flex flex-wrap gap-2">
                                          {tableTypeOptions.map((option) => (
                                            <ToggleChip key={option.value} label={option.label} selected={editForm.table_type === option.value} onClick={() => setEditForm({ ...editForm, table_type: option.value })} />
                                          ))}
                                        </div>
                                      </fieldset>
                                      <fieldset>
                                        <legend className="mb-2 text-sm font-medium">Hình dáng bàn</legend>
                                        <div className="flex flex-wrap gap-2">
                                          {([{ value: "round", label: "Tròn" }, { value: "square", label: "Vuông" }, { value: "rectangular", label: "Chữ nhật" }] as const).map((option) => (
                                            <ToggleChip key={option.value} label={option.label} selected={editForm.table_shape === option.value} onClick={() => setEditForm({ ...editForm, table_shape: editForm.table_shape === option.value ? null : option.value })} />
                                          ))}
                                          <ToggleChip label="Chưa rõ" selected={editForm.table_shape === null} onClick={() => setEditForm({ ...editForm, table_shape: null })} />
                                        </div>
                                      </fieldset>
                                      <label className="block text-xs font-medium">Khu vực
                                        <select value={editForm.location_type} onChange={(event) => setEditForm({ ...editForm, location_type: event.target.value as TableLocationType | "" })} className="mt-1 block w-full rounded-md border border-[#D7D2C9] px-2 py-1.5">
                                          <option value="">Chưa ghi nhận</option>{locationOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                        </select>
                                      </label>
                                      <label className="block text-xs font-medium">Kích thước
                                        <select value={editForm.table_size ?? ""} onChange={(event) => setEditForm({ ...editForm, table_size: (event.target.value || null) as TableSize | null })} className="mt-1 block w-full rounded-md border border-[#D7D2C9] px-2 py-1.5">
                                          <option value="">Chưa xác định</option><option value="small">Nhỏ</option><option value="medium">Vừa</option><option value="large">Lớn</option>
                                        </select>
                                      </label>
                                      <div className="flex flex-wrap gap-2">{purposeOptions.map((option) => <ToggleChip key={option.value} label={option.label} selected={editForm.purposes.includes(option.value)} onClick={() => toggleValue(editForm.purposes, option.value, (purposes) => setEditForm({ ...editForm, purposes }))} />)}</div>
                                      <div className="flex flex-wrap gap-2">{featureOptions.map((option) => <ToggleChip key={option.value} label={option.label} selected={editForm.special_features.includes(option.value)} onClick={() => toggleValue(editForm.special_features, option.value, (special_features) => setEditForm({ ...editForm, special_features }))} />)}</div>
                                      <label className="block text-xs font-medium">Phù hợp dùng laptop
                                        <select value={editForm.laptop_friendly === null ? "" : String(editForm.laptop_friendly)} onChange={(event) => setEditForm({ ...editForm, laptop_friendly: event.target.value === "" ? null : event.target.value === "true" })} className="mt-1 block w-full rounded-md border border-[#D7D2C9] px-2 py-1.5">
                                          <option value="">Chưa xác định</option><option value="true">Có</option><option value="false">Không</option>
                                        </select>
                                      </label>
                                      <label className="block text-xs font-medium">Ổ cắm điện
                                        <select value={editForm.has_power_outlet === null ? "" : String(editForm.has_power_outlet)} onChange={(event) => setEditForm({ ...editForm, has_power_outlet: event.target.value === "" ? null : event.target.value === "true" })} className="mt-1 block w-full rounded-md border border-[#D7D2C9] px-2 py-1.5">
                                          <option value="">Chưa xác định</option><option value="true">Có</option><option value="false">Không</option>
                                        </select>
                                      </label>
                                      <div className="flex gap-2">
                                        <button type="button" disabled={saving} onClick={() => void saveTableEdit(table)} className="rounded-md bg-[#542C2D] px-3 py-1.5 text-xs text-white">Lưu</button>
                                        <button type="button" onClick={() => setEditForm(null)} className="rounded-md border border-[#D7D2C9] px-3 py-1.5 text-xs">Hủy</button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                                </div>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          ) : section === "reservations" ? (
            <div className="space-y-6">
              <ReservationList title="Cần xử lý" items={activeReservations} actionBusy={reservationAction} onAction={performReservationAction} />
              <ReservationList title="Lịch sử" items={historyReservations} actionBusy={reservationAction} onAction={performReservationAction} />
            </div>
          ) : (
            <section aria-labelledby="partner-profile-title" className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-[.15em] text-[#817873]">Thông tin tài khoản</p>
                <h2 id="partner-profile-title" className="mt-1 text-2xl font-semibold text-[#542C2D]">Hồ sơ quán</h2>
                <p className="mt-2 text-sm text-[#6D6661]">Theo dõi trạng thái xét duyệt từng chi nhánh của bạn.</p>
              </div>
              {applications.map((application) => (
                <article key={application.id} className="border border-[#E1DDD5] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#817873]">{application.position === "owner" ? "Chủ quán" : application.position === "manager" ? "Quản lý" : application.position}</p>
                      <h3 className="mt-1 break-words text-lg font-semibold text-[#542C2D]">{application.cafe_name}</h3>
                      <p className="mt-1 text-sm text-[#6D6661]">{application.cafe_address}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                      application.status === "approved"
                        ? "bg-[#BDF3F4] text-[#542C2D]"
                        : application.status === "rejected"
                          ? "bg-[#F1E5E3] text-[#542C2D]"
                          : "bg-[#F2EEE6] text-[#542C2D]"
                    }`}>
                      {application.status === "approved" ? "Đã duyệt" : application.status === "rejected" ? "Đã từ chối" : application.status === "pending" ? "Chờ duyệt" : application.status}
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-[#6D6661]">Ngày gửi: {formatDeadline(application.created_at)}</p>
                  {application.status === "rejected" && (
                    <p className="mt-3 border-t border-[#E8E5DF] pt-3 text-sm text-[#6D6661]">
                      Lý do: {application.rejection_reason || "Chưa có lý do được cung cấp."}
                    </p>
                  )}
                </article>
              ))}
            </section>
          )}
        </>
      )}
        </div>
      </div>
    </main>
  );
}

function ReservationList({
  title,
  items,
  actionBusy,
  onAction,
}: {
  title: string;
  items: CafeReservation[];
  actionBusy: string | null;
  onAction: (
    reservation: CafeReservation,
    action: "confirm" | "reject" | "check-in" | "complete",
  ) => void;
}) {
  const reservationStatus: Record<string, string> = {
    pending: "Chờ xác nhận",
    confirmed: "Đã giữ bàn",
    checked_in: "Khách đang sử dụng bàn",
    completed: "Đã hoàn tất",
    rejected: "Đã từ chối",
    cancelled: "Đã hủy",
    expired: "Đã hết hạn",
  };
  return (
    <section>
      <h3 className="mb-3 text-lg font-semibold text-[#542C2D]">{title}</h3>
      {items.length === 0 ? (
        <p className="rounded-xl border border-[#E1DDD5] bg-white p-5 text-sm text-[#6D6661]">Chưa có lượt đặt chỗ.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((reservation) => (
            <article key={reservation.reservation_id} className="rounded-2xl border border-[#E1DDD5] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-[#542C2D]">{reservation.seat_number} · {reservation.customer_display_name}</h4>
                  <p className="mt-1 text-sm text-[#6D6661]">{reservation.party_size} khách · dự kiến {formatDeadline(reservation.estimated_arrival_at)}</p>
                </div>
                <span className="rounded-full border border-[#D7D2C9] bg-[#F7F6F2] px-3 py-1 text-xs text-[#542C2D]">{reservationStatus[reservation.status] ?? reservation.status}</span>
              </div>
              <p className="mt-3 text-xs text-[#6D6661]">
                Hạn giữ chỗ: {formatDeadline(reservation.expires_at)}
              </p>
              <p className="mt-2 text-xs font-medium text-[#542C2D]">
                Mã lượt đặt: {reservation.reservation_id.slice(0, 8)}
              </p>
              {reservation.status === "pending" && (
                <div className="mt-4 flex gap-2">
                  <button type="button" disabled={actionBusy === reservation.reservation_id} onClick={() => onAction(reservation, "confirm")} className="rounded-lg bg-[#542C2D] px-3 py-2 text-xs text-white">Xác nhận</button>
                  <button type="button" disabled={actionBusy === reservation.reservation_id} onClick={() => onAction(reservation, "reject")} className="rounded-lg border border-[#C98776] px-3 py-2 text-xs text-[#804739]">Từ chối</button>
                </div>
              )}
              {reservation.status === "confirmed" && (
                <button type="button" disabled={actionBusy === reservation.reservation_id} onClick={() => onAction(reservation, "check-in")} className="mt-4 rounded-lg bg-[#542C2D] px-3 py-2 text-xs text-white">Xác nhận khách đã đến</button>
              )}
              {reservation.status === "checked_in" && (
                <button type="button" disabled={actionBusy === reservation.reservation_id} onClick={() => onAction(reservation, "complete")} className="mt-4 rounded-lg bg-[#542C2D] px-3 py-2 text-xs text-white">Khách đã rời bàn</button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
