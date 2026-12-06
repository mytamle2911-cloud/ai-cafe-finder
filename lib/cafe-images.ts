import type { CafeBranch } from "./cafes";

const legacyCafePhotos: Record<string, string> = {
  "Cott.ON Hub (Coworking and Cafe)": "/cafes/cotton.JPG",
  "Every Half Coffee Roasters – Tú Xương": "/cafes/everyhalf.JPG",
  "Hoff Specialty Coffee by BeanHop – Võ Thị Sáu": "/cafes/hoff.JPG",
  "Make Room Café – Nguyễn Bỉnh Khiêm": "/cafes/makeroom.JPG",
  "Sipply Coffee Roastery": "/cafes/sipply.JPG",
};

export function getCafeImages(branch: CafeBranch): string[] {
  const configuredImages =
    branch.image_urls?.filter(
      (image) => typeof image === "string" && image.trim().length > 0,
    ) ?? [];
  if (configuredImages.length > 0) return configuredImages;
  if (branch.image_url) return [branch.image_url];
  const legacyImage = legacyCafePhotos[branch.name];
  return legacyImage ? [legacyImage] : [];
}
