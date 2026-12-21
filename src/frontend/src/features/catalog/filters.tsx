import { FiChevronDown, FiX } from "react-icons/fi";
import type { CatalogData } from "./product-catalog";
import s from "./catalog.module.css";

const labels: Record<string,string> = {
  brand: "Brand", availability: "Availability", socket: "Socket", series: "Processor series",
  cores: "Cores", threads: "Threads", memory: "Memory", cache: "L3 cache",
  min_base: "Min. base clock", min_boost: "Min. boost clock", max_tdp: "Max. TDP",
};

export function label(key: string, value: string) {
  if (key.endsWith("_price")) return (key === "min_price" ? "From " : "Up to ") + "৳" + Number(value).toLocaleString("en-US");
  if (key === "memory") return value.toUpperCase();
  if (key === "cache") return value + " MB";
  if (key === "cores" || key === "threads") return value + " " + key;
  if (key === "max_tdp") return "≤ " + value + " W";
  if (key.startsWith("min_")) return labels[key] + " " + value + " GHz";
  return value;
}

type Props = {
  data: CatalogData;
  params: URLSearchParams;
  set: (key:string, value:string, multi?:boolean) => void;
  reset: () => void;
  close?: () => void;
};

export function ProductFilters({ data, params, set, reset, close }: Props) {
  const max = data.limits.price || 0;
  const low = Number(params.get("min_price") || 0);
  const high = Number(params.get("max_price") ?? max);
  return <div className={s.filters}>
    <div className={s.filterTitle}>
      <strong>Filters</strong><button onClick={reset}>Reset all</button>
      {close && <button aria-label="Close filters" onClick={close}><FiX /></button>}
    </div>
    {max > 0 && <details open>
      <summary>Price range <FiChevronDown /></summary>
      <div className={s.slider}>
        <i style={{left: Math.min(100, low/max*100)+"%",right: Math.max(0,100-high/max*100)+"%"}} />
        {["min_price","max_price"].map((key, i) =>
          <input key={key} type="range" min="0" max={max} step="1" value={i ? high : low}
            style={{zIndex: !i && low >= max*.98 ? 2 : 1}}
            aria-label={i ? "Maximum price slider" : "Minimum price slider"}
            onChange={e=>set(key, String(i ? Math.max(low,+e.target.value) : Math.min(high,+e.target.value)))} />)}
      </div>
      <div className={s.inputs}>
        {["min_price","max_price"].map((key,i)=><label key={key}>৳
          <input type="number" aria-label={i ? "Maximum price" : "Minimum price"}
            min="0" step="1" placeholder={String(i ? max : 0)} value={params.get(key) ?? ""}
            onChange={e=>set(key, e.target.value ? String(Math.max(0,Math.floor(+e.target.value))) : "")} />
        </label>)}
      </div>
      {low > high && <small>Minimum exceeds maximum.</small>}
    </details>}
    {Object.entries(labels).map(([key,title])=>{
      const values = data.facets[key];
      if (!values) return null;
      const options = key === "availability" ? ["In stock","Out of stock"] :
        Object.keys(values).sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));
      return <details key={key} open={["brand","availability","socket"].includes(key)}>
        <summary>{title} <FiChevronDown /></summary>
        {options.map(value=><label key={value} className={s.option}>
          <input type="checkbox" checked={params.getAll(key).includes(value)}
            disabled={!values[value] && !params.getAll(key).includes(value)}
            onChange={()=>set(key,value,true)} />
          {label(key,value)} <span>{values[value] ?? 0}</span>
        </label>)}
      </details>;
    })}
    {["min_base","min_boost","max_tdp"].map(key=>{
      const maxValue = data.limits[key.split("_")[1]];
      if (!maxValue) return null;
      const power = key === "max_tdp";
      const value = params.get(key) ?? (power ? maxValue : 0);
      return <details key={key}>
        <summary>{labels[key]} <FiChevronDown /></summary>
        <output>{value} {power ? "W" : "GHz"}</output>
        <input className={s.range} aria-label={labels[key]} type="range" min={0} max={maxValue}
          step={power ? 1 : .1} value={value} onChange={e=>set(key, e.target.value)} />
      </details>;
    })}
  </div>;
}
