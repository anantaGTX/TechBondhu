import { apiRequest } from "@/lib/api/client";

export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  brand_name: string | null;
  image_url: string | null;
  lowest_price: number | null;
  currency: string;
  offer_count: number;
  ram_types: string[];
  socket: string | null;
  tdp_w: number | null;
  core_count: number | null;
  thread_count: number | null;
  base_clock_ghz: number | null;
  boost_clock_ghz: number | null;
  l3_cache_mb: number | null;
  offers: Array<{
    id: string;
    merchant_name: string;
    product_url: string;
    price: number;
    currency: string;
    stock: string;
    last_checked_at: string | null;
    stock_checked_at: string | null;
    stock_quantity: number | null;
  }>;
};

type ProductPage = {
  items: ProductSummary[];
  total: number;
  page_size: number;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

export async function loadProcessorSummaries(): Promise<ProductSummary[]> {
  const first = await apiRequest<ProductPage>(
    `/products?category=processors&page_size=${PAGE_SIZE}&page=1`,
  );
  const pageCount = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      apiRequest<ProductPage>(
        `/products?category=processors&page_size=${PAGE_SIZE}&page=${index + 2}`,
      ),
    ),
  );
  return [first, ...rest].flatMap((page) => page.items);
}
