import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiChevronRight, FiTool } from "react-icons/fi";
import { apiRequest, ApiError } from "@/lib/api/client";
import { processorPhotoResolver } from "@/features/catalog/photos";
import { loadProcessorSummaries, type ProductSummary } from "@/features/catalog/processors";
import { stockOffers, type Cpu } from "@/features/catalog/comparison";
import ProcessorDetail from "@/features/catalog/processor-detail";
import s from "@/features/catalog/catalog.module.css";

type Props = { params: Promise<{ slug: string }> };
type Detail = Omit<ProductSummary, "lowest_price" | "offer_count" | "currency"> & {
  category_slug: string;
  max_power_w: number | null;
  specification_source_url: string | null;
};

const catalog = "/products/pc-components/processors";
const fetchCpu = cache(async (slug: string) => {
  if (!/^[a-z0-9-]+$/i.test(slug)) notFound();
  try {
    return await apiRequest<Detail>(`/products/${slug}`, { cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return null;
  }
});

export async function generateMetadata({ params }: Props) {
  const cpu = await fetchCpu((await params).slug);
  return { title: cpu ? cpu.name + " price and specifications in Bangladesh" : "Processor details" };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const detail = await fetchCpu(slug);
  if (detail && detail.category_slug !== "processors") notFound();
  const [photo, items] = await Promise.all([
    processorPhotoResolver(),
    detail ? loadProcessorSummaries().catch(() => null) : null,
  ]);
  function project(item: Detail | ProductSummary): Cpu {
    return {
      slug: item.slug, name: item.name, socket: item.socket, ram_types: item.ram_types,
      image_url: photo(item.slug, item.image_url),
      lowest_price: stockOffers(item.offers)[0]?.price ?? null,
      core_count: item.core_count, thread_count: item.thread_count, tdp_w: item.tdp_w,
      base_clock_ghz: item.base_clock_ghz, boost_clock_ghz: item.boost_clock_ghz,
      l3_cache_mb: item.l3_cache_mb,
    };
  }
  return <main className={s.page}>
    <header className={s.header}>
      <nav className={s.wrap} aria-label="Main">
        <Link href="/" className={s.logo}>TECHBONDHU</Link>
        <Link className={s.active} href={catalog}>Processors</Link>
        <Link className={s.builder} href="/pc-builder/build"><FiTool /> Build a PC</Link>
      </nav>
    </header>
    <div className={s.wrap}>
      <nav className={s.crumb} aria-label="Breadcrumb">
        <Link href="/">Home</Link><FiChevronRight /><Link href={catalog}>Processors</Link>
        <FiChevronRight /><span aria-current="page">{detail?.name ?? "Details"}</span>
      </nav>
      {detail ? <ProcessorDetail key={slug} cpu={project(detail)} offers={detail.offers}
        source={detail.specification_source_url} maxPower={detail.max_power_w}
        candidates={items?.map(project).filter(item => item.lowest_price !== null) ?? null} />
        : <div role="alert" className={s.empty}><h1>Couldn’t load this processor</h1>
          <a href={`/products/${slug}`}>Try again</a></div>}
    </div>
  </main>;
}
