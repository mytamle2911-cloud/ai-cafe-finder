import type { CafeSearchFilters } from "./cafes";
import type { AvailableTableRequirements } from "./availability";
import {
  TABLE_LOCATION_TYPES,
  TABLE_PURPOSES,
  TABLE_SPECIAL_FEATURES,
  TABLE_TYPES,
  type TableLocationType,
  type TablePurpose,
  type TableShape,
  type TableSize,
  type TableSpecialFeature,
  type TableType,
} from "./seats";

type ExplicitCafeFilters = Pick<
  CafeSearchFilters,
  | "keyword"
  | "area"
  | "priceRange"
  | "hasWifi"
  | "hasPowerOutlets"
  | "isLaptopFriendly"
  | "requireAvailableTables"
>;

export type SearchIntentFilters = Partial<ExplicitCafeFilters> & {
  tableRequirements?: AvailableTableRequirements;
};

export interface SearchIntent {
  filters: SearchIntentFilters;
  nearby: {
    requested: boolean;
    radiusKm: number | null;
  };
  unsupportedRequirements: string[];
  ambiguousRequirements: string[];
}

export interface SearchIntentValidationOptions {
  knownPriceLabels?: readonly string[];
  knownSuitableForLabels?: readonly string[];
}

export type SearchIntentValidationResult =
  | { valid: true; intent: SearchIntent }
  | { valid: false; errors: string[] };

const tableShapes: TableShape[] = ["round", "square", "rectangular"];
const tableSizes: TableSize[] = ["small", "medium", "large"];

const nullableString = {
  anyOf: [{ type: "string" }, { type: "null" }],
} as const;
const nullableBoolean = {
  anyOf: [{ type: "boolean" }, { type: "null" }],
} as const;
const nullablePositiveInteger = {
  anyOf: [{ type: "integer", minimum: 1 }, { type: "null" }],
} as const;
const nullableShape = {
  anyOf: [
    { type: "string", enum: tableShapes },
    { type: "null" },
  ],
} as const;
const nullableSize = {
  anyOf: [
    { type: "string", enum: tableSizes },
    { type: "null" },
  ],
} as const;
const nullableTableType = {
  anyOf: [
    { type: "string", enum: TABLE_TYPES },
    { type: "null" },
  ],
} as const;
const nullableLocationType = {
  anyOf: [
    { type: "string", enum: TABLE_LOCATION_TYPES },
    { type: "null" },
  ],
} as const;
const nullableRadius = {
  anyOf: [{ type: "number", minimum: 0 }, { type: "null" }],
} as const;

export const SEARCH_INTENT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    filters: {
      type: "object",
      additionalProperties: false,
      properties: {
        keyword: {
          ...nullableString,
          description:
            "Từ khóa tên/địa chỉ được trích sát nghĩa từ câu hỏi; nếu không có thì null.",
        },
        area: {
          ...nullableString,
          description:
            "Tên khu vực người dùng nêu nguyên văn; không tự chuẩn hóa hoặc suy đoán.",
        },
        priceRange: {
          ...nullableString,
          description:
            "Chỉ điền nhãn giá chính xác nếu người dùng nêu đúng nhãn đó; các cách nói như 'rẻ' hoặc khoảng tiền không phải nhãn thì để null và ghi vào ambiguousRequirements.",
        },
        hasWifi: {
          ...nullableBoolean,
          description:
            "Yêu cầu Wi-Fi rõ ràng: true hoặc false; nếu không nêu/không rõ thì null.",
        },
        hasPowerOutlets: {
          ...nullableBoolean,
          description:
            "Yêu cầu ổ cắm điện rõ ràng: true hoặc false; nếu không nêu/không rõ thì null.",
        },
        isLaptopFriendly: {
          ...nullableBoolean,
          description:
            "Yêu cầu phù hợp dùng laptop rõ ràng: true hoặc false; nếu không nêu/không rõ thì null.",
        },
        requireAvailableTables: {
          ...nullableBoolean,
          description:
            "true khi người dùng yêu cầu bàn có thể đặt/đang trống ngay; nếu không nêu thì null.",
        },
        tableRequirements: {
          type: "object",
          additionalProperties: false,
          properties: {
            minimumCapacity: nullablePositiveInteger,
            laptopFriendly: nullableBoolean,
            powerOutlet: nullableBoolean,
            tableShape: nullableShape,
            tableSize: nullableSize,
            tableType: nullableTableType,
            locationType: nullableLocationType,
            suitableFor: {
              type: "array",
              items: { type: "string", minLength: 1 },
              description:
                "Các mục đích bàn được người dùng nêu nguyên văn và được lưu làm nhãn; không tự tạo nhãn. Nếu không có yêu cầu bàn nào, dùng mảng rỗng.",
            },
            purposes: {
              type: "array",
              items: { type: "string", enum: TABLE_PURPOSES },
              description:
                "Các mục đích chuẩn: studying (học bài), working (làm việc), chatting (trò chuyện), group_meetings (họp nhóm), relaxing (thư giãn), dating (hẹn hò).",
            },
            specialFeatures: {
              type: "array",
              items: { type: "string", enum: TABLE_SPECIAL_FEATURES },
              description:
                "Các tiện ích chuẩn: window_side, quiet_corner, privacy, nice_view, natural_light, balcony, air_conditioning, covered_seating.",
            },
          },
          required: [
            "minimumCapacity",
            "laptopFriendly",
            "powerOutlet",
            "tableShape",
            "tableSize",
            "tableType",
            "locationType",
            "suitableFor",
            "purposes",
            "specialFeatures",
          ],
        },
      },
      required: [
        "keyword",
        "area",
        "priceRange",
        "hasWifi",
        "hasPowerOutlets",
        "isLaptopFriendly",
        "requireAvailableTables",
        "tableRequirements",
      ],
    },
    nearby: {
      type: "object",
      additionalProperties: false,
      properties: {
        requested: {
          type: "boolean",
          description:
            "true nếu người dùng muốn tìm gần đây; tọa độ thiết bị được cung cấp riêng bởi ứng dụng, không phải AI.",
        },
        radiusKm: nullableRadius,
      },
      required: ["requested", "radiusKm"],
    },
    unsupportedRequirements: {
      type: "array",
      items: {
        type: "string",
        minLength: 1,
        description:
          "Giữ nguyên cụm yêu cầu người dùng nói nhưng hệ thống hiện chưa hỗ trợ.",
      },
    },
    ambiguousRequirements: {
      type: "array",
      items: {
        type: "string",
        minLength: 1,
        description:
          "Giữ nguyên cụm yêu cầu cần hỏi lại; không tự chọn giá trị thay người dùng.",
      },
    },
  },
  required: [
    "filters",
    "nearby",
    "unsupportedRequirements",
    "ambiguousRequirements",
  ],
} as const;

export const SEARCH_INTENT_INSTRUCTIONS = [
  "Trích xuất ý định tìm quán từ câu tiếng Việt, chỉ trả về JSON theo schema.",
  "Mọi giá trị văn bản tự do được trích xuất, gồm keyword, area, priceRange, suitableFor, unsupportedRequirements và ambiguousRequirements, phải là chuỗi con chính xác trong câu hỏi gốc khi có yêu cầu nguyên văn; không dịch, mở rộng, chuẩn hóa hoặc diễn đạt lại.",
  "Chỉ điền bộ lọc khi yêu cầu rõ ràng. Chỉ đưa vào ambiguousRequirements khi thực sự có tiêu chí mơ hồ cần hỏi lại; chỉ đưa vào unsupportedRequirements khi thực sự có tiêu chí hệ thống không hỗ trợ. Nếu không có yêu cầu tương ứng, trả về mảng rỗng.",
  "Không dùng các từ chung như 'quán', 'cafe' hoặc 'cà phê' làm keyword nếu chúng không chỉ một quán cụ thể. Không sao chép yêu cầu riêng của bàn sang bộ lọc cấp quán; ví dụ ổ điện của bàn chỉ điền tableRequirements.powerOutlet, trừ khi người dùng yêu cầu riêng ổ điện cấp quán.",
  "Không bịa tên quán, thông tin quán, nhãn giá, nhãn suitable_for hoặc tình trạng bàn.",
  "Với loại bàn, khu vực, mục đích và tiện ích, chỉ ánh xạ yêu cầu rõ ràng sang các mã chuẩn trong schema; giữ mảng rỗng và null nếu người dùng không nêu.",
  "Ánh xạ loại bàn: bàn tiêu chuẩn sang standard, sofa sang sofa, bàn bar sang bar, bàn dài/bàn chung sang communal; khu vực: trong nhà sang indoor, ngoài trời sang outdoor, bán ngoài trời sang semi_outdoor. Mục đích và tiện ích chỉ dùng mã chuẩn tương ứng trong schema, không đưa các mã này vào suitableFor.",
  "Với yêu cầu ổ cắm, ổ điện hoặc chỗ cắm sạc gắn rõ với bàn/chỗ ngồi, điền tableRequirements.powerOutlet=true; nếu người dùng yêu cầu bàn không có ổ cắm, điền false. 'Không cần ổ cắm' không phải yêu cầu lọc. Chỉ dùng hasPowerOutlets khi yêu cầu ổ cắm rõ ràng nói về quán; không chuyển yêu cầu giữa cấp bàn và cấp quán.",
  "Nhãn giá và suitable_for phải vừa là cụm người dùng nêu nguyên văn vừa khớp chính xác một nhãn trong danh sách catalog được cung cấp; nếu danh sách không được cung cấp hoặc không có khớp, không gán bộ lọc và chuyển yêu cầu vào ambiguousRequirements.",
  "Ví dụ: với 'Tìm quán Every Half', keyword là 'Every Half', ambiguousRequirements và unsupportedRequirements đều là mảng rỗng. Với 'Tìm quán giá rẻ', nếu không có ánh xạ giá đáng tin cậy, ambiguousRequirements chứa chính xác 'giá rẻ'. Với 'Tìm quán có phòng cách âm', unsupportedRequirements chứa chính xác 'phòng cách âm'.",
  "Không tạo hoặc suy đoán latitude/longitude. nearby chỉ mô tả ý định; tọa độ đến từ ứng dụng.",
].join(" ");

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function hasOnlyKeys(
  value: UnknownRecord,
  allowedKeys: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowedKeys.includes(key));
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableBoolean(value: unknown): value is boolean | null {
  return value === null || typeof value === "boolean";
}

function isNullablePositiveInteger(
  value: unknown,
): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value > 0)
  );
}

function includesLiteral(query: string, value: string): boolean {
  return query
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .includes(value.normalize("NFC").toLocaleLowerCase("vi"));
}

function findKnownLabel(
  value: string,
  knownLabels: readonly string[] | undefined,
): string | undefined {
  const normalizedValue = value.normalize("NFC").toLocaleLowerCase("vi");
  return knownLabels?.find(
    (label) =>
      label.normalize("NFC").toLocaleLowerCase("vi") === normalizedValue,
  );
}

function validateLiteral(
  query: string,
  value: string | null,
  field: string,
  errors: string[],
): void {
  if (value !== null && !includesLiteral(query, value)) {
    errors.push(`${field} must be a literal phrase from the user query.`);
  }
}

export function validateSearchIntent(
  value: unknown,
  originalQuery: string,
  options: SearchIntentValidationOptions = {},
): SearchIntentValidationResult {
  const errors: string[] = [];

  if (typeof originalQuery !== "string" || originalQuery.trim().length === 0) {
    return {
      valid: false,
      errors: ["originalQuery must be a non-empty string."],
    };
  }

  if (!isRecord(value)) {
    return { valid: false, errors: ["Intent must be a JSON object."] };
  }

  const topLevelKeys = [
    "filters",
    "nearby",
    "unsupportedRequirements",
    "ambiguousRequirements",
  ] as const;
  if (!hasOnlyKeys(value, topLevelKeys)) {
    errors.push("Intent contains unsupported fields.");
  }

  const filters = value.filters;
  const filterKeys = [
    "keyword",
    "area",
    "priceRange",
    "hasWifi",
    "hasPowerOutlets",
    "isLaptopFriendly",
    "requireAvailableTables",
    "tableRequirements",
  ] as const;
  if (!isRecord(filters)) {
    errors.push("filters must be an object.");
  } else if (!hasOnlyKeys(filters, filterKeys)) {
    errors.push("filters contains unsupported fields, including coordinates.");
  }

  const tableRequirements = isRecord(filters)
    ? filters.tableRequirements
    : undefined;
  const tableRequirementKeys = [
    "minimumCapacity",
    "laptopFriendly",
    "powerOutlet",
    "tableShape",
    "tableSize",
    "tableType",
    "locationType",
    "suitableFor",
    "purposes",
    "specialFeatures",
  ] as const;
  if (!isRecord(tableRequirements)) {
    errors.push("filters.tableRequirements must be an object.");
  } else if (!hasOnlyKeys(tableRequirements, tableRequirementKeys)) {
    errors.push("tableRequirements contains unsupported fields.");
  }

  const nearby = value.nearby;
  if (!isRecord(nearby)) {
    errors.push("nearby must be an object.");
  } else if (!hasOnlyKeys(nearby, ["requested", "radiusKm"])) {
    errors.push("nearby contains unsupported fields, including coordinates.");
  }

  const unsupportedRequirements = value.unsupportedRequirements;
  if (
    !Array.isArray(unsupportedRequirements) ||
    !unsupportedRequirements.every(
      (item) => typeof item === "string" && item.trim().length > 0,
    )
  ) {
    errors.push("unsupportedRequirements must be an array of non-empty strings.");
  }

  const ambiguousRequirements = value.ambiguousRequirements;
  if (
    !Array.isArray(ambiguousRequirements) ||
    !ambiguousRequirements.every(
      (item) => typeof item === "string" && item.trim().length > 0,
    )
  ) {
    errors.push("ambiguousRequirements must be an array of non-empty strings.");
  }

  if (isRecord(filters)) {
    for (const field of ["keyword", "area", "priceRange"] as const) {
      const fieldValue = filters[field];
      if (!isNullableString(fieldValue)) {
        errors.push(`filters.${field} must be a string or null.`);
      } else {
        validateLiteral(originalQuery, fieldValue, `filters.${field}`, errors);
        if (
          field === "priceRange" &&
          fieldValue !== null &&
          !findKnownLabel(fieldValue, options.knownPriceLabels)
        ) {
          errors.push(
            "filters.priceRange must exactly match a known café price label.",
          );
        }
      }
    }

    for (const field of [
      "hasWifi",
      "hasPowerOutlets",
      "isLaptopFriendly",
      "requireAvailableTables",
    ] as const) {
      if (!isNullableBoolean(filters[field])) {
        errors.push(`filters.${field} must be a boolean or null.`);
      }
    }
  }

  if (isRecord(tableRequirements)) {
    if (!isNullablePositiveInteger(tableRequirements.minimumCapacity)) {
      errors.push(
        "filters.tableRequirements.minimumCapacity must be a positive integer or null.",
      );
    }
    if (!isNullableBoolean(tableRequirements.laptopFriendly)) {
      errors.push(
        "filters.tableRequirements.laptopFriendly must be a boolean or null.",
      );
    }
    if (!isNullableBoolean(tableRequirements.powerOutlet)) {
      errors.push(
        "filters.tableRequirements.powerOutlet must be a boolean or null.",
      );
    }
    if (
      tableRequirements.tableShape !== null &&
      !tableShapes.includes(tableRequirements.tableShape as TableShape)
    ) {
      errors.push(
        "filters.tableRequirements.tableShape must be a supported shape or null.",
      );
    }
    if (
      tableRequirements.tableSize !== null &&
      !tableSizes.includes(tableRequirements.tableSize as TableSize)
    ) {
      errors.push(
        "filters.tableRequirements.tableSize must be a supported size or null.",
      );
    }
    if (
      tableRequirements.tableType !== null &&
      !TABLE_TYPES.includes(tableRequirements.tableType as TableType)
    ) {
      errors.push(
        "filters.tableRequirements.tableType must be supported or null.",
      );
    }
    if (
      tableRequirements.locationType !== null &&
      !TABLE_LOCATION_TYPES.includes(
        tableRequirements.locationType as TableLocationType,
      )
    ) {
      errors.push(
        "filters.tableRequirements.locationType must be supported or null.",
      );
    }
    if (
      !Array.isArray(tableRequirements.purposes) ||
      !tableRequirements.purposes.every((item) =>
        TABLE_PURPOSES.includes(item as TablePurpose),
      )
    ) {
      errors.push(
        "filters.tableRequirements.purposes must contain supported purposes.",
      );
    }
    if (
      !Array.isArray(tableRequirements.specialFeatures) ||
      !tableRequirements.specialFeatures.every((item) =>
        TABLE_SPECIAL_FEATURES.includes(item as TableSpecialFeature),
      )
    ) {
      errors.push(
        "filters.tableRequirements.specialFeatures must contain supported features.",
      );
    }
    if (
      !Array.isArray(tableRequirements.suitableFor) ||
      !tableRequirements.suitableFor.every(
        (item) => typeof item === "string" && item.trim().length > 0,
      )
    ) {
      errors.push(
        "filters.tableRequirements.suitableFor must be an array of non-empty strings.",
      );
    } else {
      for (const item of tableRequirements.suitableFor) {
        validateLiteral(
          originalQuery,
          item,
          "filters.tableRequirements.suitableFor",
          errors,
        );
        if (!findKnownLabel(item, options.knownSuitableForLabels)) {
          errors.push(
            "Each suitableFor value must exactly match a known table-purpose label.",
          );
        }
      }
    }
  }

  if (isRecord(nearby)) {
    if (typeof nearby.requested !== "boolean") {
      errors.push("nearby.requested must be a boolean.");
    }
    if (
      nearby.radiusKm !== null &&
      (typeof nearby.radiusKm !== "number" ||
        !Number.isFinite(nearby.radiusKm) ||
        nearby.radiusKm < 0)
    ) {
      errors.push("nearby.radiusKm must be a finite non-negative number or null.");
    }
    if (nearby.requested === false && nearby.radiusKm !== null) {
      errors.push("nearby.radiusKm requires nearby.requested to be true.");
    }
  }

  if (
    Array.isArray(unsupportedRequirements) &&
    unsupportedRequirements.every((item) => typeof item === "string")
  ) {
    for (const item of unsupportedRequirements) {
      validateLiteral(originalQuery, item, "unsupportedRequirements", errors);
    }
  }
  if (
    Array.isArray(ambiguousRequirements) &&
    ambiguousRequirements.every((item) => typeof item === "string")
  ) {
    for (const item of ambiguousRequirements) {
      validateLiteral(originalQuery, item, "ambiguousRequirements", errors);
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  const validFilters = filters as UnknownRecord;
  const validRequirements =
    validFilters.tableRequirements as UnknownRecord;
  const validNearby = nearby as UnknownRecord;
  const priceRange =
    typeof validFilters.priceRange === "string"
      ? findKnownLabel(validFilters.priceRange, options.knownPriceLabels)
      : undefined;
  const suitableFor = (
    validRequirements.suitableFor as string[]
  ).map((item) =>
    findKnownLabel(item, options.knownSuitableForLabels)!,
  );

  const intent: SearchIntent = {
    filters: {
      ...(validFilters.keyword !== null && {
        keyword: validFilters.keyword as string,
      }),
      ...(validFilters.area !== null && { area: validFilters.area as string }),
      ...(priceRange !== undefined && { priceRange }),
      ...(validFilters.hasWifi !== null && {
        hasWifi: validFilters.hasWifi as boolean,
      }),
      ...(validFilters.hasPowerOutlets !== null && {
        hasPowerOutlets: validFilters.hasPowerOutlets as boolean,
      }),
      ...(validFilters.isLaptopFriendly !== null && {
        isLaptopFriendly: validFilters.isLaptopFriendly as boolean,
      }),
      ...(validFilters.requireAvailableTables !== null && {
        requireAvailableTables:
          validFilters.requireAvailableTables as boolean,
      }),
      tableRequirements: {
        ...(validRequirements.minimumCapacity !== null && {
          minimumCapacity: validRequirements.minimumCapacity as number,
        }),
        ...(validRequirements.laptopFriendly !== null && {
          laptopFriendly: validRequirements.laptopFriendly as boolean,
        }),
        ...(validRequirements.powerOutlet !== null && {
          powerOutlet: validRequirements.powerOutlet as boolean,
        }),
        ...(validRequirements.tableShape !== null && {
          tableShape: validRequirements.tableShape as TableShape,
        }),
        ...(validRequirements.tableSize !== null && {
          tableSize: validRequirements.tableSize as TableSize,
        }),
        ...(validRequirements.tableType !== null && {
          tableType: validRequirements.tableType as TableType,
        }),
        ...(validRequirements.locationType !== null && {
          locationType: validRequirements.locationType as TableLocationType,
        }),
        suitableFor,
        purposes: validRequirements.purposes as TablePurpose[],
        specialFeatures:
          validRequirements.specialFeatures as TableSpecialFeature[],
      },
    },
    nearby: {
      requested: validNearby.requested as boolean,
      radiusKm: validNearby.radiusKm as number | null,
    },
    unsupportedRequirements: unsupportedRequirements as string[],
    ambiguousRequirements: ambiguousRequirements as string[],
  };

  return { valid: true, intent };
}
