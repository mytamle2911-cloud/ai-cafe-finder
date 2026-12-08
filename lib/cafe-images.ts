import type { CafeBranch } from "./cafes";

function isReleaseCafeImage(path: unknown): path is string {
  return typeof path === "string" && /^\/cafes\/demo\/[a-z0-9-]+\.webp$/.test(path);
}

export function getCafeImages(
  branch: Pick<CafeBranch, "image_url"> & Partial<Pick<CafeBranch, "image_urls">>,
): string[] {
  const gallery = branch.image_urls?.filter(isReleaseCafeImage) ?? [];
  if (gallery.length > 0) return gallery;
  return isReleaseCafeImage(branch.image_url) ? [branch.image_url] : [];
}
