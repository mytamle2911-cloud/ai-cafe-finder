import { SeatManagementError, type CafeTable, type OccupancyStatus, type TableShape, type TableSize } from "./seats";
import { supabase } from "./supabase";

export interface CafeAvailabilityCounts {
  total: number;
  available: number;
  occupied: number;
  unavailable: number;
  unknown: number;
}

export interface CafeAvailabilitySummary {
  cafeId: string;
  hasTableData: boolean;
  counts: CafeAvailabilityCounts;
  tables: CafeTable[];
}

export interface AvailableTableRequirements {
  minimumCapacity?: number;
  laptopFriendly?: boolean;
  powerOutlet?: boolean;
  tableShape?: TableShape;
  tableSize?: TableSize;
  suitableFor?: string[];
}

export interface AvailableCafeTablesResult {
  cafeId: string;
  hasTableData: boolean;
  availableTableCount: number;
  tables: CafeTable[];
}

const cafeIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tableShapes: TableShape[] = ["round", "square", "rectangular"];
const tableSizes: TableSize[] = ["small", "medium", "large"];
const occupancyStatuses: OccupancyStatus[] = [
  "available",
  "occupied",
  "unavailable",
  "unknown",
];

const availabilityFields =
  "id,cafe_id,seat_number,seat_type,capacity,created_at,table_shape,table_size,laptop_friendly,has_power_outlet,suitable_for,occupancy_status,status_updated_at";

function validateCafeId(cafeId: string): void {
  if (!cafeIdPattern.test(cafeId)) {
    throw new SeatManagementError(
      "cafe_id must be a valid UUID.",
      "VALIDATION_ERROR",
    );
  }
}

function validateRequirements(
  requirements: AvailableTableRequirements,
): void {
  if (
    requirements.minimumCapacity !== undefined &&
    (!Number.isInteger(requirements.minimumCapacity) ||
      requirements.minimumCapacity <= 0)
  ) {
    throw new SeatManagementError(
      "minimumCapacity must be a positive integer.",
      "VALIDATION_ERROR",
    );
  }

  if (
    requirements.laptopFriendly !== undefined &&
    typeof requirements.laptopFriendly !== "boolean"
  ) {
    throw new SeatManagementError(
      "laptopFriendly must be a boolean.",
      "VALIDATION_ERROR",
    );
  }

  if (
    requirements.powerOutlet !== undefined &&
    typeof requirements.powerOutlet !== "boolean"
  ) {
    throw new SeatManagementError(
      "powerOutlet must be a boolean.",
      "VALIDATION_ERROR",
    );
  }

  if (
    requirements.tableShape !== undefined &&
    !tableShapes.includes(requirements.tableShape)
  ) {
    throw new SeatManagementError(
      "tableShape is not supported by the database schema.",
      "VALIDATION_ERROR",
    );
  }

  if (
    requirements.tableSize !== undefined &&
    !tableSizes.includes(requirements.tableSize)
  ) {
    throw new SeatManagementError(
      "tableSize is not supported by the database schema.",
      "VALIDATION_ERROR",
    );
  }

  if (
    requirements.suitableFor !== undefined &&
    (!Array.isArray(requirements.suitableFor) ||
      !requirements.suitableFor.every(
        (value) => typeof value === "string" && value.trim().length > 0,
      ))
  ) {
    throw new SeatManagementError(
      "suitableFor must be an array of non-empty strings.",
      "VALIDATION_ERROR",
    );
  }
}

async function getCafeTables(cafeId: string): Promise<CafeTable[]> {
  validateCafeId(cafeId);

  const { data, error } = await supabase
    .from("seats")
    .select(availabilityFields)
    .eq("cafe_id", cafeId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new SeatManagementError(
      `Could not retrieve café table availability: ${error.message}`,
      "DATABASE_ERROR",
    );
  }

  return (data ?? []) as CafeTable[];
}

export async function getCafeAvailability(
  cafeId: string,
): Promise<CafeAvailabilitySummary> {
  const tables = await getCafeTables(cafeId);
  const counts: CafeAvailabilityCounts = {
    total: tables.length,
    available: 0,
    occupied: 0,
    unavailable: 0,
    unknown: 0,
  };

  for (const table of tables) {
    if (occupancyStatuses.includes(table.occupancy_status)) {
      counts[table.occupancy_status] += 1;
    }
  }

  return {
    cafeId,
    hasTableData: tables.length > 0,
    counts,
    tables,
  };
}

export async function findAvailableCafeTables(
  cafeId: string,
  requirements: AvailableTableRequirements = {},
): Promise<AvailableCafeTablesResult> {
  validateCafeId(cafeId);
  validateRequirements(requirements);

  const tables = await getCafeTables(cafeId);
  const availableTables = tables.filter(
    (table) => table.occupancy_status === "available",
  );
  const matchingTables = availableTables.filter((table) => {
    if (
      requirements.minimumCapacity !== undefined &&
      table.capacity < requirements.minimumCapacity
    ) {
      return false;
    }
    if (
      requirements.laptopFriendly === true &&
      table.laptop_friendly !== true
    ) {
      return false;
    }
    if (
      requirements.laptopFriendly === false &&
      table.laptop_friendly !== false
    ) {
      return false;
    }
    if (
      requirements.powerOutlet === true &&
      table.has_power_outlet !== true
    ) {
      return false;
    }
    if (
      requirements.powerOutlet === false &&
      table.has_power_outlet !== false
    ) {
      return false;
    }
    if (
      requirements.tableShape !== undefined &&
      table.table_shape !== requirements.tableShape
    ) {
      return false;
    }
    if (
      requirements.tableSize !== undefined &&
      table.table_size !== requirements.tableSize
    ) {
      return false;
    }
    if (
      requirements.suitableFor !== undefined &&
      !requirements.suitableFor.every((value) =>
        table.suitable_for?.includes(value),
      )
    ) {
      return false;
    }
    return true;
  });

  return {
    cafeId,
    hasTableData: tables.length > 0,
    availableTableCount: availableTables.length,
    tables: matchingTables,
  };
}
