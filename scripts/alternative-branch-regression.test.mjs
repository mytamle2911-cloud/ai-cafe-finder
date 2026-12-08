import assert from "node:assert/strict";
import test from "node:test";
import { findAlternativeCafes } from "../lib/alternative-cafes.ts";

const current = { id: "current", brand_slug: "every-half" };
const matchingBranch = {
  id: "matching",
  brand_slug: "every-half",
  name: "matching branch",
};
const emptyBranch = {
  id: "empty",
  brand_slug: "every-half",
  name: "empty branch",
};
const unrelatedBranch = {
  id: "unrelated",
  brand_slug: "other-brand",
  name: "unrelated branch",
};
const requirements = { minimumCapacity: 2, laptopFriendly: true };

test("returns only same-brand alternatives with matching tables", async () => {
  const result = await findAlternativeCafes(
    [current, matchingBranch, emptyBranch, unrelatedBranch],
    current,
    requirements,
    async (branchId) => ({
      tables: branchId === matchingBranch.id ? ["table-1", "table-2"] : [],
    }),
  );

  assert.deepEqual(
    result.alternatives.map(({ branch, matchingTableCount }) => ({
      branch,
      matchingTableCount,
    })),
    [{ branch: matchingBranch, matchingTableCount: 2 }],
  );
  assert.deepEqual(result.errors, []);
});

test("returns no alternatives when no branch has matching tables", async () => {
  const checkedBranchIds = [];
  const result = await findAlternativeCafes(
    [current, matchingBranch, emptyBranch],
    current,
    requirements,
    async (branchId) => {
      checkedBranchIds.push(branchId);
      return { tables: [] };
    },
  );

  assert.deepEqual(checkedBranchIds, [matchingBranch.id, emptyBranch.id]);
  assert.deepEqual(result.alternatives, []);
  assert.deepEqual(result.errors, []);
});

test("preserves table requirements for every same-brand branch check", async () => {
  const receivedRequirements = [];
  await findAlternativeCafes(
    [current, matchingBranch, emptyBranch, unrelatedBranch],
    current,
    requirements,
    async (_branchId, received) => {
      receivedRequirements.push(received);
      return { tables: [] };
    },
  );

  assert.equal(receivedRequirements.length, 2);
  assert.ok(receivedRequirements.every((received) => received === requirements));
});

test("retains matching alternatives and reports partial request failures", async () => {
  const failure = new Error("availability request failed");
  const result = await findAlternativeCafes(
    [current, matchingBranch, emptyBranch],
    current,
    requirements,
    async (branchId) => {
      if (branchId === emptyBranch.id) throw failure;
      return { tables: ["table-1"] };
    },
  );

  assert.deepEqual(
    result.alternatives.map(({ branch }) => branch.id),
    [matchingBranch.id],
  );
  assert.deepEqual(result.errors, [failure]);
});

test("does not query alternatives for a branch without a brand", async () => {
  let queried = false;
  const result = await findAlternativeCafes(
    [matchingBranch],
    { id: "independent", brand_slug: null },
    requirements,
    async () => {
      queried = true;
      return { tables: [] };
    },
  );

  assert.equal(queried, false);
  assert.deepEqual(result, { alternatives: [], errors: [] });
});
