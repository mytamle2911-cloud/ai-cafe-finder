import { supabase, supabaseAnon } from "./supabase";

export type OccupancyStatus =
  | "unknown"
  | "available"
  | "occupied"
  | "unavailable";

export type TableShape = "round" | "square" | "rectangular";
export type TableSize = "small" | "medium" | "large";
export type TableType = "standard" | "sofa" | "bar" | "communal";
export type TableLocationType = "indoor" | "outdoor" | "semi_outdoor";
export type TablePurpose =
  | "studying"
  | "working"
  | "chatting"
  | "group_meetings"
  | "relaxing"
  | "dating";
export type TableSpecialFeature =
  | "window_side"
  | "quiet_corner"
  | "privacy"
  | "nice_view"
  | "natural_light"
  | "balcony"
  | "air_conditioning"
  | "covered_seating";

export const TABLE_TYPES: readonly TableType[] = [
  "standard",
  "sofa",
  "bar",
  "communal",
];
export const TABLE_LOCATION_TYPES: readonly TableLocationType[] = [
  "indoor",
  "outdoor",
  "semi_outdoor",
];
export const TABLE_PURPOSES: readonly TablePurpose[] = [
  "studying",
  "working",
  "chatting",
  "group_meetings",
  "relaxing",
  "dating",
];
export const TABLE_SPECIAL_FEATURES: readonly TableSpecialFeature[] = [
  "window_side",
  "quiet_corner",
  "privacy",
  "nice_view",
  "natural_light",
  "balcony",
  "air_conditioning",
  "covered_seating",
];

export interface CafeTable {
  id: string;
  cafe_id: string;
  seat_number: string;
  seat_type: string;
  capacity: number;
  created_at: string;
  table_shape: TableShape | null;
  table_size: TableSize | null;
  laptop_friendly: boolean | null;
  has_power_outlet: boolean | null;
  suitable_for: string[] | null;
  table_type: TableType | null;
  location_type: TableLocationType | null;
  purposes: TablePurpose[] | null;
  special_features: TableSpecialFeature[] | null;
  occupancy_status: OccupancyStatus;
  status_updated_at: string | null;
  is_active: boolean;
}

export interface CafeTableDetails {
  seat_number: string;
  seat_type: string;
  capacity: number;
  table_shape: TableShape | null;
  table_size: TableSize | null;
  laptop_friendly: boolean | null;
  has_power_outlet: boolean | null;
  suitable_for: string[] | null;
  table_type: TableType;
  location_type: TableLocationType;
  purposes: TablePurpose[];
  special_features: TableSpecialFeature[];
}

export type CreateCafeTableInput = Pick<
  CafeTableDetails,
  "seat_number" | "capacity" | "table_type" | "location_type"
> &
  Partial<
    Pick<
      CafeTableDetails,
      | "seat_type"
      | "table_shape"
      | "table_size"
      | "laptop_friendly"
      | "has_power_outlet"
      | "suitable_for"
      | "purposes"
      | "special_features"
    >
  >;

export type EditCafeTableInput = Partial<
  Omit<
    CafeTableDetails,
    "table_type" | "location_type" | "purposes" | "special_features"
  >
> & {
  table_type?: TableType | null;
  location_type?: TableLocationType | null;
  purposes?: TablePurpose[] | null;
  special_features?: TableSpecialFeature[] | null;
};

export interface ApprovedCafeBranch {
  cafe_id: string;
  cafe_name: string;
  cafe_address: string;
  latitude: number | null;
  longitude: number | null;
}

export class SeatManagementError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "AUTH_REQUIRED"
      | "DATABASE_ERROR"
      | "NOT_APPROVED"
      | "NOT_FOUND_OR_UNAUTHORIZED"
      | "VALIDATION_ERROR",
  ) {
    super(message);
    this.name = "SeatManagementError";
  }
}

const occupancyStatuses: OccupancyStatus[] = [
  "unknown",
  "available",
  "occupied",
  "unavailable",
];
const tableShapes: TableShape[] = ["round", "square", "rectangular"];
const tableSizes: TableSize[] = ["small", "medium", "large"];
const tableTypes: readonly string[] = TABLE_TYPES;
const locationTypes: readonly string[] = TABLE_LOCATION_TYPES;
const tablePurposes: readonly string[] = TABLE_PURPOSES;
const specialFeatures: readonly string[] = TABLE_SPECIAL_FEATURES;
const detailFields = [
  "seat_number",
  "seat_type",
  "capacity",
  "table_shape",
  "table_size",
  "laptop_friendly",
  "has_power_outlet",
  "suitable_for",
  "table_type",
  "location_type",
  "purposes",
  "special_features",
] as const;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validationError(message: string): SeatManagementError {
  return new SeatManagementError(message, "VALIDATION_ERROR");
}

function validateUuid(value: string, field: string): void {
  if (!uuidPattern.test(value)) {
    throw validationError(`${field} must be a valid UUID.`);
  }
}

function validateText(
  value: unknown,
  field: string,
  maxLength: number,
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw validationError(`${field} is required.`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw validationError(`${field} must be at most ${maxLength} characters.`);
  }
  return normalized;
}

function validateCapacity(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw validationError("capacity must be a positive integer.");
  }
  return value;
}

function validateDetails(
  input: CreateCafeTableInput | EditCafeTableInput,
  requireAll: boolean,
): Partial<EditCafeTableInput> {
  for (const key of Object.keys(input)) {
    if (!detailFields.includes(key as (typeof detailFields)[number])) {
      throw validationError(`${key} cannot be changed.`);
    }
  }

  const details: Partial<EditCafeTableInput> = {};
  if (requireAll || "seat_number" in input) {
    details.seat_number = validateText(input.seat_number, "seat_number", 20);
  }
  if (requireAll || "seat_type" in input) {
    details.seat_type = validateText(input.seat_type, "seat_type", 50);
  }
  if (requireAll || "capacity" in input) {
    details.capacity = validateCapacity(input.capacity);
  }
  if ("table_shape" in input) {
    const shape = input.table_shape;
    if (shape !== null && !tableShapes.includes(shape as TableShape)) {
      throw validationError("table_shape must be round, square, rectangular, or null.");
    }
    details.table_shape = shape;
  }
  if ("table_size" in input) {
    const size = input.table_size;
    if (size !== null && !tableSizes.includes(size as TableSize)) {
      throw validationError("table_size must be small, medium, large, or null.");
    }
    details.table_size = size;
  }
  if ("laptop_friendly" in input) {
    if (input.laptop_friendly !== null && typeof input.laptop_friendly !== "boolean") {
      throw validationError("laptop_friendly must be a boolean or null.");
    }
    details.laptop_friendly = input.laptop_friendly;
  }
  if ("has_power_outlet" in input) {
    if (input.has_power_outlet !== null && typeof input.has_power_outlet !== "boolean") {
      throw validationError("has_power_outlet must be a boolean or null.");
    }
    details.has_power_outlet = input.has_power_outlet;
  }
  if ("suitable_for" in input) {
    if (
      input.suitable_for !== null &&
      (!Array.isArray(input.suitable_for) ||
        !input.suitable_for.every((value) => typeof value === "string"))
    ) {
      throw validationError("suitable_for must be an array of strings or null.");
    }
    details.suitable_for = input.suitable_for;
  }
  if ("table_type" in input) {
    if (
      input.table_type !== null &&
      (!input.table_type || !tableTypes.includes(input.table_type))
    ) {
      throw validationError("table_type is not supported.");
    }
    details.table_type = input.table_type;
  }
  if ("location_type" in input) {
    if (
      input.location_type !== null &&
      (!input.location_type || !locationTypes.includes(input.location_type))
    ) {
      throw validationError("location_type is not supported.");
    }
    details.location_type = input.location_type;
  }
  if ("purposes" in input) {
    if (
      (input.purposes !== null && !Array.isArray(input.purposes)) ||
      (input.purposes &&
      !input.purposes.every((value) => tablePurposes.includes(value))
      )
    ) {
      throw validationError("purposes contains an unsupported value.");
    }
    details.purposes = input.purposes ? [...new Set(input.purposes)] : null;
  }
  if ("special_features" in input) {
    if (
      (input.special_features !== null &&
        !Array.isArray(input.special_features)) ||
      (input.special_features &&
      !input.special_features.every((value) => specialFeatures.includes(value))
      )
    ) {
      throw validationError("special_features contains an unsupported value.");
    }
    details.special_features = input.special_features
      ? [...new Set(input.special_features)]
      : null;
  }

  if (!requireAll && Object.keys(details).length === 0) {
    throw validationError("At least one table field must be provided.");
  }

  return details;
}

async function getApprovedCafeIds(): Promise<string[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new SeatManagementError(
      `Could not verify the authenticated user: ${authError.message}`,
      "DATABASE_ERROR",
    );
  }
  if (!user) {
    throw new SeatManagementError("Sign in is required.", "AUTH_REQUIRED");
  }

  const { data, error } = await supabase
    .from("cafe_partners")
    .select("cafe_id")
    .eq("user_id", user.id)
    .eq("status", "approved");

  if (error) {
    throw new SeatManagementError(
      `Could not load approved café access: ${error.message}`,
      "DATABASE_ERROR",
    );
  }

  return [...new Set((data ?? []).flatMap(({ cafe_id }) => cafe_id ?? []))];
}

export async function listApprovedCafeBranches(): Promise<ApprovedCafeBranch[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    throw new SeatManagementError(
      `Could not verify the authenticated user: ${authError.message}`,
      "DATABASE_ERROR",
    );
  }
  if (!user) {
    throw new SeatManagementError("Sign in is required.", "AUTH_REQUIRED");
  }

  const { data: applications, error: applicationsError } = await supabase
    .from("cafe_partners")
    .select("cafe_id, cafe_name, cafe_address")
    .eq("user_id", user.id)
    .eq("status", "approved")
    .not("cafe_id", "is", null);
  if (applicationsError) {
    throwDatabaseError("Listing approved café branches", applicationsError.message);
  }

  const uniqueApplications = [
    ...new Map(
      (applications ?? []).map((application) => [
        application.cafe_id,
        application,
      ]),
    ).values(),
  ];
  if (uniqueApplications.length === 0) return [];

  const cafeIds = uniqueApplications.map((application) => application.cafe_id!);
  const { data: cafes, error: cafesError } = await supabaseAnon
    .from("cafes")
    .select("id, latitude, longitude")
    .in("id", cafeIds);
  if (cafesError) {
    throwDatabaseError("Loading public café coordinates", cafesError.message);
  }

  const cafesById = new Map((cafes ?? []).map((cafe) => [cafe.id, cafe]));
  return uniqueApplications.map((application) => {
    const cafe = cafesById.get(application.cafe_id!);
    return {
      cafe_id: application.cafe_id!,
      cafe_name: application.cafe_name,
      cafe_address: application.cafe_address,
      latitude: cafe?.latitude ?? null,
      longitude: cafe?.longitude ?? null,
    };
  });
}

async function requireApprovedCafe(cafeId: string): Promise<void> {
  validateUuid(cafeId, "cafe_id");
  const cafeIds = await getApprovedCafeIds();
  if (!cafeIds.includes(cafeId)) {
    throw new SeatManagementError(
      "No approved partner application was found for this café.",
      "NOT_APPROVED",
    );
  }
}

function throwDatabaseError(operation: string, message: string): never {
  throw new SeatManagementError(
    `${operation} failed: ${message}`,
    "DATABASE_ERROR",
  );
}

function throwMissingRow(operation: string): never {
  throw new SeatManagementError(
    `${operation} affected no row. The table may not exist or may not be accessible under the current permissions.`,
    "NOT_FOUND_OR_UNAUTHORIZED",
  );
}

export async function listApprovedCafeTables(
  cafeId?: string,
): Promise<CafeTable[]> {
  const cafeIds = await getApprovedCafeIds();
  if (cafeIds.length === 0) return [];
  if (cafeId) {
    validateUuid(cafeId, "cafe_id");
    if (!cafeIds.includes(cafeId)) {
      throw new SeatManagementError(
        "No approved partner application was found for this café.",
        "NOT_APPROVED",
      );
    }
  }

  const { data, error } = await supabase
    .from("seats")
    .select("*")
    .in("cafe_id", cafeId ? [cafeId] : cafeIds)
    .order("created_at", { ascending: true });

  if (error) throwDatabaseError("Listing café tables", error.message);
  return data ?? [];
}

export async function createCafeTable(
  cafeId: string,
  input: CreateCafeTableInput,
): Promise<CafeTable> {
  const [table] = await createCafeTables(cafeId, [input]);
  return table;
}

export async function createCafeTables(
  cafeId: string,
  inputs: CreateCafeTableInput[],
): Promise<CafeTable[]> {
  await requireApprovedCafe(cafeId);
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 50) {
    throw validationError("Create between 1 and 50 tables at a time.");
  }
  const details = inputs.map((input) =>
    validateDetails(
      { ...input, seat_type: input.seat_type ?? input.table_type },
      true,
    ),
  );

  const { data, error } = await supabase.rpc("create_cafe_tables", {
    p_cafe_id: cafeId,
    p_tables: details,
  });

  if (error) throwDatabaseError("Creating café tables", error.message);
  if (!Array.isArray(data) || data.length !== details.length) {
    throwMissingRow("Creating café tables");
  }
  return data as CafeTable[];
}

export async function editCafeTable(
  cafeId: string,
  tableId: string,
  input: EditCafeTableInput,
): Promise<CafeTable> {
  validateUuid(tableId, "table_id");
  await requireApprovedCafe(cafeId);
  const details = validateDetails(input, false);

  const { data, error } = await supabase
    .from("seats")
    .update(details)
    .eq("id", tableId)
    .eq("cafe_id", cafeId)
    .select("*")
    .maybeSingle();

  if (error) throwDatabaseError("Editing café table", error.message);
  if (!data) throwMissingRow("Editing café table");
  return data;
}

export async function deleteCafeTable(
  cafeId: string,
  tableId: string,
): Promise<void> {
  validateUuid(tableId, "table_id");
  await requireApprovedCafe(cafeId);

  const { data, error } = await supabase
    .from("seats")
    .delete()
    .eq("id", tableId)
    .eq("cafe_id", cafeId)
    .select("id")
    .maybeSingle();

  if (error) throwDatabaseError("Deleting café table", error.message);
  if (!data) throwMissingRow("Deleting café table");
}

export async function updateCafeTableAvailability(
  cafeId: string,
  tableId: string,
  status: OccupancyStatus,
): Promise<CafeTable> {
  validateUuid(tableId, "table_id");
  await updateCafeTablesAvailability(cafeId, [tableId], status);
  const [table] = await listApprovedCafeTables(cafeId).then((tables) =>
    tables.filter(({ id }) => id === tableId),
  );
  if (!table) throwMissingRow("Updating table availability");
  return table;
}

export async function updateCafeTablesAvailability(
  cafeId: string,
  tableIds: string[],
  status: OccupancyStatus,
): Promise<void> {
  validateUuid(cafeId, "cafe_id");
  if (!occupancyStatuses.includes(status)) {
    throw validationError(
      "occupancy_status must be unknown, available, occupied, or unavailable.",
    );
  }
  if (
    !Array.isArray(tableIds) ||
    tableIds.length < 1 ||
    tableIds.length > 100
  ) {
    throw validationError("Select between 1 and 100 tables.");
  }
  tableIds.forEach((tableId) => validateUuid(tableId, "table_id"));
  await requireApprovedCafe(cafeId);

  const { error } = await supabase.rpc("update_cafe_table_availability", {
    p_cafe_id: cafeId,
    p_seat_ids: tableIds,
    p_status: status,
  });
  if (error) {
    throwDatabaseError("Updating café table availability", error.message);
  }
}
