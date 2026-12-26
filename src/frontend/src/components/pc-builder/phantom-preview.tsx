"use client";

import {useEffect,useRef,useState} from "react";
import {FiLayers,FiRotateCcw,FiSun,FiSquare,FiZoomIn,FiZoomOut} from "react-icons/fi";
import type {mountPhantom} from "./phantom-scene";
import s from "./phantom.module.css";

export default function PhantomPreview(){
  const canvas=useRef<HTMLCanvasElement>(null);
  const scene=useRef<ReturnType<typeof mountPhantom> | null>(null);
  const [status,setStatus]=useState<"loading"|"ready"|"static">("loading");
  const [dark,setDark]=useState(false);
  const [lit,setLit]=useState(true);
  const [explode,setExplode]=useState(false);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    const element=canvas.current!;
    let active=true;
    function fallback(){
      scene.current?.dispose();scene.current=null;
      if(active)setStatus("static");
    }
    element.addEventListener("webglcontextlost",fallback);
    import("./phantom-scene").then(({mountPhantom})=>{
      if(!active)return;
      scene.current=mountPhantom(element);
      setStatus("ready");
    }).catch(fallback);
    return ()=>{
      active=false;
      element.removeEventListener("webglcontextlost",fallback);
      scene.current?.dispose();scene.current=null;
    };
  },[]);
  useEffect(()=>scene.current?.update(dark,lit,explode,open),[dark,lit,explode,open,status]);
  const ready=status==="ready";
  return <>
    <div className={s.viewport}>
      <div className={s.caption}>
        <div><strong>Phantom</strong><span>Generic preview · No case selected</span></div>
        {ready && <div className={s.colors}>
          <button type="button" aria-label="Arctic White" title="Arctic White" aria-pressed={!dark} onClick={()=>setDark(false)}/>
          <button type="button" aria-label="Midnight Black" title="Midnight Black" aria-pressed={dark} onClick={()=>setDark(true)}/>
        </div>}
      </div>
      <div className={s.scene}>
        {!ready && <img src="/pc-builder/phantom.webp" alt="Phantom in Arctic White" />}
        <canvas ref={canvas} tabIndex={ready?0:-1} hidden={!ready}
          aria-label="Phantom 3D case. Arrow keys rotate, plus and minus zoom, Home resets."
          onKeyDown={event=>{
            if(!event.ctrlKey&&!event.metaKey&&scene.current?.command(event.key))event.preventDefault();
          }}/>
      </div>
      <span className={s.hint}>{ready?"Drag to rotate · Scroll or pinch to zoom":status==="loading"?"Loading 3D preview…":"Static preview · 3D unavailable"}</span>
    </div>
    <div className={s.controls}>
      {ready && <>
        <button type="button" title="Exploded view" aria-label="Exploded view" aria-pressed={explode} onClick={()=>setExplode(!explode)}><FiLayers/><span>Explode</span></button>
        <button type="button" title="Remove side glass" aria-label="Remove side glass" aria-pressed={open} onClick={()=>setOpen(!open)}><FiSquare/><span>Open</span></button>
        <button type="button" title="Fan lighting" aria-label="Fan lighting" aria-pressed={lit} onClick={()=>setLit(!lit)}><FiSun/><span>Lights</span></button>
        <button type="button" title="Zoom out" aria-label="Zoom out" onClick={()=>scene.current?.command("-")}><FiZoomOut/></button>
        <button type="button" title="Zoom in" aria-label="Zoom in" onClick={()=>scene.current?.command("+")}><FiZoomIn/></button>
        <button type="button" title="Reset view" aria-label="Reset view" onClick={()=>{setOpen(false);setExplode(false);scene.current?.command("Home")}}><FiRotateCcw/></button>
      </>}
    </div>
  </>;
}
