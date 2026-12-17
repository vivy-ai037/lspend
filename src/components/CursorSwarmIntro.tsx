import { useEffect, useRef, useState } from 'react'

/**
 * Swarm-of-cursors loading intro.
 *
 * Nine cursors enter in reading order, each flying a human-like Bezier arc
 * to its region's title anchor, hesitating, clicking, and revealing the
 * region. Regions are marked with data-intro="<id>" and their anchor with
 * data-intro-anchor="<id>". While the intro runs the app root carries
 * .intro-active (see index.css) which hides unrevealed regions.
 *
 * run === 0  -> first load (auto-play unless prefers-reduced-motion)
 * run  >  0  -> REPLAY INTRO pressed (always plays)
 */

interface RegionSpec {
  id: string
  unit: string
  label: string
  /** Signed perpendicular arc offset (px) — varies per cursor. */
  arc: number
  /** Overshoot past the anchor before settling (px). */
  overshoot: number
  /** Hesitation before the click (ms). */
  hesitate: number
  /** Idle drift amplitude while hesitating (px). */
  drift: number
  /** Flight duration personality multiplier. */
  pace: number
}

const REGIONS: RegionSpec[] = [
  { id: 'rail', unit: 'U01', label: 'RAIL', arc: 46, overshoot: 5, hesitate: 160, drift: 1.6, pace: 0.92 },
  { id: 'status', unit: 'U02', label: 'SYS', arc: -38, overshoot: 4, hesitate: 210, drift: 2.2, pace: 1.0 },
  { id: 'header', unit: 'U03', label: 'HEADER', arc: 58, overshoot: 6, hesitate: 140, drift: 1.3, pace: 0.88 },
  { id: 'sec1', unit: 'U04', label: 'SEC.01', arc: -64, overshoot: 7, hesitate: 260, drift: 2.6, pace: 1.05 },
  { id: 'sec2', unit: 'U05', label: 'SEC.02', arc: 42, overshoot: 3, hesitate: 180, drift: 1.8, pace: 0.95 },
  { id: 'sec3', unit: 'U06', label: 'SEC.03', arc: -50, overshoot: 5, hesitate: 285, drift: 2.9, pace: 1.1 },
  { id: 'donut', unit: 'U07', label: 'RING', arc: 72, overshoot: 6, hesitate: 230, drift: 2.0, pace: 1.02 },
  { id: 'index', unit: 'U08', label: 'INDEX', arc: -44, overshoot: 4, hesitate: 150, drift: 1.5, pace: 0.9 },
  { id: 'archive', unit: 'U09', label: 'ARCHIVE', arc: 54, overshoot: 5, hesitate: 200, drift: 2.4, pace: 1.0 },
]

/** Irregular launch gaps (ms) so arrivals don't feel metronomic. */
const LAUNCH_GAPS = [0, 245, 205, 278, 196, 262, 228, 288, 214]

const CURSOR_SVG = `
<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M4 2 L20 12 L12.6 13.6 L15.2 21 L11.6 22.6 L9 14.6 L4 19 Z"
        fill="var(--sel-bg)" stroke="var(--sel-ink)" stroke-width="1.1" stroke-linejoin="round"/>
</svg>`
/** Tip of the arrow inside the 30px box, so the tip lands on the anchor. */
const TIP = { x: 5, y: 2.5 }

interface Point { x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function bezier(p0: Point, pc: Point, p1: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * pc.y + t * t * p1.y,
  }
}

/** Fast launch, long deceleration — like a hand flicking a mouse. */
const humanEase = (t: number) => 1 - Math.pow(1 - t, 3.4)

function edgePoint(anchor: Point, shift: number): Point {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const dists = [
    { d: anchor.x, p: { x: -48, y: clamp(anchor.y + shift, 24, vh - 24) } },
    { d: vw - anchor.x, p: { x: vw + 48, y: clamp(anchor.y - shift, 24, vh - 24) } },
    { d: anchor.y, p: { x: clamp(anchor.x + shift, 24, vw - 24), y: -48 } },
    { d: vh - anchor.y, p: { x: clamp(anchor.x - shift, 24, vw - 24), y: vh + 48 } },
  ]
  return dists.sort((a, b) => a.d - b.d)[0].p
}

interface Props {
  run: number
  onDone: () => void
}

export default function CursorSwarmIntro({ run, onDone }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(false)
  const [placed, setPlaced] = useState(0)
  const startedForRun = useRef(-1)
  const cancelRef = useRef<(() => void) | null>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    // StrictMode double-invokes effects in dev; run each intro only once.
    if (startedForRun.current === run) return
    startedForRun.current = run

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (run === 0 && reduced) {
      onDoneRef.current()
      return
    }

    let cancelled = false
    const timers: number[] = []
    const animations: Animation[] = []
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms))
    }

    const overlay = overlayRef.current
    if (!overlay) {
      onDoneRef.current()
      return
    }
    overlay.innerHTML = ''
    document
      .querySelectorAll('[data-intro].intro-revealed')
      .forEach((el) => el.classList.remove('intro-revealed', 'intro-ring-cascade'))
    setPlaced(0)
    setRunning(true)

    const revealAll = () => {
      document
        .querySelectorAll('[data-intro]')
        .forEach((el) => el.classList.add('intro-revealed'))
    }

    const finish = () => {
      if (cancelled) return
      cancelled = true
      timers.forEach((t) => clearTimeout(t))
      animations.forEach((a) => a.cancel())
      revealAll()
      overlay.innerHTML = ''
      setRunning(false)
      setPlaced(REGIONS.length)
      onDoneRef.current()
    }
    cancelRef.current = finish

    // Fail-safe: the intro must never block the app.
    later(finish, run === 0 ? 9000 : 6500)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)

    let regionTimedOut = false

    async function waitForRegion(id: string): Promise<HTMLElement | null> {
      const maxWait = regionTimedOut ? 0 : run === 0 ? 4000 : 700
      const start = performance.now()
      for (;;) {
        const el = document.querySelector<HTMLElement>(`[data-intro="${id}"]`)
        if (el) return el
        if (cancelled || performance.now() - start >= maxWait) {
          regionTimedOut = true
          return null
        }
        await sleep(90)
      }
    }

    function anchorFor(id: string, region: HTMLElement): Point {
      const anchorEl = document.querySelector<HTMLElement>(
        `[data-intro-anchor="${id}"]`,
      )
      const rect = (anchorEl ?? region).getBoundingClientRect()
      let x = rect.left
      let y = rect.top + Math.min(rect.height / 2, 14)
      if (!anchorEl && id === 'donut') {
        // No title on the donut: point at the top of the ring.
        x = rect.left + rect.width / 2
        y = rect.top + 46
      }
      // Below-fold regions: land at a sensible spot inside the viewport.
      return {
        x: clamp(x, 16, window.innerWidth - 16),
        y: clamp(y, 16, window.innerHeight - 56),
      }
    }

    function spawnGhost(region: HTMLElement, anchor: Point) {
      const rect = region.getBoundingClientRect()
      const ghost = document.createElement('div')
      ghost.className = 'intro-ghost'
      ghost.style.left = `${rect.left}px`
      ghost.style.top = `${rect.top}px`
      ghost.style.width = `${rect.width}px`
      ghost.style.height = `${Math.min(rect.height, window.innerHeight - rect.top - 8)}px`
      overlay!.appendChild(ghost)
      const target = document.createElement('div')
      target.className = 'intro-target'
      target.style.left = `${anchor.x}px`
      target.style.top = `${anchor.y}px`
      overlay!.appendChild(target)
      later(() => {
        ghost.remove()
        target.remove()
      }, 900)
    }

    function clickPulse(anchor: Point) {
      const pulse = document.createElement('div')
      pulse.className = 'intro-pulse'
      pulse.style.left = `${anchor.x}px`
      pulse.style.top = `${anchor.y}px`
      overlay!.appendChild(pulse)
      later(() => pulse.remove(), 650)
    }

    async function flyCursor(spec: RegionSpec) {
      const region = await waitForRegion(spec.id)
      if (cancelled) return
      if (!region) {
        setPlaced((n) => n + 1)
        return
      }
      const anchor = anchorFor(spec.id, region)
      const spawn = edgePoint(anchor, spec.arc * 1.6)
      const dx = anchor.x - spawn.x
      const dy = anchor.y - spawn.y
      const dist = Math.hypot(dx, dy) || 1
      const dir = { x: dx / dist, y: dy / dist }
      const perp = { x: -dir.y, y: dir.x }
      const overshootPt = {
        x: anchor.x + dir.x * spec.overshoot,
        y: anchor.y + dir.y * spec.overshoot,
      }
      const control = {
        x: (spawn.x + anchor.x) / 2 + perp.x * spec.arc,
        y: (spawn.y + anchor.y) / 2 + perp.y * spec.arc,
      }
      const flightMs = clamp(dist * 1.15, 520, 940) * spec.pace
      const settleMs = 130
      const totalMs = flightMs + settleMs + spec.hesitate

      const cursor = document.createElement('div')
      cursor.className = 'intro-cursor'
      cursor.innerHTML = `${CURSOR_SVG}<span class="intro-cursor-tag">${spec.unit} // ${spec.label}</span>`
      overlay!.appendChild(cursor)

      const at = (p: Point, opacity = 1) => ({
        transform: `translate(${p.x - TIP.x}px, ${p.y - TIP.y}px)`,
        opacity,
      })

      // Sample the Bezier arc with human speed profile.
      const frames: Keyframe[] = []
      const steps = 26
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const p = bezier(spawn, control, overshootPt, humanEase(t))
        frames.push({
          ...at(p, i === 0 ? 0 : 1),
          offset: (t * flightMs) / totalMs,
        })
      }
      // Settle back from overshoot onto the exact anchor.
      frames.push({
        ...at(anchor),
        offset: (flightMs + settleMs) / totalMs,
      })
      // Hesitation: tiny idle drift, returning exactly to the anchor.
      const driftSteps = 4
      for (let i = 1; i <= driftSteps; i++) {
        const t = i / driftSteps
        const wobble = Math.sin(t * Math.PI) * spec.drift
        const p =
          i === driftSteps
            ? anchor
            : {
                x: anchor.x + perp.x * wobble,
                y: anchor.y + perp.y * wobble * 0.6,
              }
        frames.push({
          ...at(p),
          offset: (flightMs + settleMs + t * spec.hesitate) / totalMs,
        })
      }

      // Ghost outline + diamond target flash in just before landing.
      later(() => {
        if (!cancelled) spawnGhost(region, anchor)
      }, Math.max(flightMs - 150, 0))

      const anim = cursor.animate(frames, {
        duration: totalMs,
        easing: 'linear',
        fill: 'forwards',
      })
      animations.push(anim)
      try {
        await anim.finished
      } catch {
        return // cancelled (skip / fail-safe)
      }
      if (cancelled) return

      // Click: pulse, reveal the region, donut ring cascades in.
      clickPulse(anchor)
      region.classList.add('intro-revealed')
      if (spec.id === 'donut') {
        region.classList.add('intro-ring-cascade')
        later(() => region.classList.remove('intro-ring-cascade'), 1400)
      }
      setPlaced((n) => n + 1)

      // Exit: curved ease-in toward the nearest edge, fading out.
      const exit = edgePoint(anchor, -spec.arc * 1.3)
      const exitControl = {
        x: (anchor.x + exit.x) / 2 - perp.x * spec.arc * 0.7,
        y: (anchor.y + exit.y) / 2 - perp.y * spec.arc * 0.7,
      }
      const exitFrames: Keyframe[] = []
      const exitSteps = 16
      for (let i = 0; i <= exitSteps; i++) {
        const t = i / exitSteps
        const eased = t * t * (0.6 + 0.4 * t)
        exitFrames.push({
          ...at(bezier(anchor, exitControl, exit, eased), 1 - t * t),
          offset: t,
        })
      }
      const exitAnim = cursor.animate(exitFrames, {
        duration: 420,
        easing: 'linear',
        fill: 'forwards',
      })
      animations.push(exitAnim)
      try {
        await exitAnim.finished
      } catch {
        /* cancelled */
      }
      cursor.remove()
    }

    async function sequence() {
      // Wait until the page is actually visible, then a short blank beat.
      while (document.visibilityState !== 'visible' && !cancelled) {
        await sleep(120)
      }
      await sleep(400)
      if (cancelled) return
      let launchAt = 0
      const flights: Promise<void>[] = []
      for (let i = 0; i < REGIONS.length; i++) {
        launchAt += LAUNCH_GAPS[i]
        const spec = REGIONS[i]
        const delay = launchAt
        flights.push(
          (async () => {
            await sleep(delay)
            if (!cancelled) await flyCursor(spec)
          })(),
        )
      }
      await Promise.all(flights)
      if (!cancelled) later(finish, 250)
    }

    void sequence()

    return () => {
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])

  return (
    <>
      <div ref={overlayRef} className="intro-overlay" aria-hidden="true" />
      {running && (
        <>
          <div className="intro-loading font-ledger" aria-hidden="true">
            <span className="intro-loading-diamond">◇</span>
            L.S.P.E.N.D // LOADING
            <span className="intro-loading-progress">
              SWARM {String(placed).padStart(2, '0')}/{String(REGIONS.length).padStart(2, '0')}
            </span>
          </div>
          <button
            type="button"
            className="intro-skip font-ledger"
            onClick={() => cancelRef.current?.()}
          >
            SKIP 跳過
          </button>
        </>
      )}
    </>
  )
}
