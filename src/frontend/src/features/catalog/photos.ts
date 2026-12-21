import { readdir } from "node:fs/promises";
import { join } from "node:path";

export async function processorPhotoResolver() {
  const previews = new Set(
    process.env.NODE_ENV === "development"
      ? await readdir(join(process.cwd(), ".processor-previews")).catch(() => [])
      : [],
  );
  return (slug: string, image: string | null) => previews.has(slug + ".webp")
    ? `/api/processor-preview?slug=${encodeURIComponent(slug)}`
    : image;
}
