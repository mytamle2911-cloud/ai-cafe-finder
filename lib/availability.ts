import { SeatManagementError, type CafeTable, type OccupancyStatus, type TableShape, type TableSize } from "./seats";
import { supabase } from "./supabase";

export interface CafeAvailabilityCounts {
  total: number;
  available: number;
  occupied: number;
  unavailable: number;
  unknown: number;
  notBookable: number;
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

interface CafeTableStatus {
  occupancy_status: OccupancyStatus;
}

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

  const { data, error } = await supabase.rpc(
    "get_public_cafe_availability",
    {
      p_cafe_id: cafeId,
    },
  );

  if (error) {
    throw new SeatManagementError(
      `Could not retrieve bookable café tables: ${error.message}`,
      "DATABASE_ERROR",
    );
  }

  return (data ?? []) as CafeTable[];
}

async function getCafeTableStatuses(
  cafeId: string,
): Promise<CafeTableStatus[]> {
  const { data, error } = await supabase
    .from("seats")
    .select("occupancy_status")
    .eq("cafe_id", cafeId);

  if (error) {
    throw new SeatManagementError(
      `Could not retrieve café table counts: ${error.message}`,
      "DATABASE_ERROR",
    );
  }

  return data ?? [];
}

export async function getCafeAvailability(
  cafeId: string,
): Promise<CafeAvailabilitySummary> {
  validateCafeId(cafeId);
  const [tables, tableStatuses] = await Promise.all([
    getCafeTables(cafeId),
    getCafeTableStatuses(cafeId),
  ]);
  const counts: CafeAvailabilityCounts = {
    total: tableStatuses.length,
    available: 0,
    occupied: 0,
    unavailable: 0,
    unknown: 0,
    notBookable: 0,
  };

  for (const { occupancy_status: status } of tableStatuses) {
    if (occupancyStatuses.includes(status)) {
      counts[status] += 1;
    }
  }

  counts.available = tables.length;
  counts.notBookable = Math.max(
    0,
    counts.total -
      counts.available -
      counts.occupied -
      counts.unavailable -
      counts.unknown,
  );

  return {
    cafeId,
    hasTableData: tableStatuses.length > 0,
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
  const tableStatuses = await getCafeTableStatuses(cafeId);
  const matchingTables = tables.filter((table) => {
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
    hasTableData: tableStatuses.length > 0,
    availableTableCount: tables.length,
    tables: matchingTables,
  };
}
