import type { CafeBranch } from "./cafes";

function isReleaseCafeImage(path: unknown): path is string {
  return typeof path === "string" && /^\/cafes\/demo\/[a-z0-9-]+\.webp$/.test(path);
}

export function getCafeImages(
  branch: Pick<CafeBranch, "name" | "image_url"> &
    Partial<Pick<CafeBranch, "image_urls">>,
): string[] {
  const gallery = branch.image_urls?.filter(isReleaseCafeImage) ?? [];
  if (gallery.length > 0) return gallery;
  if (isReleaseCafeImage(branch.image_url)) return [branch.image_url];

  const legacyImages: Record<string, string> = {
    "Cott.ON Hub (Coworking and Cafe)": "/cafes/demo/cotton-hub-01.webp",
    "Hoff Specialty Coffee by BeanHop – Võ Thị Sáu":
      "/cafes/demo/hoff-vothisau-01.webp",
    "Make Room Café – Nguyễn Bỉnh Khiêm":
      "/cafes/demo/makeroom-nguyenbinhkhiem-01.webp",
    "Sipply Coffee Roastery": "/cafes/demo/sipply-roastery-01.webp",
  };

  const legacyImage = legacyImages[branch.name];
  return legacyImage ? [legacyImage] : [];
}
