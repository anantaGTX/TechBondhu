import { Skeleton } from "@/features/catalog/product-catalog";
import s from "@/features/catalog/catalog.module.css";

export default function Loading() {
  return <main className={s.page}>
    <div className={s.wrap}>
      <div className={s.heading}><h1>Processors</h1></div>
      <Skeleton />
    </div>
  </main>;
}
