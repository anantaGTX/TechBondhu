"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FiChevronLeft, FiChevronRight, FiCpu, FiGrid, FiList, FiSearch, FiSliders, FiX } from "react-icons/fi";
import { ProductFilters, label } from "./filters";
import s from "./catalog.module.css";

type Item = {
  slug:string; name:string; image_url:string|null; availability:string|null;
  socket:string|null; cores:number|null; threads:number|null; boost:number|null;
  cache:number|null; tdp:number|null; price:number|null; price_date:string|null; stores:number;
};
export type CatalogData = {
  items:Item[]; total:number;
  facets:Record<string,Record<string,number>>;
  limits:Record<string,number|null>;
};

function ProductCard({item}: {item:Item}) {
  const [failed,setFailed] = useState(false);
  const specs = [
    item.cores && item.threads ? item.cores+"C / "+item.threads+"T" : null,
    item.boost ? item.boost+" GHz boost" : null, item.socket,
  ].filter(Boolean);
  return <Link className={s.card} href={`/products/${item.slug}`} prefetch={false}>
    <div className={s.photo}>
      {item.image_url && !failed ? <img src={item.image_url} alt={item.name} loading="lazy" onError={()=>setFailed(true)} /> : <FiCpu />}
    </div>
    <div className={s.info}>
      <span className={item.stores ? s.stock : s.unavailable}>{item.availability ?? "Stock unconfirmed"}</span>
      <h2>{item.name}</h2>
      <p>{specs.join(" · ")}</p>
      <div className={s.price}>
        <strong>{item.price === null ? "Price unavailable" : "৳"+item.price.toLocaleString("en-US")}</strong>
        {item.stores > 0 && <span>{item.stores} {item.stores === 1 ? "store" : "stores"}</span>}
      </div>
      {item.price_date && <small>Price checked {new Date(item.price_date).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Dhaka"})}</small>}
    </div>
  </Link>;
}

export function Skeleton() {
  return <div className={s.grid} aria-label="Loading processors">
    {Array.from({length:6},(_,i)=><div className={s.skeleton} key={i} />)}
  </div>;
}

export function ProductCatalog({data,query}:{data:CatalogData;query:string}) {
  const router = useRouter();
  const path = usePathname();
  const [draft,setDraft] = useState(query);
  const [pending,start] = useTransition();
  const timer = useRef<number | undefined>(undefined);
  const drawer = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLElement>(null);
  const params = new URLSearchParams(draft);
  const page = Number(params.get("page") || 1);
  const pages = Math.ceil(data.total/12);
  const list = params.get("view")==="list";
  const chips = [...params.entries()].filter(([k])=>!["page","view","sort","q"].includes(k));
  const busy = pending || query !== draft;

  useEffect(()=>{
    function sync() {
      window.clearTimeout(timer.current);
      const restored = new URLSearchParams(location.search);
      restored.sort();
      setDraft(restored.toString());
    }
    window.addEventListener("popstate",sync);
    return ()=>{ window.clearTimeout(timer.current); window.removeEventListener("popstate",sync); };
  },[]);

  function navigate(next:URLSearchParams, delay=0, paginate=false) {
    window.clearTimeout(timer.current);
    next.sort();
    const value = next.toString();
    setDraft(value);
    const run = ()=>start(()=>{
      const url = value ? path+"?"+value : path;
      if (paginate) router.push(url,{scroll:false});
      else router.replace(url,{scroll:false});
    });
    if (delay) timer.current = window.setTimeout(run,delay);
    else run();
  }
  function set(key:string,value:string,multi=false) {
    const next = new URLSearchParams(draft);
    if (key!=="page" && key!=="view") next.delete("page");
    if (multi && next.getAll(key).includes(value)) next.delete(key,value);
    else if (multi) next.append(key,value);
    else if (!value) next.delete(key);
    else next.set(key,value);
    navigate(next, key==="q" || /^(min|max)_/.test(key) ? 270 : 0, key==="page");
    if (key==="page") results.current?.scrollIntoView({block:"start"});
  }
  function reset() {
    const next = new URLSearchParams();
    if(list) next.set("view","list");
    navigate(next);
  }
  const controls = {data,params,set,reset};
  return <>
    <div className={s.heading}>
      <div><h1>Processors</h1><p>Compare CPU specs and prices across Bangladesh.</p></div>
      <label className={s.search}><FiSearch />
        <input aria-label="Search processors" placeholder="Search processors…" maxLength={100}
          value={params.get("q") ?? ""} onChange={e=>set("q",e.target.value)} />
        {params.has("q") && <button aria-label="Clear search" onClick={()=>set("q","")}><FiX /></button>}
      </label>
    </div>
    <div className={s.layout}>
      <aside className={s.sidebar}><ProductFilters {...controls}/></aside>
      <dialog className={s.drawer} ref={drawer} aria-label="Processor filters">
        <ProductFilters {...controls} close={()=>drawer.current?.close()} />
        <button className={s.apply} onClick={()=>drawer.current?.close()}>Show {busy ? "results" : data.total+" results"}</button>
      </dialog>
      <section ref={results} className={s.results} aria-busy={busy}>
        <div className={s.toolbar}>
          <span aria-live="polite">{data.total} {data.total===1?"processor":"processors"}</span>
          <button className={s.mobile} onClick={()=>drawer.current?.showModal()}><FiSliders /> Filters {chips.length || ""}</button>
          <select aria-label="Sort processors" value={params.get("sort") ?? "recommended"} onChange={e=>set("sort",e.target.value)}>
            <option value="recommended">Recommended</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
            <option value="name">Name: A–Z</option>
            <option value="cores">Most cores</option>
            <option value="boost">Highest boost clock</option>
          </select>
          <div className={s.views}>
            <button aria-label="Grid view" aria-pressed={!list} onClick={()=>set("view","")}><FiGrid /></button>
            <button aria-label="List view" aria-pressed={list} onClick={()=>set("view","list")}><FiList /></button>
          </div>
        </div>
        {chips.length>0 && <div className={s.chips}>
          {chips.map(([key,value])=><button key={key+value} onClick={()=>set(key,value,true)}>{label(key,value)} <FiX /></button>)}
          <button onClick={reset}>Clear all</button>
        </div>}
        {busy ? <Skeleton/> : data.items.length ? <>
          <div className={list ? s.list : s.grid}>
            {data.items.map(item=><ProductCard key={item.slug} item={item}/>)}
          </div>
          {pages>1 && <nav className={s.pages} aria-label="Processor pages">
            <button disabled={page<=1} aria-label="Previous page" onClick={()=>set("page",String(page-1))}><FiChevronLeft /></button>
            {Array.from({length:Math.min(5,pages)},(_,i)=>Math.max(1,Math.min(page-2,pages-4))+i).map(n=>
              <button key={n} aria-current={page===n?"page":undefined} onClick={()=>set("page",String(n))}>{n}</button>)}
            <button disabled={page>=pages} aria-label="Next page" onClick={()=>set("page",String(page+1))}><FiChevronRight /></button>
          </nav>}
        </> : <div className={s.empty}><FiCpu/><h2>No matching processors</h2>
          <p>Try a different model or remove a filter.</p><button onClick={reset}>Reset search and filters</button></div>}
      </section>
    </div>
  </>;
}
