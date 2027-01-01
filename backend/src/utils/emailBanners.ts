import path from "node:path";
import fs from "node:fs";

export const EMAIL_BANNER_FILES = {
  christmas: "match-nexx-holiday-banner.jpg",
  "new-year": "match-nexx-new-year-banner.jpg",
} as const;

export type EmailBannerPreset = keyof typeof EMAIL_BANNER_FILES;

const UPLOAD_FILENAME_PATTERN = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i;

function findPublicAsset(relativePath: string): string {
  const candidates = [
    path.join(process.cwd(), "public", relativePath),
    path.join(process.cwd(), "..", "public", relativePath),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0];
}

export function resolveEmailBanner(key?: string): string | undefined {
  if (!key || key === "none") return undefined;

  if (key in EMAIL_BANNER_FILES) {
    const file = EMAIL_BANNER_FILES[key as EmailBannerPreset];
    return findPublicAsset(path.join("assets", file));
  }

  if (key.startsWith("upload:")) {
    const filename = key.slice("upload:".length);
    if (!UPLOAD_FILENAME_PATTERN.test(filename)) return undefined;
    const fullPath = path.join(process.cwd(), "public", "assets", "banners", filename);
    return fs.existsSync(fullPath) ? fullPath : undefined;
  }

  return undefined;
}
