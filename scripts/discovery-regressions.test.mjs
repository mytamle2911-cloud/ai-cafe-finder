import assert from "node:assert/strict";
import test from "node:test";
import { groupDiscoveryBranches } from "../lib/discovery-groups.ts";

const everyHalf = {
  id: "ph-am",
  brand_slug: "every-half",
  name: "Every Half – Phạm Ngọc Thạch",
  distanceKm: 1.5,
};
const littleCam = {
  id: "minh-khai",
  brand_slug: "little-cam",
  name: "Little Cam – Nguyễn Thị Minh Khai",
  distanceKm: 1.2,
};
const oHo = {
  id: "dien-bien-phu",
  brand_slug: "o-ho",
  name: "Ờ Hơ – Điện Biên Phủ",
  distanceKm: 0.579,
};
const otherLittleCam = {
  id: "van-troi",
  brand_slug: "little-cam",
  name: "Little Cam – Nguyễn Văn Trỗi",
  distanceKm: 2,
};
const unpinned = {
  id: "tu-xuong",
  brand_slug: "comfy",
  name: "Comfy – Tú Xương",
  distanceKm: null,
};
const distanceFor = (cafe) => cafe.distanceKm;
const results = [everyHalf, littleCam, oHo, otherLittleCam, unpinned];

test("nearby cards follow numeric distance of the closest eligible branch", () => {
  const cards = groupDiscoveryBranches(results, distanceFor, 5, {});
  assert.deepEqual(cards.map(({ branch }) => branch.id), [
    oHo.id, littleCam.id, everyHalf.id,
  ]);
  assert.deepEqual(cards.map(({ distanceKm }) => distanceKm), [0.579, 1.2, 1.5]);
});

test("changing a displayed branch reorders its card by the displayed distance", () => {
  const cards = groupDiscoveryBranches(results, distanceFor, 5, {
    "brand:little-cam": otherLittleCam.id,
  });
  assert.deepEqual(cards.map(({ branch }) => branch.id), [
    oHo.id, everyHalf.id, otherLittleCam.id,
  ]);
  assert.equal(cards[2].distanceKm, 2);
  assert.deepEqual(cards[2].group.branches, [littleCam, otherLittleCam]);
});

test("a selected branch excluded by availability or radius cannot represent a group", () => {
  const selection = { "brand:little-cam": otherLittleCam.id };
  const filtered = results.filter(({ id }) => id !== otherLittleCam.id);
  for (const [eligible, radius] of [[filtered, 5], [results, 1.5]]) {
    const cards = groupDiscoveryBranches(eligible, distanceFor, radius, selection);
    assert.deepEqual(cards[1].group.branches, [littleCam]);
    assert.equal(cards[1].branch, littleCam);
  }
});

test("unpinned branches have null distances and remain visible outside radius mode", () => {
  const cards = groupDiscoveryBranches(results, distanceFor, null, {});
  assert.equal(cards.at(-1).branch, unpinned);
  assert.equal(cards.at(-1).distanceKm, null);
  const withoutLocation = groupDiscoveryBranches(results, () => null, null, {});
  assert.deepEqual(withoutLocation.map(({ group }) => group.title), [
    "Comfy", "Every Half", "Little Cam", "Ờ Hơ",
  ]);
});
