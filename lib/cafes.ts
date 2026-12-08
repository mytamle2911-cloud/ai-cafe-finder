import {
  findAvailableCafeTables,
  type AvailableTableRequirements,
} from "./availability";
import { supabaseAnon } from "./supabase";

export type CafeAvailabilityStatus =
  | "not_checked"
  | "unknown"
  | "available"
  | "unavailable";

export interface CafeBranch {
  id: string;
  name: string;
  address: string;
  area: string | null;
  description: string | null;
  price_range: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  brand_slug: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  review_count: number | null;
  has_wifi: boolean | null;
  has_power_outlets: boolean | null;
  is_laptop_friendly: boolean | null;
}

export interface CafeDiscoveryData extends CafeBranch {
  distanceKm: number | null;
  availabilityStatus: CafeAvailabilityStatus;
  matchingBookableTableCount: number | null;
}

export interface CafeSearchFilters {
  keyword?: string;
  area?: string;
  priceRange?: string;
  hasWifi?: boolean;
  hasPowerOutlets?: boolean;
  isLaptopFriendly?: boolean;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  requireAvailableTables?: boolean;
  tableRequirements?: AvailableTableRequirements;
}

export class CafeSearchError extends Error {
  constructor(
    message: string,
    public readonly code: "DATABASE_ERROR" | "VALIDATION_ERROR",
  ) {
    super(message);
    this.name = "CafeSearchError";
  }
}

const cafeFields =
  "id,name,address,area,description,price_range,image_url,image_urls,brand_slug,latitude,longitude,rating,review_count,has_wifi,has_power_outlets,is_laptop_friendly";

const earthRadiusKm = 6371;

function isValidCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function calculateDistanceKm(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number,
): number {
  if (
    !isValidCoordinates(latitude1, longitude1) ||
    !isValidCoordinates(latitude2, longitude2)
  ) {
    throw new CafeSearchError(
      "Latitude and longitude must be valid geographic coordinates.",
      "VALIDATION_ERROR",
    );
  }

  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = toRadians(latitude2 - latitude1);
  const longitudeDifference = toRadians(longitude2 - longitude1);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(latitude1)) *
      Math.cos(toRadians(latitude2)) *
      Math.sin(longitudeDifference / 2) ** 2;
  const clampedHaversine = Math.min(1, haversine);

  return (
    earthRadiusKm *
    2 *
    Math.atan2(
      Math.sqrt(clampedHaversine),
      Math.sqrt(1 - clampedHaversine),
    )
  );
}

function validateFilters(filters: CafeSearchFilters): void {
  for (const field of ["keyword", "area", "priceRange"] as const) {
    const value = filters[field];
    if (value !== undefined && typeof value !== "string") {
      throw new CafeSearchError(
        `${field} must be a string.`,
        "VALIDATION_ERROR",
      );
    }
  }

  for (const field of [
    "hasWifi",
    "hasPowerOutlets",
    "isLaptopFriendly",
  ] as const) {
    const value = filters[field];
    if (value !== undefined && typeof value !== "boolean") {
      throw new CafeSearchError(
        `${field} must be a boolean.`,
        "VALIDATION_ERROR",
      );
    }
  }

  if (
    filters.requireAvailableTables !== undefined &&
    typeof filters.requireAvailableTables !== "boolean"
  ) {
    throw new CafeSearchError(
      "requireAvailableTables must be a boolean.",
      "VALIDATION_ERROR",
    );
  }

  if (
    filters.tableRequirements !== undefined &&
    (typeof filters.tableRequirements !== "object" ||
      filters.tableRequirements === null ||
      Array.isArray(filters.tableRequirements))
  ) {
    throw new CafeSearchError(
      "tableRequirements must be an object.",
      "VALIDATION_ERROR",
    );
  }

  const hasLatitude = filters.latitude !== undefined;
  const hasLongitude = filters.longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    throw new CafeSearchError(
      "latitude and longitude must be provided together.",
      "VALIDATION_ERROR",
    );
  }

  const latitude = filters.latitude;
  const longitude = filters.longitude;
  if (
    latitude !== undefined &&
    longitude !== undefined &&
    !isValidCoordinates(latitude, longitude)
  ) {
    throw new CafeSearchError(
      "Latitude must be between -90 and 90 and longitude between -180 and 180.",
      "VALIDATION_ERROR",
    );
  }

  if (
    filters.radiusKm !== undefined &&
    (!Number.isFinite(filters.radiusKm) || filters.radiusKm < 0)
  ) {
    throw new CafeSearchError(
      "radiusKm must be a finite non-negative number.",
      "VALIDATION_ERROR",
    );
  }

  if (filters.radiusKm !== undefined && (!hasLatitude || !hasLongitude)) {
    throw new CafeSearchError(
      "latitude and longitude are required when radiusKm is provided.",
      "VALIDATION_ERROR",
    );
  }
}

function escapeLikePattern(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

export async function searchCafes(
  filters: CafeSearchFilters = {},
): Promise<CafeDiscoveryData[]> {
  validateFilters(filters);

  let query = supabaseAnon
    .from("cafes")
    .select(cafeFields)
    .order("name", { ascending: true });

  const keyword = filters.keyword?.trim();
  if (keyword) {
    const pattern = `"%${escapeLikePattern(keyword)}%"`;
    query = query.or(`name.ilike.${pattern},address.ilike.${pattern}`);
  }

  const area = filters.area?.trim();
  if (area) query = query.eq("area", area);

  const priceRange = filters.priceRange?.trim();
  if (priceRange) query = query.eq("price_range", priceRange);

  if (filters.hasWifi !== undefined) {
    query = query.eq("has_wifi", filters.hasWifi);
  }

  if (filters.hasPowerOutlets !== undefined) {
    query = query.eq("has_power_outlets", filters.hasPowerOutlets);
  }

  if (filters.isLaptopFriendly !== undefined) {
    query = query.eq("is_laptop_friendly", filters.isLaptopFriendly);
  }

  const { data, error } = await query;

  if (error) {
    throw new CafeSearchError(
      `Could not search cafés: ${error.message}`,
      "DATABASE_ERROR",
    );
  }

  const hasOrigin =
    filters.latitude !== undefined && filters.longitude !== undefined;
  const latitude = filters.latitude;
  const longitude = filters.longitude;
  const cafes = ((data ?? []) as CafeBranch[]).map((cafe): CafeDiscoveryData => {
      const cafeLatitude = cafe.latitude;
      const cafeLongitude = cafe.longitude;
      const hasCafeCoordinates =
        cafeLatitude !== null &&
        cafeLongitude !== null &&
        isValidCoordinates(cafeLatitude, cafeLongitude);

      const distanceKm =
        latitude !== undefined &&
        longitude !== undefined &&
        hasCafeCoordinates
          ? calculateDistanceKm(
              latitude,
              longitude,
              cafeLatitude,
              cafeLongitude,
            )
          : null;

      return {
        ...cafe,
        distanceKm,
        availabilityStatus: "not_checked",
        matchingBookableTableCount: null,
      };
    });

  let candidates =
    filters.radiusKm === undefined
      ? cafes
      : cafes.filter((cafe) => {
          const radius = filters.radiusKm;
          return (
            radius !== undefined &&
            cafe.distanceKm !== null &&
            cafe.distanceKm <= radius
          );
        });

  const shouldCheckAvailability =
    filters.requireAvailableTables === true ||
    filters.tableRequirements !== undefined;
  if (shouldCheckAvailability) {
    const checkedCafes = await Promise.all(
      candidates.map(async (cafe) => {
        const availability = await findAvailableCafeTables(
          cafe.id,
          filters.tableRequirements,
        );

        if (!availability.hasTableData) {
          return {
            ...cafe,
            availabilityStatus: "unknown" as const,
            matchingBookableTableCount: null,
          };
        }

        const matchingBookableTableCount = availability.tables.length;
        return {
          ...cafe,
          availabilityStatus:
            matchingBookableTableCount > 0
              ? ("available" as const)
              : ("unavailable" as const),
          matchingBookableTableCount,
        };
      }),
    );

    candidates =
      filters.requireAvailableTables === true
        ? checkedCafes.filter(
            (cafe) =>
              cafe.availabilityStatus === "available" &&
              cafe.matchingBookableTableCount !== null &&
              cafe.matchingBookableTableCount > 0,
          )
        : checkedCafes;
  }

  if (!hasOrigin) return candidates;

  return candidates.sort((a, b) => {
    if (a.distanceKm === null) return b.distanceKm === null ? 0 : 1;
    if (b.distanceKm === null) return -1;
    return a.distanceKm - b.distanceKm || a.name.localeCompare(b.name);
  });
}
