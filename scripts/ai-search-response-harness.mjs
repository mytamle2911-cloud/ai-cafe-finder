import assert from "node:assert/strict";

function summarizeSearchResponse(payload) {
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? payload
      : {};

  return {
    status: typeof body.status === "string" ? body.status : "error",
    resultCount: Array.isArray(body.cafes) ? body.cafes.length : null,
    clarificationCount: Array.isArray(body.clarification)
      ? body.clarification.length
      : 0,
    hasError: typeof body.error === "string",
  };
}

function verifyResponseShapes() {
  assert.deepEqual(
    summarizeSearchResponse({
      status: "success",
      cafes: [{ id: "cafe-1" }],
    }),
    {
      status: "success",
      resultCount: 1,
      clarificationCount: 0,
      hasError: false,
    },
  );
  assert.deepEqual(
    summarizeSearchResponse({
      status: "clarification_required",
      clarification: ["Cần cung cấp vị trí."],
    }),
    {
      status: "clarification_required",
      resultCount: null,
      clarificationCount: 1,
      hasError: false,
    },
  );
  assert.deepEqual(
    summarizeSearchResponse({ error: "Request failed." }),
    {
      status: "error",
      resultCount: null,
      clarificationCount: 0,
      hasError: true,
    },
  );
}

verifyResponseShapes();
console.log("AI search response harness checks passed.");

export { summarizeSearchResponse };
