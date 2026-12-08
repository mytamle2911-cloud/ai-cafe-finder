import assert from "node:assert/strict";
import test from "node:test";
import {
  getInvalidIntentClarification,
  normalizeExplicitPowerOutletIntent,
} from "../lib/ai-search-intent-helpers.ts";
import { isInvalidAccessTokenError } from "../lib/auth-errors.ts";

function makeIntent({
  tableRequirements = {},
  hasPowerOutlets,
  ambiguousRequirements = [],
  unsupportedRequirements = [],
} = {}) {
  return {
    filters: {
      ...(hasPowerOutlets !== undefined && { hasPowerOutlets }),
      tableRequirements: {
        suitableFor: [],
        purposes: [],
        specialFeatures: [],
        ...tableRequirements,
      },
    },
    nearby: { requested: false, radiusKm: null },
    ambiguousRequirements,
    unsupportedRequirements,
  };
}

function intentFromMockProviderResponse(intent) {
  const mockedResponse = {
    status: "completed",
    output: [
      {
        type: "message",
        content: [
          { type: "output_text", text: JSON.stringify(intent) },
        ],
      },
    ],
  };
  return JSON.parse(mockedResponse.output[0].content[0].text);
}

test("maps explicit table outlet phrases and preserves capacity", () => {
  const cases = [
    ["Bàn cho 2 người, có ổ cắm", "ổ cắm"],
    ["Bàn cho 2 người, có ổ điện", "ổ điện"],
    ["Bàn cho 2 người, có chỗ cắm sạc", "chỗ cắm sạc"],
    ["Ổ điện cho bàn 2 người", "Ổ điện"],
  ];

  for (const [query, ambiguousPhrase] of cases) {
    const mockProviderIntent = intentFromMockProviderResponse(
      makeIntent({
        tableRequirements: { minimumCapacity: 2 },
        ambiguousRequirements: [ambiguousPhrase],
      }),
    );
    const normalized = normalizeExplicitPowerOutletIntent(
      mockProviderIntent,
      query,
    );

    assert.equal(normalized.filters.tableRequirements.minimumCapacity, 2);
    assert.equal(normalized.filters.tableRequirements.powerOutlet, true);
    assert.equal(normalized.filters.hasPowerOutlets, undefined);
    assert.deepEqual(normalized.ambiguousRequirements, []);
  }
});

test("maps an explicit request for a table without an outlet to false", () => {
  const normalized = normalizeExplicitPowerOutletIntent(
    makeIntent({
      tableRequirements: { minimumCapacity: 2, powerOutlet: true },
      ambiguousRequirements: ["ổ cắm"],
    }),
    "Bàn cho 2 người, không có ổ cắm",
  );

  assert.equal(normalized.filters.tableRequirements.minimumCapacity, 2);
  assert.equal(normalized.filters.tableRequirements.powerOutlet, false);
  assert.deepEqual(normalized.ambiguousRequirements, []);
});

test("preserves combined outdoor, capacity, and outlet requirements", () => {
  const normalized = normalizeExplicitPowerOutletIntent(
    makeIntent({
      tableRequirements: {
        minimumCapacity: 4,
        locationType: "outdoor",
      },
      ambiguousRequirements: ["chỗ cắm sạc"],
    }),
    "Bàn ngoài trời cho 4 người, có chỗ cắm sạc",
  );

  assert.equal(normalized.filters.tableRequirements.minimumCapacity, 4);
  assert.equal(normalized.filters.tableRequirements.locationType, "outdoor");
  assert.equal(normalized.filters.tableRequirements.powerOutlet, true);
  assert.deepEqual(normalized.ambiguousRequirements, []);
});

test("does not turn a negated non-requirement into a filter", () => {
  const normalized = normalizeExplicitPowerOutletIntent(
    makeIntent({
      tableRequirements: { minimumCapacity: 2, powerOutlet: true },
      ambiguousRequirements: ["ổ cắm"],
    }),
    "Bàn cho 2 người, không cần ổ cắm",
  );

  assert.equal(normalized.filters.tableRequirements.minimumCapacity, 2);
  assert.equal(normalized.filters.tableRequirements.powerOutlet, undefined);
  assert.deepEqual(normalized.ambiguousRequirements, []);
});

test("leaves an outlet mention genuinely ambiguous without a clear subject or operator", () => {
  const ambiguousIntent = makeIntent({
    ambiguousRequirements: ["ổ cắm"],
  });
  const normalized = normalizeExplicitPowerOutletIntent(
    ambiguousIntent,
    "Ổ cắm?",
  );

  assert.deepEqual(normalized, ambiguousIntent);
  const tableMentionWithoutOperator = normalizeExplicitPowerOutletIntent(
    makeIntent({
      tableRequirements: { minimumCapacity: 2 },
      ambiguousRequirements: ["ổ cắm"],
    }),
    "Bàn cho 2 người, ổ cắm?",
  );
  assert.deepEqual(
    tableMentionWithoutOperator.ambiguousRequirements,
    ["ổ cắm"],
  );
});

test("keeps café-level outlets distinct from table-level outlets", () => {
  const cafeIntent = makeIntent({
    hasPowerOutlets: true,
    ambiguousRequirements: ["ổ cắm"],
  });
  const normalizedCafeIntent = normalizeExplicitPowerOutletIntent(
    cafeIntent,
    "Quán có ổ cắm",
  );
  assert.equal(normalizedCafeIntent.filters.hasPowerOutlets, true);
  assert.equal(
    normalizedCafeIntent.filters.tableRequirements.powerOutlet,
    undefined,
  );
  assert.deepEqual(normalizedCafeIntent.ambiguousRequirements, []);

  const combinedIntent = makeIntent({
    tableRequirements: { minimumCapacity: 2 },
    ambiguousRequirements: ["ổ cắm"],
  });
  const normalizedCombinedIntent = normalizeExplicitPowerOutletIntent(
    combinedIntent,
    "Tìm quán có bàn cho 2 người, có ổ cắm",
  );
  assert.equal(
    normalizedCombinedIntent.filters.tableRequirements.minimumCapacity,
    2,
  );
  assert.equal(
    normalizedCombinedIntent.filters.tableRequirements.powerOutlet,
    true,
  );
  assert.equal(normalizedCombinedIntent.filters.hasPowerOutlets, undefined);
});

test("asks a budget-specific clarification for an unknown price label", () => {
  assert.equal(
    getInvalidIntentClarification({
      validationFailures: [
        { field: "filters.priceRange", category: "unknown_price_label" },
      ],
    }),
    "Bạn muốn tìm quán trong khoảng giá bao nhiêu?",
  );
});

test("keeps the generic safe clarification for unrelated invalid intents", () => {
  assert.match(
    getInvalidIntentClarification({
      validationFailures: [{ field: "filters.keyword", category: "literal_grounding" }],
    }),
    /diễn đạt lại/u,
  );
});

test("classifies Supabase bad_jwt as invalid credentials, not service failure", () => {
  assert.equal(isInvalidAccessTokenError({ status: 403, code: "bad_jwt" }), true);
  assert.equal(isInvalidAccessTokenError({ status: 401, code: "other_error" }), true);
  assert.equal(isInvalidAccessTokenError({ status: 403, code: "user_banned" }), false);
  assert.equal(isInvalidAccessTokenError({ status: 503, code: "server_error" }), false);
  assert.equal(isInvalidAccessTokenError(new Error("network unavailable")), false);
});
