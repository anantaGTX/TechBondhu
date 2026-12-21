'use client'

import { useRef, useEffect } from 'react'

import styles from '@/app/pc-builder/pc-builder.module.css'

const DURATION   = 10.033   // pc-reversed.webm — one full 360° rotation
const TILT_MAX   = 4        // subtle depth tilt in degrees
const EASE_SPIN  = 0.10     // lerp speed for video scrub
const EASE_TILT  = 0.07     // lerp speed for perspective tilt

const lerp  = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export default function PcBuilderHeroVisual() {
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const glowRef  = useRef<HTMLDivElement>(null)
  const hintRef  = useRef<HTMLDivElement>(null)
  const rafRef   = useRef<number>(0)

  // Video scrub state
  const isHovering  = useRef(false)
  const isDragging  = useRef(false)
  const dragStartX  = useRef(0)
  const dragStartVT = useRef(0)
  const targetVT    = useRef(0)
  const currentVT   = useRef(0)

  // Tilt + glow
  const tgt = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, gOpacity: 0 })
  const cur = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, gOpacity: 0 })

  useEffect(() => {
    const video = videoRef.current
    const frame = frameRef.current
    const glow  = glowRef.current
    const hint  = hintRef.current
    if (!video || !frame || !glow || !hint) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const getFrameCoords = (clientX: number, clientY: number) => {
      const rect = frame.getBoundingClientRect()
      return {
        nx: clamp((clientX - rect.left) / rect.width,  0, 1),
        ny: clamp((clientY - rect.top)  / rect.height, 0, 1),
        rect,
      }
    }

    // ── Enter frame ──────────────────────────────────────────────
    const onEnter = () => {
      isHovering.current = true
      video.pause()
      hint.style.opacity = '0'
      frame.style.cursor = 'grab'
    }

    // ── Move within frame ─────────────────────────────────────────
    const onMove = (e: MouseEvent) => {
      if (!isHovering.current) return
      const { nx, ny, rect } = getFrameCoords(e.clientX, e.clientY)

      if (isDragging.current) {
        // Drag: delta from drag start → spin accordingly
        const deltaX  = e.clientX - dragStartX.current
        const deltaVT = (deltaX / rect.width) * DURATION
        targetVT.current = clamp(
          (dragStartVT.current + deltaVT + DURATION) % DURATION,
          0, DURATION
        )
      } else {
        // Hover: map cursor X across frame to full rotation
        targetVT.current = nx * DURATION
      }

      // Tilt: deviation from frame centre
      tgt.current.ry = (nx - 0.5) * 2 * TILT_MAX
      tgt.current.rx = -(ny - 0.5) * 2 * TILT_MAX

      // Glow position
      tgt.current.gx      = nx * 100
      tgt.current.gy      = ny * 100
      tgt.current.gOpacity = 1
    }

    // ── Drag start ────────────────────────────────────────────────
    const onMouseDown = (e: MouseEvent) => {
      isDragging.current  = true
      dragStartX.current  = e.clientX
      dragStartVT.current = targetVT.current
      frame.style.cursor  = 'grabbing'
    }

    const onMouseUp = () => {
      isDragging.current = false
      frame.style.cursor = isHovering.current ? 'grab' : 'default'
    }

    // ── Leave frame ───────────────────────────────────────────────
    const onLeave = () => {
      isHovering.current = false
      isDragging.current = false
      frame.style.cursor = 'default'
      video.play().catch(() => {})
      hint.style.opacity = '1'
      tgt.current.rx = 0
      tgt.current.ry = 0
      tgt.current.gOpacity = 0
    }

    // ── rAF loop ──────────────────────────────────────────────────
    const tick = () => {
      if (isHovering.current) {
        currentVT.current = lerp(currentVT.current, targetVT.current, EASE_SPIN)
        if (Math.abs(video.currentTime - currentVT.current) > 0.008) {
          video.currentTime = currentVT.current
        }
      } else {
        currentVT.current = video.currentTime
        targetVT.current  = video.currentTime
      }

      const c = cur.current
      const t = tgt.current
      c.rx       = lerp(c.rx,       t.rx,       EASE_TILT)
      c.ry       = lerp(c.ry,       t.ry,       EASE_TILT)
      c.gx       = lerp(c.gx,       t.gx,       EASE_TILT)
      c.gy       = lerp(c.gy,       t.gy,       EASE_TILT)
      c.gOpacity = lerp(c.gOpacity, t.gOpacity, EASE_TILT)

      frame.style.transform =
        `perspective(1000px) rotateX(${c.rx.toFixed(3)}deg) rotateY(${c.ry.toFixed(3)}deg)`

      const mag = Math.hypot(c.rx, c.ry) / TILT_MAX
      frame.style.boxShadow = [
        `${(c.ry * 2.5).toFixed(1)}px ${(Math.abs(c.rx) * 2 + 42).toFixed(1)}px 90px rgba(0,0,0,.58)`,
        `0 0 ${(20 + mag * 26).toFixed(0)}px rgba(255,30,56,${(mag * 0.28).toFixed(3)})`,
      ].join(',')

      glow.style.opacity    = c.gOpacity.toFixed(3)
      glow.style.background =
        `radial-gradient(circle 60% at ${c.gx.toFixed(1)}% ${c.gy.toFixed(1)}%, ` +
        `rgba(255,30,56,.13) 0%, rgba(255,60,20,.04) 42%, transparent 68%)`

      rafRef.current = requestAnimationFrame(tick)
    }

    frame.addEventListener('mouseenter',  onEnter)
    frame.addEventListener('mousemove',   onMove,      { passive: true })
    frame.addEventListener('mousedown',   onMouseDown)
    frame.addEventListener('mouseleave',  onLeave)
    window.addEventListener('mouseup',    onMouseUp)
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      frame.removeEventListener('mouseenter',  onEnter)
      frame.removeEventListener('mousemove',   onMove)
      frame.removeEventListener('mousedown',   onMouseDown)
      frame.removeEventListener('mouseleave',  onLeave)
      window.removeEventListener('mouseup',    onMouseUp)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return (
    <div className={styles.visual}>
      <div className={styles.visualFrame} ref={frameRef}>
        <video
          ref={videoRef}
          className={styles.pcVideo}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-label="Interactive 360° PC — hover and drag left or right to spin"
        >
          <source src="/pc-builder/pc-reversed.webm" type="video/webm" />
        </video>

        <div className={styles.visualGlow} ref={glowRef} aria-hidden="true" />

        <div className={styles.spinHint} ref={hintRef} aria-hidden="true">
          ← DRAG TO SPIN →
        </div>

        <div className={styles.scanLabel} aria-hidden="true">
          <span>LIVE BUILD VIEW</span>
          <strong>360°</strong>
        </div>
        <span className={styles.cornerA} aria-hidden="true" />
        <span className={styles.cornerB} aria-hidden="true" />
      </div>
    </div>
  )
}

