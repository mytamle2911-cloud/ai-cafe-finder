import { NextResponse, type NextRequest } from "next/server";
import { isInvalidAccessTokenError } from "@/lib/auth-errors";
import { AiSearchError, interpretSearchQuery } from "@/lib/ai-search";
import { getInvalidIntentClarification } from "@/lib/ai-search-intent-helpers";
import {
  CafeSearchError,
  searchCafes,
  type CafeSearchFilters,
} from "@/lib/cafes";
import { SeatManagementError } from "@/lib/seats";
import { supabase } from "@/lib/supabase";

const maximumQueryLength = 500;
const rateLimitWindowMs = 60_000;
const rateLimitRequests = 10;

interface SearchRequestBody {
  query: string;
  latitude?: number;
  longitude?: number;
}

interface RateLimitEntry {
  timestamps: number[];
}

const requestsByUser = new Map<string, RateLimitEntry>();

// This limiter is per process; it resets on restart and is not shared across instances.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateRequestBody(value: unknown):
  | { valid: true; body: SearchRequestBody }
  | { valid: false; message: string } {
  if (!isRecord(value)) {
    return { valid: false, message: "Request body must be a JSON object." };
  }

  if (
    Object.keys(value).some(
      (key) => !["query", "latitude", "longitude"].includes(key),
    )
  ) {
    return { valid: false, message: "Request contains unsupported fields." };
  }

  if (typeof value.query !== "string" || value.query.trim().length === 0) {
    return { valid: false, message: "Enter a search request to continue." };
  }

  if (value.query.trim().length > maximumQueryLength) {
    return {
      valid: false,
      message: `Search request must be ${maximumQueryLength} characters or fewer.`,
    };
  }

  const hasLatitude = value.latitude !== undefined;
  const hasLongitude = value.longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    return {
      valid: false,
      message: "Latitude and longitude must be provided together.",
    };
  }

  if (
    hasLatitude &&
    hasLongitude &&
    (typeof value.latitude !== "number" ||
      typeof value.longitude !== "number" ||
      !Number.isFinite(value.latitude) ||
      !Number.isFinite(value.longitude) ||
      value.latitude < -90 ||
      value.latitude > 90 ||
      value.longitude < -180 ||
      value.longitude > 180)
  ) {
    return {
      valid: false,
      message: "Latitude or longitude is outside the valid geographic range.",
    };
  }

  const body: SearchRequestBody = { query: value.query.trim() };
  if (
    typeof value.latitude === "number" &&
    typeof value.longitude === "number"
  ) {
    body.latitude = value.latitude;
    body.longitude = value.longitude;
  }
  return { valid: true, body };
}

function isRateLimited(userId: string, now = Date.now()): boolean {
  const cutoff = now - rateLimitWindowMs;

  for (const [id, entry] of requestsByUser) {
    entry.timestamps = entry.timestamps.filter((timestamp) => timestamp > cutoff);
    if (entry.timestamps.length === 0) requestsByUser.delete(id);
  }

  const entry = requestsByUser.get(userId) ?? { timestamps: [] };
  if (entry.timestamps.length >= rateLimitRequests) {
    requestsByUser.set(userId, entry);
    return true;
  }

  entry.timestamps.push(now);
  requestsByUser.set(userId, entry);
  return false;
}

function hasTableRequirements(
  requirements: NonNullable<CafeSearchFilters["tableRequirements"]>,
): boolean {
  return (
    requirements.minimumCapacity !== undefined ||
    requirements.laptopFriendly !== undefined ||
    requirements.powerOutlet !== undefined ||
    requirements.tableShape !== undefined ||
    requirements.tableSize !== undefined ||
    requirements.tableType !== undefined ||
    requirements.locationType !== undefined ||
    (requirements.suitableFor?.length ?? 0) > 0 ||
    (requirements.purposes?.length ?? 0) > 0 ||
    (requirements.specialFeatures?.length ?? 0) > 0
  );
}

function isGenericCafeKeyword(keyword: string | undefined): boolean {
  if (!keyword) return false;
  const normalizedKeyword = keyword.trim().normalize("NFC").toLocaleLowerCase("vi");
  return ["quán", "cafe", "cà phê"].includes(normalizedKeyword);
}

const explicitAvailabilityPhrases = ["bàn trống", "còn bàn", "bàn còn trống"];

function getExplicitAvailabilityIntent(
  query: string,
): boolean | undefined {
  const normalizedQuery = query.normalize("NFC").toLocaleLowerCase("vi");
  let foundNegatedPhrase = false;

  for (const phrase of explicitAvailabilityPhrases) {
    let startIndex = normalizedQuery.indexOf(phrase);
    while (startIndex !== -1) {
      const clausePrefix = normalizedQuery
        .slice(0, startIndex)
        .split(/[,.!?;。]/u)
        .at(-1)
        ?? "";
      const isNegated =
        /(?:không|chẳng|chưa)\s+(?:(?:cần|muốn|tìm|yêu cầu|có|còn|lấy)(?:\s+|$)){0,3}$/u.test(
          clausePrefix,
        );

      if (!isNegated) return true;
      foundNegatedPhrase = true;
      startIndex = normalizedQuery.indexOf(phrase, startIndex + phrase.length);
    }
  }

  return foundNegatedPhrase ? false : undefined;
}

function removeRecognizedAvailabilityClarifications(
  requirements: string[],
  query: string,
): string[] {
  const normalizedQuery = query.normalize("NFC").toLocaleLowerCase("vi");
  const recognizedPhrases = explicitAvailabilityPhrases.filter((phrase) =>
    normalizedQuery.includes(phrase),
  );
  return requirements.filter((requirement) => {
    const normalizedRequirement = requirement
      .trim()
      .normalize("NFC")
      .toLocaleLowerCase("vi");
    return !recognizedPhrases.includes(normalizedRequirement);
  });
}

function isTableSpecificOutletRequest(
  query: string,
  requirements: NonNullable<CafeSearchFilters["tableRequirements"]>,
): boolean {
  return (
    requirements.powerOutlet !== undefined &&
    /\b(bàn|bàn trống|bàn ngồi)\b/i.test(query) &&
    /(ổ điện|ổ cắm)/i.test(query)
  );
}

function getErrorResponse(error: unknown): NextResponse {
  if (
    error instanceof CafeSearchError ||
    error instanceof SeatManagementError
  ) {
    if (error.code === "VALIDATION_ERROR") {
      return NextResponse.json(
        { error: "The search criteria are invalid." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Cafe availability is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (error instanceof AiSearchError) {
    if (
      error.code === "MISSING_CONFIGURATION" ||
      error.code === "CATALOG_ERROR"
    ) {
      return NextResponse.json(
        { error: "AI search is temporarily unavailable." },
        { status: 503 },
      );
    }

    if (error.code === "EMPTY_QUERY") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error.code === "TIMEOUT") {
      return NextResponse.json({ error: error.message }, { status: 504 });
    }

    if (error.code === "INVALID_INTENT" || error.code === "INVALID_RESPONSE") {
      return NextResponse.json(
        { error: "The search request could not be safely interpreted." },
        { status: 502 },
      );
    }

    return NextResponse.json(
      { error: "AI search is temporarily unavailable." },
      { status: 502 },
    );
  }

  return NextResponse.json(
    { error: "Cafe search is temporarily unavailable." },
    { status: 500 },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json(
      { error: "Sign in to use AI search." },
      { status: 401 },
    );
  }

  const authResult = await supabase.auth.getUser(accessToken).catch(() => null);
  if (!authResult) {
    return NextResponse.json(
      { error: "Sign-in could not be verified. Please try again." },
      { status: 503 },
    );
  }

  const { data: userData, error: authError } = authResult;
  if (authError) {
    const invalidToken = isInvalidAccessTokenError(authError);
    return NextResponse.json(
      {
        error:
          invalidToken
            ? "Your session is invalid or has expired. Please sign in again."
            : "Sign-in could not be verified. Please try again.",
      },
      { status: invalidToken ? 401 : 503 },
    );
  }
  if (!userData.user) {
    return NextResponse.json(
      { error: "Your session is invalid or has expired. Please sign in again." },
      { status: 401 },
    );
  }

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must contain valid JSON." },
      { status: 400 },
    );
  }

  const validation = validateRequestBody(requestBody);
  if (!validation.valid) {
    return NextResponse.json(
      { error: validation.message },
      { status: 400 },
    );
  }

  if (isRateLimited(userData.user.id)) {
    return NextResponse.json(
      { error: "You have reached the AI search limit. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": "60" },
      },
    );
  }

  try {
    const intent = await interpretSearchQuery(validation.body.query);
    const explicitAvailability = getExplicitAvailabilityIntent(
      validation.body.query,
    );
    const coordinatesProvided =
      validation.body.latitude !== undefined &&
      validation.body.longitude !== undefined;
    const clarifications = removeRecognizedAvailabilityClarifications(
      intent.ambiguousRequirements,
      validation.body.query,
    );

    clarifications.push(
      ...removeRecognizedAvailabilityClarifications(
        intent.unsupportedRequirements,
        validation.body.query,
      ),
    );

    if (intent.nearby.requested && !coordinatesProvided) {
      clarifications.push(
        "Bạn muốn tìm gần đây nhưng chưa cung cấp vị trí. Hãy cho phép chia sẻ vị trí hoặc nhập tọa độ.",
      );
    }

    if (clarifications.length > 0) {
      return NextResponse.json({
        status: "clarification_required",
        clarification: [...new Set(clarifications)],
      });
    }

    const tableRequirements = intent.filters.tableRequirements;
    const explicitTableRequirements =
      tableRequirements !== undefined &&
      hasTableRequirements(tableRequirements);
    const requireAvailableTables = explicitAvailability ??
      (intent.filters.requireAvailableTables === true ||
        explicitTableRequirements);

    const {
      tableRequirements: intentTableRequirements,
      keyword: intentKeyword,
      hasPowerOutlets: cafeHasPowerOutlets,
      ...cafeIntentFilters
    } = intent.filters;
    const tableSpecificOutletRequest =
      intentTableRequirements !== undefined &&
      isTableSpecificOutletRequest(
        validation.body.query,
        intentTableRequirements,
      );
    const keyword = isGenericCafeKeyword(intentKeyword)
      ? undefined
      : intentKeyword;
    const filters: CafeSearchFilters = {
      ...cafeIntentFilters,
      ...(keyword !== undefined && { keyword }),
      ...(!tableSpecificOutletRequest &&
        cafeHasPowerOutlets !== undefined && {
          hasPowerOutlets: cafeHasPowerOutlets,
        }),
      ...(explicitTableRequirements && {
        tableRequirements: intentTableRequirements,
      }),
      ...(requireAvailableTables !== undefined && {
        requireAvailableTables,
      }),
      ...(coordinatesProvided && {
        latitude: validation.body.latitude,
        longitude: validation.body.longitude,
      }),
      ...(intent.nearby.requested &&
        intent.nearby.radiusKm !== null && {
          radiusKm: intent.nearby.radiusKm,
        }),
    };

    const cafes = await searchCafes(filters);
    return NextResponse.json({
      status: cafes.length > 0 ? "success" : "no_results",
      filters,
      availability: {
        checked: requireAvailableTables,
        bookableCafeCount: requireAvailableTables ? cafes.length : null,
      },
      cafes,
      message:
        cafes.length === 0
          ? "Không tìm thấy quán phù hợp với các tiêu chí này."
          : undefined,
    });
  } catch (error) {
    if (error instanceof AiSearchError && error.code === "INVALID_INTENT") {
      return NextResponse.json({
        status: "clarification_required",
        clarification: [getInvalidIntentClarification(error.diagnostics)],
      });
    }

    return getErrorResponse(error);
  }
}
