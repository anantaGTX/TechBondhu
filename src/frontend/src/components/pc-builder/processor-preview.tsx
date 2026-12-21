"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FocusEvent, PointerEvent } from "react";
import type { ProcessorCatalogItem } from "./pc-builder-workbench";
import styles from "./processor-preview.module.css";

type Preview = { cpu: ProcessorCatalogItem; anchor: HTMLButtonElement };
const gap = 12;
const money = new Intl.NumberFormat("en-BD");

export function useProcessorPreview() {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [active, setActive] = useState<Preview | null>(null);

  const cancel = useCallback(() => window.clearTimeout(timer.current), []);
  const dismiss = useCallback(() => {
    cancel();
    setActive(null);
  }, [cancel]);

  function leave() {
    cancel();
    timer.current = window.setTimeout(dismiss, 120);
  }

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") dismiss();
    }
    function scroll(event: Event) {
      if (event.target !== panel.current) dismiss();
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    return () => {
      cancel();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
    };
  }, [cancel, dismiss]);

  useLayoutEffect(() => {
    const box = panel.current;
    if (!active || !box) return;
    if (!active.anchor.isConnected) return dismiss();
    const rect = active.anchor.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    box.style.maxHeight = `${height - 2 * gap}px`;
    const left = rect.left - gap - box.offsetWidth;
    let x = left >= gap ? left : rect.right + gap;
    let y = rect.top + (rect.height - box.offsetHeight) / 2;
    if (x + box.offsetWidth > width - gap) {
      const above = rect.top - gap * 2;
      const below = height - rect.bottom - gap * 2;
      x = rect.left + (rect.width - box.offsetWidth) / 2;
      box.style.maxHeight = `${Math.max(above, below)}px`;
      y = above > below ? rect.top - gap - box.offsetHeight : rect.bottom + gap;
    }
    box.style.left = `${Math.max(gap, Math.min(x, width - box.offsetWidth - gap))}px`;
    box.style.top = `${Math.max(gap, Math.min(y, height - box.offsetHeight - gap))}px`;
  });

  function trigger(cpu: ProcessorCatalogItem) {
    return {
      "aria-describedby": active?.cpu.id === cpu.id ? id : undefined,
      onPointerEnter(event: PointerEvent<HTMLButtonElement>) {
        if (event.pointerType === "touch" || !window.matchMedia("(any-hover: hover)").matches) return;
        cancel();
        if (active?.cpu.id === cpu.id) return;
        setActive(null);
        const anchor = event.currentTarget;
        timer.current = window.setTimeout(() => {
          if (anchor.isConnected && anchor.matches(":hover")) setActive({ cpu, anchor });
        }, 300);
      },
      onPointerLeave: leave,
      onFocus(event: FocusEvent<HTMLButtonElement>) {
        if (!event.currentTarget.matches(":focus-visible")) return;
        cancel();
        setActive({ cpu, anchor: event.currentTarget });
      },
      onBlur: dismiss,
    };
  }

  const cpu = active?.cpu;
  const specs = cpu && [
    ["Cores / threads", [cpu.cores ?? "—", cpu.threads ?? "—"].join(" / ")],
    ["Base clock", cpu.baseClock != null && `${cpu.baseClock} GHz`],
    ["Boost clock", cpu.boostClock != null && `${cpu.boostClock} GHz`],
    ["L3 cache", cpu.cache != null && `${cpu.cache} MB`],
    ["Socket", cpu.socket],
    ["TDP", cpu.power],
    ["Memory", cpu.memory],
  ] as const;

  return {
    trigger,
    dismiss,
    panel: cpu && (
      <div ref={panel} id={id} role="tooltip" className={styles.preview}
        onPointerEnter={cancel} onPointerLeave={leave}>
        <div className={styles.head}>
          <img src={cpu.image} alt="" />
          <div>
            <strong>{cpu.name}</strong>
            <small className={cpu.offerCount ? styles.available : undefined}>
              {cpu.offerCount ? "In stock" : "Stock unconfirmed"}
            </small>
          </div>
        </div>
        <dl>
          {specs?.map(([label, value]) => value && (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <div className={styles.price}>
          <span>{cpu.offerCount} in-stock {cpu.offerCount === 1 ? "offer" : "offers"}</span>
          <strong>{cpu.price == null ? "Unavailable" : `From ৳${money.format(cpu.price)}`}</strong>
        </div>
        <small>Open full details to compare stores →</small>
      </div>
    ),
  };
}
