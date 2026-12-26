"use client";

import Link from "next/link";
import { useState } from "react";
import { FiArrowUpRight, FiCpu, FiPlus, FiRepeat } from "react-icons/fi";
import { alternatives, stockOffers, type Cpu } from "./comparison";
import type { ProductSummary } from "./processors";
import s from "./processor-detail.module.css";

const price = (amount: number | null) => amount && amount > 0 ? "৳" + amount.toLocaleString("en-US") : "Unavailable";
const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
}) : "Unknown";
const specs = [
  ["Socket", (c: Cpu) => c.socket],
  ["Cores", (c: Cpu) => c.core_count],
  ["Threads", (c: Cpu) => c.thread_count],
  ["Base clock", (c: Cpu) => c.base_clock_ghz && c.base_clock_ghz + " GHz"],
  ["Boost clock", (c: Cpu) => c.boost_clock_ghz && c.boost_clock_ghz + " GHz"],
  ["L3 cache", (c: Cpu) => c.l3_cache_mb && c.l3_cache_mb + " MB"],
  ["Memory", (c: Cpu) => c.ram_types.join(" / ").toUpperCase() || null],
  ["TDP", (c: Cpu) => c.tdp_w && c.tdp_w + " W"],
] as const;

function Photo({ cpu }: { cpu: Cpu }) {
  const [failed, setFailed] = useState(false);
  return <div className={s.photo}>{cpu.image_url && !failed
    ? <img src={cpu.image_url} alt={cpu.name} onError={() => setFailed(true)} />
    : <FiCpu aria-label="Processor photo unavailable" />}</div>;
}

type Props = {
  cpu: Cpu;
  offers: ProductSummary["offers"];
  source: string | null;
  maxPower: number | null;
  candidates: Cpu[] | null;
};

export default function ProcessorDetail({ cpu, offers, source, maxPower, candidates }: Props) {
  const [limit, setLimit] = useState(cpu.lowest_price?.toString() ?? "");
  const [choice, setChoice] = useState("");
  const matches = alternatives(cpu, candidates ?? [], Number(limit));
  const other = matches.find(item => item.slug === choice) ?? matches[0];
  const available = stockOffers(offers);
  const best = available[0];
  const stores = new Set(available.map(item => item.merchant_name)).size;
  const difference = other && cpu.lowest_price && other.lowest_price
    ? cpu.lowest_price - other.lowest_price : null;
  const rows = [...available, ...offers.filter(offer => !available.includes(offer))];
  return <div className={s.detail}>
    <section className={s.hero}>
      <Photo cpu={cpu} />
      <div className={s.summary}>
        <div className={s.kicker}>{cpu.socket ?? "Desktop"} · Processor</div>
        <h1>{cpu.name}</h1>
        <div className={s.stats}>
          {specs.filter(([key]) => ["Cores","Threads","Boost clock","TDP"].includes(key)).map(([key, read]) =>
            <div key={key}><strong>{read(cpu) ?? "—"}</strong><small>{key}</small></div>)}
        </div>
        {best ? <>
          <div className={s.line}><strong className={s.money}>{price(best.price)}</strong>
            <span className={s.green}>In stock at {stores} {stores === 1 ? "store" : "stores"}</span></div>
          <small>Lowest listing at {best.merchant_name} · Price checked {date(best.last_checked_at)}</small>
        </> : <strong>No confirmed in-stock price</strong>}
        <div className={s.actions}>
          {best && <a href={best.product_url} target="_blank" rel="noreferrer"
            aria-label={`Buy Now at ${best.merchant_name} for ${price(best.price)} (opens in a new tab)`}>
            Buy Now <FiArrowUpRight />
          </a>}
          <Link href={`/pc-builder/build?cpu=${cpu.slug}`}><FiPlus /> Add to build</Link>
        </div>
      </div>
      <aside className={s.compare}>
        <h2><FiRepeat /> Within your budget</h2>
        <label>Maximum price (৳)
          <input type="number" min="0" inputMode="numeric" placeholder="Enter a budget" value={limit}
            onChange={e => { setLimit(e.target.value); setChoice(""); }} />
        </label>
        {other ? <>
          <select aria-label="Compare with another processor" value={other.slug} onChange={e => setChoice(e.target.value)}>
            {matches.map(item => <option key={item.slug} value={item.slug}>{item.name} · {price(item.lowest_price)}</option>)}
          </select>
          <Link href={`/products/${other.slug}`} className={s.pick}>
            <Photo key={other.slug} cpu={other} />
            <div><strong>{other.name}</strong><small>{price(other.lowest_price)}
              {difference !== null && (difference === 0 ? " · Same price" : " · " + price(Math.abs(difference)) + (difference > 0 ? " less" : " more"))}</small></div>
            <FiArrowUpRight />
          </Link>
          <small>{!cpu.socket || !other.socket ? "Socket unknown. Check motherboard support." :
            cpu.socket !== other.socket ? "Different socket. You’ll need a matching motherboard." :
            "Same socket. Check motherboard and BIOS support."}
            {cpu.ram_types.length > 0 && other.ram_types.length > 0 && !cpu.ram_types.some(type => other.ram_types.includes(type)) && " Requires different memory."}</small>
        </> : <p>{!candidates ? "Comparison unavailable. Reload to retry." :
          !limit ? "Enter your budget to compare in-stock processors." :
          "No other confirmed in-stock processors within this budget. Try a higher limit."}</p>}
      </aside>
    </section>
    <div className={s.columns}>
      <section className={s.panel} id="specs">
        <h2>Specifications</h2>
        <table>
          <thead><tr><th scope="col">Processor</th><th scope="col">{cpu.name}</th>{other && <th scope="col">{other.name}</th>}</tr></thead>
          <tbody>
            <tr><th scope="row">Lowest price</th><td>{price(cpu.lowest_price)}</td>{other && <td>{price(other.lowest_price)}</td>}</tr>
            {specs.map(([key,read]) => <tr key={key}><th scope="row">{key}</th>
              <td>{read(cpu) ?? "—"}</td>{other && <td>{read(other) ?? "—"}</td>}</tr>)}
          </tbody>
        </table>
        {maxPower != null && <p>{cpu.name} maximum power · {maxPower} W</p>}
        {source && <a className={s.jump} href={source} target="_blank" rel="noreferrer">Manufacturer specs <FiArrowUpRight /></a>}
      </section>
      <section className={s.panel} id="stores">
        <h2>Store prices <span>{offers.length}</span></h2>
        <small>In-stock offers first, lowest price first. Confirm the final price at the store.</small>
        {!rows.length && <p>No store listings available.</p>}
        {rows.map(offer => {
          const buy = available.includes(offer);
          return <div className={s.offer} key={offer.id}>
            <div><strong>{offer.merchant_name}</strong><small>Price checked {date(offer.last_checked_at)}</small></div>
            <div><span className={offer.stock === "in_stock" ? s.green : offer.stock === "out_of_stock" ? s.red : s.gold}>
              {offer.stock === "in_stock" ? (offer.stock_quantity ? offer.stock_quantity + " in stock" : "In stock")
                : offer.stock === "out_of_stock" ? "Out of stock" : offer.stock === "preorder" ? "Preorder" : "Unverified"}
            </span><small>Stock checked {date(offer.stock_checked_at)}</small></div>
            <strong>{price(offer.price)}</strong>
            <a href={offer.product_url} target="_blank" rel="noreferrer" aria-label={`${buy ? "Buy from" : "View listing at"} ${offer.merchant_name}`}>
              {buy ? "Buy" : "View"} <FiArrowUpRight /></a>
          </div>;
        })}
      </section>
    </div>
  </div>;
}
