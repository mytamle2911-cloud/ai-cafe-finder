import { supabase } from "./supabase";

export type OccupancyStatus =
  | "unknown"
  | "available"
  | "occupied"
  | "unavailable";

export type TableShape = "round" | "square" | "rectangular";
export type TableSize = "small" | "medium" | "large";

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
  occupancy_status: OccupancyStatus;
  status_updated_at: string | null;
}

export type CafeTableDetails = Pick<
  CafeTable,
  | "seat_number"
  | "seat_type"
  | "capacity"
  | "table_shape"
  | "table_size"
  | "laptop_friendly"
  | "has_power_outlet"
  | "suitable_for"
>;

export type CreateCafeTableInput = Pick<
  CafeTableDetails,
  "seat_number" | "seat_type" | "capacity"
> &
  Partial<
    Pick<
      CafeTableDetails,
      | "table_shape"
      | "table_size"
      | "laptop_friendly"
      | "has_power_outlet"
      | "suitable_for"
    >
  >;

export type EditCafeTableInput = Partial<CafeTableDetails>;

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
const detailFields = [
  "seat_number",
  "seat_type",
  "capacity",
  "table_shape",
  "table_size",
  "laptop_friendly",
  "has_power_outlet",
  "suitable_for",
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
): Partial<CafeTableDetails> {
  for (const key of Object.keys(input)) {
    if (!detailFields.includes(key as (typeof detailFields)[number])) {
      throw validationError(`${key} cannot be changed.`);
    }
  }

  const details: Partial<CafeTableDetails> = {};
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

export async function listApprovedCafeTables(): Promise<CafeTable[]> {
  const cafeIds = await getApprovedCafeIds();
  if (cafeIds.length === 0) return [];

  const { data, error } = await supabase
    .from("seats")
    .select("*")
    .in("cafe_id", cafeIds)
    .order("created_at", { ascending: true });

  if (error) throwDatabaseError("Listing café tables", error.message);
  return data ?? [];
}

export async function createCafeTable(
  cafeId: string,
  input: CreateCafeTableInput,
): Promise<CafeTable> {
  await requireApprovedCafe(cafeId);
  const details = validateDetails(input, true);

  const { data, error } = await supabase
    .from("seats")
    .insert({ ...details, cafe_id: cafeId })
    .select("*")
    .maybeSingle();

  if (error) throwDatabaseError("Creating café table", error.message);
  if (!data) throwMissingRow("Creating café table");
  return data;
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
  if (!occupancyStatuses.includes(status)) {
    throw validationError(
      "occupancy_status must be unknown, available, occupied, or unavailable.",
    );
  }
  await requireApprovedCafe(cafeId);

  const { data, error } = await supabase
    .from("seats")
    .update({
      occupancy_status: status,
      status_updated_at: new Date().toISOString(),
    })
    .eq("id", tableId)
    .eq("cafe_id", cafeId)
    .select("*")
    .maybeSingle();

  if (error) throwDatabaseError("Updating table availability", error.message);
  if (!data) throwMissingRow("Updating table availability");
  return data;
}
