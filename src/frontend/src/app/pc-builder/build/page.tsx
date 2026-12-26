import type { Metadata } from "next";
import { processorPhotoResolver } from "@/features/catalog/photos";

import {
  PcBuilderWorkbench,
  type ProcessorCatalogItem,
} from "@/components/pc-builder/pc-builder-workbench";
import { loadProcessorSummaries } from "@/features/catalog/processors";

export const metadata: Metadata = {
  title: "Build Workbench",
  description: "Select compatible PC components in the TechBondhu build workbench.",
};

export const dynamic = "force-dynamic";

async function loadProcessors(): Promise<ProcessorCatalogItem[]> {
  try {
    const products = await loadProcessorSummaries();
    const photo = await processorPhotoResolver();
    return products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      family: product.brand_name === "Intel" ? "Intel" : "AMD",
      image: photo(product.slug, product.image_url) ?? (
        product.brand_name === "Intel"
          ? "/pc-builder/cpu-blue.webp"
          : "/pc-builder/cpu-orange.webp"
      ),
      price: product.lowest_price,
      currency: product.currency,
      offerCount: new Set(product.offers.filter((offer) => offer.stock === "in_stock").map((offer) => offer.merchant_name)).size,
      offers: product.offers,
      socket: product.socket ?? "Socket unknown",
      power: product.tdp_w === null ? "TDP unknown" : `${product.tdp_w}W`,
      cores: product.core_count,
      threads: product.thread_count,
      baseClock: product.base_clock_ghz,
      boostClock: product.boost_clock_ghz,
      cache: product.l3_cache_mb,
      memory: product.ram_types?.map((type) => type.toUpperCase()).join(" / "),
    }));
  } catch {
    return [];
  }
}

export default async function PcBuilderWorkbenchPage({
  searchParams,
}: { searchParams: Promise<{ cpu?: string }> }) {
  const { cpu } = await searchParams;
  const processors = await loadProcessors();
  const initial = processors.find((item) => item.slug === cpu);
  return <PcBuilderWorkbench key={cpu} processors={processors} initial={initial} requested={Boolean(cpu)} />;
}
