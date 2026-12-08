import type { CafeBranch } from "./cafes";

export type CafeGroup = {
  key: string;
  title: string;
  branches: CafeBranch[];
};

function compareDistances(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

export function groupDiscoveryBranches(
  cafes: CafeBranch[],
  distanceFor: (cafe: CafeBranch) => number | null,
  radiusKm: number | null,
  selectedBranches: Readonly<Record<string, string>>,
) {
  const groups = new Map<string, { branch: CafeBranch; distanceKm: number | null }[]>();

  for (const branch of cafes) {
    const distanceKm = distanceFor(branch);
    if (radiusKm !== null && (distanceKm === null || distanceKm > radiusKm)) continue;

    const key = branch.brand_slug ? `brand:${branch.brand_slug}` : `cafe:${branch.id}`;
    const branches = groups.get(key);
    if (branches) {
      branches.push({ branch, distanceKm });
    } else {
      groups.set(key, [{ branch, distanceKm }]);
    }
  }

  return Array.from(groups, ([key, entries]) => {
    entries.sort((a, b) =>
      compareDistances(a.distanceKm, b.distanceKm) ||
      a.branch.name.localeCompare(b.branch.name, "vi") ||
      a.branch.address.localeCompare(b.branch.address, "vi") ||
      a.branch.id.localeCompare(b.branch.id),
    );
    const nearest = entries[0].branch;
    const title = nearest.brand_slug
      ? nearest.name.split(" – ")[0] || nearest.name
      : nearest.name;
    const representative =
      entries.find(({ branch }) => branch.id === selectedBranches[key]) ?? entries[0];

    return {
      group: { key, title, branches: entries.map(({ branch }) => branch) },
      ...representative,
    };
  }).sort((a, b) =>
    compareDistances(a.distanceKm, b.distanceKm) ||
    a.group.title.localeCompare(b.group.title, "vi") ||
    a.group.key.localeCompare(b.group.key),
  );
}
