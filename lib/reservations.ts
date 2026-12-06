import { supabase, supabaseAnon } from "./supabase";

export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "cancelled"
  | "rejected"
  | "expired";

export interface Reservation {
  id: string;
  seat_id: string;
  customer_id: string;
  customer_display_name: string;
  party_size: number;
  estimated_arrival_at: string;
  status: ReservationStatus;
  expires_at: string;
  checked_in_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CafeReservation {
  reservation_id: string;
  seat_id: string;
  seat_number: string;
  customer_display_name: string;
  party_size: number;
  estimated_arrival_at: string;
  status: ReservationStatus;
  expires_at: string;
  checked_in_at: string | null;
  created_at: string;
}

export interface CustomerReservationDetails extends Reservation {
  cafe_name: string | null;
  cafe_address: string | null;
  seat_number: string | null;
}

export class ReservationServiceError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "VALIDATION_ERROR"
      | "RPC_ERROR"
      | "DATABASE_ERROR"
      | "EMPTY_RESPONSE",
  ) {
    super(message);
    this.name = "ReservationServiceError";
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateUuid(value: string, field: string): void {
  if (!uuidPattern.test(value)) {
    throw new ReservationServiceError(
      `${field} must be a valid UUID.`,
      "VALIDATION_ERROR",
    );
  }
}

function validatePartySize(partySize: number): void {
  if (!Number.isInteger(partySize) || partySize <= 0) {
    throw new ReservationServiceError(
      "party_size must be a positive integer.",
      "VALIDATION_ERROR",
    );
  }
}

function validateEstimatedArrival(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    throw new ReservationServiceError(
      "estimated_arrival_at must be a valid date and time.",
      "VALIDATION_ERROR",
    );
  }
  return new Date(timestamp).toISOString();
}

function throwRpcError(operation: string, message: string): never {
  throw new ReservationServiceError(
    `${operation} failed: ${message}`,
    "RPC_ERROR",
  );
}

function requireRecord<T>(data: unknown, operation: string): T {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ReservationServiceError(
      `${operation} returned no reservation.`,
      "EMPTY_RESPONSE",
    );
  }
  return data as T;
}

function requireStatus(data: unknown, operation: string): ReservationStatus {
  const statuses: ReservationStatus[] = [
    "pending",
    "confirmed",
    "checked_in",
    "completed",
    "cancelled",
    "rejected",
    "expired",
  ];

  if (typeof data !== "string" || !statuses.includes(data as ReservationStatus)) {
    throw new ReservationServiceError(
      `${operation} returned an invalid reservation status.`,
      "EMPTY_RESPONSE",
    );
  }
  return data as ReservationStatus;
}

export async function requestReservation(
  seatId: string,
  partySize: number,
  estimatedArrivalAt: string,
): Promise<Reservation> {
  validateUuid(seatId, "seat_id");
  validatePartySize(partySize);
  const arrivalAt = validateEstimatedArrival(estimatedArrivalAt);

  const { data, error } = await supabase.rpc("request_reservation", {
    p_seat_id: seatId,
    p_party_size: partySize,
    p_estimated_arrival_at: arrivalAt,
  });

  if (error) throwRpcError("Requesting reservation", error.message);
  return requireRecord<Reservation>(data, "Requesting reservation");
}

export async function listMyReservations(): Promise<Reservation[]> {
  const { data, error } = await supabase.rpc("list_my_reservations");

  if (error) throwRpcError("Listing customer reservations", error.message);
  if (!Array.isArray(data)) {
    throw new ReservationServiceError(
      "Listing customer reservations returned an invalid response.",
      "EMPTY_RESPONSE",
    );
  }
  return data as Reservation[];
}

export async function listMyReservationsWithDetails(): Promise<
  CustomerReservationDetails[]
> {
  const reservations = await listMyReservations();
  if (reservations.length === 0) return [];

  const seatIds = [...new Set(reservations.map(({ seat_id }) => seat_id))];
  const { data: seats, error: seatsError } = await supabase
    .from("seats")
    .select("id, cafe_id, seat_number")
    .in("id", seatIds);

  if (seatsError) {
    throw new ReservationServiceError(
      `Loading reservation table details failed: ${seatsError.message}`,
      "DATABASE_ERROR",
    );
  }

  const validSeats = (seats ?? []).filter(
    (
      seat,
    ): seat is { id: string; cafe_id: string; seat_number: string } =>
      typeof seat.id === "string" &&
      typeof seat.cafe_id === "string" &&
      typeof seat.seat_number === "string",
  );
  const seatById = new Map(
    validSeats.map((seat) => [
      seat.id,
      {
        cafeId: seat.cafe_id,
        seatNumber: seat.seat_number,
      },
    ]),
  );
  const cafeIds = [...new Set([...seatById.values()].map(({ cafeId }) => cafeId))];
  const { data: cafes, error: cafesError } = cafeIds.length
    ? await supabaseAnon
        .from("cafes")
        .select("id, name, address")
        .in("id", cafeIds)
    : { data: [], error: null };

  if (cafesError) {
    throw new ReservationServiceError(
      `Loading reservation café details failed: ${cafesError.message}`,
      "DATABASE_ERROR",
    );
  }

  const validCafes = (cafes ?? []).filter(
    (cafe): cafe is { id: string; name: string; address: string } =>
      typeof cafe.id === "string" &&
      typeof cafe.name === "string" &&
      typeof cafe.address === "string",
  );
  const cafeById = new Map(
    validCafes.map((cafe) => [
      cafe.id,
      { name: cafe.name, address: cafe.address },
    ]),
  );

  return reservations.map((reservation) => {
    const seat = seatById.get(reservation.seat_id);
    const cafe = seat ? cafeById.get(seat.cafeId) : undefined;
    return {
      ...reservation,
      cafe_name: cafe?.name ?? null,
      cafe_address: cafe?.address ?? null,
      seat_number: seat?.seatNumber ?? null,
    };
  });
}

export async function cancelMyReservation(
  reservationId: string,
): Promise<Reservation> {
  validateUuid(reservationId, "reservation_id");

  const { data, error } = await supabase.rpc("cancel_my_reservation", {
    p_reservation_id: reservationId,
  });

  if (error) throwRpcError("Cancelling reservation", error.message);
  return requireRecord<Reservation>(data, "Cancelling reservation");
}

export async function listCafeReservations(
  cafeId: string,
): Promise<CafeReservation[]> {
  validateUuid(cafeId, "cafe_id");

  const { data, error } = await supabase.rpc("list_cafe_reservations", {
    p_cafe_id: cafeId,
  });

  if (error) throwRpcError("Listing café reservations", error.message);
  if (!Array.isArray(data)) {
    throw new ReservationServiceError(
      "Listing café reservations returned an invalid response.",
      "EMPTY_RESPONSE",
    );
  }
  return data as CafeReservation[];
}

async function setPartnerReservationStatus(
  reservationId: string,
  nextStatus: "confirmed" | "rejected" | "checked_in",
): Promise<ReservationStatus> {
  validateUuid(reservationId, "reservation_id");

  const { data, error } = await supabase.rpc("set_reservation_status", {
    p_reservation_id: reservationId,
    p_next_status: nextStatus,
  });

  if (error) {
    throwRpcError(`Setting reservation status to ${nextStatus}`, error.message);
  }
  return requireStatus(data, "Updating reservation status");
}

export function confirmReservation(
  reservationId: string,
): Promise<ReservationStatus> {
  return setPartnerReservationStatus(reservationId, "confirmed");
}

export function rejectReservation(
  reservationId: string,
): Promise<ReservationStatus> {
  return setPartnerReservationStatus(reservationId, "rejected");
}

export function checkInReservation(
  reservationId: string,
): Promise<ReservationStatus> {
  return setPartnerReservationStatus(reservationId, "checked_in");
}

export async function completeReservation(
  reservationId: string,
): Promise<ReservationStatus> {
  validateUuid(reservationId, "reservation_id");

  const { data, error } = await supabase.rpc("complete_reservation", {
    p_reservation_id: reservationId,
  });

  if (error) throwRpcError("Completing reservation", error.message);
  return requireStatus(data, "Completing reservation");
}
