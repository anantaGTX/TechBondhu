import Link from "next/link";
import { FiChevronRight, FiCpu, FiTool } from "react-icons/fi";
import { apiRequest } from "@/lib/api/client";
import { processorPhotoResolver } from "@/features/catalog/photos";
import { ProductCatalog, type CatalogData } from "@/features/catalog/product-catalog";
import s from "@/features/catalog/catalog.module.css";

export const metadata = { title: "Processors in Bangladesh" };

type Params = Record<string, string | string[] | undefined>;

export default async function Processors({ searchParams }: { searchParams: Promise<Params> }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of [value].flat()) if (v) params.append(key, v);
  }
  params.sort();
  const query = new URLSearchParams(params);
  query.delete("view");
  let data: CatalogData | null = null;
  try {
    const [catalog, photo] = await Promise.all([
      apiRequest<CatalogData>(`/products/catalog/processors?${query}`, { cache: "no-store" }),
      processorPhotoResolver(),
    ]);
    data = { ...catalog, items: catalog.items.map(item => ({
      ...item, image_url: photo(item.slug, item.image_url),
    })) };
  } catch (error) {
    console.error("Processor catalog unavailable", error);
  }
  return <main className={s.page}>
    <header className={s.header}>
      <nav className={s.wrap} aria-label="Main">
        <Link href="/" className={s.logo}>TECHBONDHU</Link>
        <span className={s.active} aria-current="page">Processors</span>
        <Link className={s.builder} href="/pc-builder/build"><FiTool /> Build a PC</Link>
      </nav>
    </header>
    <div className={s.wrap}>
      <nav aria-label="Breadcrumb" className={s.crumb}><Link href="/">Home</Link><FiChevronRight /> PC Components <FiChevronRight /><span aria-current="page">Processors</span></nav>
      {data ? <ProductCatalog data={data} query={params.toString()} /> :
        <div className={s.empty}><FiCpu /><h2>Couldn’t load processors</h2>
          <p>Check your connection or reset the filters.</p>
          <a href="/products/pc-components/processors">Reload catalog</a></div>}
    </div>
  </main>;
}
