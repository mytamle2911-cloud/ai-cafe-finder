import type { AvailableTableRequirements } from "./availability";

interface Branch {
  id: string;
  brand_slug: string | null;
}

interface AvailableTablesResult {
  tables: readonly unknown[];
}

export interface AlternativeCafe<BranchType extends Branch> {
  branch: BranchType;
  matchingTableCount: number;
}

export interface AlternativeCafeResults<BranchType extends Branch> {
  alternatives: AlternativeCafe<BranchType>[];
  errors: unknown[];
}

export async function findAlternativeCafes<BranchType extends Branch>(
  branches: readonly BranchType[],
  currentBranch: Pick<BranchType, "id" | "brand_slug">,
  requirements: AvailableTableRequirements,
  findAvailableTables: (
    branchId: string,
    requirements: AvailableTableRequirements,
  ) => Promise<AvailableTablesResult>,
): Promise<AlternativeCafeResults<BranchType>> {
  if (!currentBranch.brand_slug) {
    return { alternatives: [], errors: [] };
  }

  const sameBrandBranches = branches.filter(
    (branch) =>
      branch.brand_slug === currentBranch.brand_slug &&
      branch.id !== currentBranch.id,
  );
  const results = await Promise.allSettled(
    sameBrandBranches.map(async (branch) => {
      const result = await findAvailableTables(branch.id, requirements);
      return result.tables.length > 0
        ? {
            branch,
            matchingTableCount: result.tables.length,
          }
        : null;
    }),
  );

  return {
    alternatives: results.flatMap((result) =>
      result.status === "fulfilled" && result.value ? [result.value] : [],
    ),
    errors: results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    ),
  };
}
