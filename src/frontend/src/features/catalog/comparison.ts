import type { ProductSummary } from "./processors";

export type Cpu = Pick<ProductSummary, "name" | "slug" | "socket" | "ram_types" |
  "core_count" | "thread_count" | "base_clock_ghz" | "boost_clock_ghz" |
  "l3_cache_mb" | "tdp_w" | "lowest_price" | "image_url">;

export function alternatives(cpu: Cpu, candidates: Cpu[], budget: number) {
  const distance = (other: Cpu) => {
    const gap = (a: number | null, b: number | null) =>
      a && b ? Math.abs(a - b) / a : 1;
    return gap(cpu.core_count, other.core_count) + gap(cpu.thread_count, other.thread_count)
      + gap(cpu.lowest_price ?? budget, other.lowest_price);
  };
  const sameSocket = (other: Cpu) => Number(Boolean(cpu.socket && cpu.socket === other.socket));
  return candidates.filter((other) => other.slug !== cpu.slug && other.lowest_price !== null &&
    other.lowest_price > 0 && other.lowest_price <= budget)
    .sort((a,b) => sameSocket(b) - sameSocket(a) || distance(a) - distance(b)
      || a.name.localeCompare(b.name));
}

export function stockOffers<T extends {stock: string; price: number | null}>(offers: T[]) {
  return offers.filter((offer) => offer.stock === "in_stock" && (offer.price ?? 0) > 0)
    .sort((a,b) => Number(a.price) - Number(b.price));
}
