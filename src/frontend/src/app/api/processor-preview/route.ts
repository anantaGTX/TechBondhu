import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug");
  if (process.env.NODE_ENV !== "development" || !slug || !/^[a-z0-9-]+$/.test(slug)) {
    return new Response(null, { status: 404 });
  }
  try {
    const bytes = await readFile(join(process.cwd(), ".processor-previews", slug + ".webp"));
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
