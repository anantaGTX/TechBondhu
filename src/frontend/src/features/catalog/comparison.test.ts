import { describe, expect, it } from "vitest";
import { alternatives, stockOffers, type Cpu } from "./comparison";

const cpu: Cpu = {
  slug: "original", name: "Original", lowest_price: 17000, socket: "AM5",
  core_count: 6, thread_count: 12, base_clock_ghz: 3.8, boost_clock_ghz: 5.1,
  tdp_w: 65, l3_cache_mb: 32, ram_types: ["ddr5"], image_url: null,
};

describe("processor alternatives", () => {
  it("includes the budget boundary and excludes the selected model and unpriced CPUs", () => {
    const match = { ...cpu, slug: "match" };
    expect(alternatives(cpu, [cpu, match, { ...cpu, slug: "higher", lowest_price: 17001 },
      { ...cpu, slug: "unknown", lowest_price: null }], 17000)).toEqual([match]);
    expect(alternatives(cpu, [match], 0)).toEqual([]);
  });

  it("prefers matching sockets, then similar core and thread counts and prices", () => {
    const different = { ...cpu, slug: "other", socket: "AM4" };
    const fewer = { ...cpu, slug: "fewer", core_count: 4, thread_count: 8 };
    const similar = { ...cpu, slug: "similar", lowest_price: 16500 };
    expect(alternatives(cpu, [different, fewer, similar], 17000)).toEqual([similar, fewer, different]);
  });
});

describe("store offers", () => {
  it("returns only priced, verified offers in ascending price order", () => {
    const low = { stock: "in_stock", price: 9000 };
    const high = { stock: "in_stock", price: 11000 };
    expect(stockOffers([high, { stock: "unknown", price: 5000 }, low,
      { stock: "out_of_stock", price: 2000 }, { stock: "in_stock", price: null },
      { stock: "in_stock", price: 0 }])).toEqual([low, high]);
    expect(stockOffers([])).toEqual([]);
  });
});
