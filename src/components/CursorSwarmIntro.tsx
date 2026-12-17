import { useEffect, useRef, useState } from 'react'

/**
 * Swarm-of-cursors loading intro — Figma-multiplayer style.
 *
 * Nine cursors enter in reading order, each flying a human-like Bezier arc
 * (fast launch, long deceleration, slight overshoot, hesitation, faint
 * diamond trail) to its region's top-left corner. There it designs the
 * element in place like a collaborator in design software:
 *   1. drags out a frame — dashed selection box, corner handles, live
 *      dimension label ("286 × 197") following the corner;
 *   2. releases — alignment guides flash, the border draws in edge by
 *      edge with a scanline sweep, and the selection outline stays on;
 *   3. tours the sub-elements ([data-intro-step] inside the region),
 *      triggering each one: titles decode from scrambled glyphs, amounts
 *      count up, the budget gauge lights cell by cell, the donut ring is
 *      traced arc by arc with leader lines extending, INDEX / ARCHIVE
 *      rows are placed one by one, rail tabs switch on in turn.
 * Then the selection fades and the cursor exits on a curve.
 *
 * Regions: data-intro="<id>", anchor data-intro-anchor="<id>".
 * While the intro runs the app root carries .intro-active (index.css),
 * which hides unrevealed regions. Decode / count-up restore the exact
 * original text; SKIP / fail-safe reveal everything instantly.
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
  /** Overshoot past the corner before settling (px). */
  overshoot: number
  /** Hesitation before pressing down to drag the frame (ms). */
  hesitate: number
  /** Idle drift amplitude while hesitating (px). */
  drift: number
  /** Flight duration personality multiplier. */
  pace: number
}

const REGIONS: RegionSpec[] = [
  { id: 'rail', unit: 'U01', label: 'RAIL', arc: 46, overshoot: 5, hesitate: 150, drift: 1.6, pace: 0.92 },
  { id: 'status', unit: 'U02', label: 'SYS', arc: -38, overshoot: 4, hesitate: 190, drift: 2.2, pace: 1.0 },
  { id: 'header', unit: 'U03', label: 'HEADER', arc: 58, overshoot: 6, hesitate: 130, drift: 1.3, pace: 0.88 },
  { id: 'sec1', unit: 'U04', label: 'SEC.01', arc: -64, overshoot: 7, hesitate: 230, drift: 2.6, pace: 1.05 },
  { id: 'sec2', unit: 'U05', label: 'SEC.02', arc: 42, overshoot: 3, hesitate: 170, drift: 1.8, pace: 0.95 },
  { id: 'sec3', unit: 'U06', label: 'SEC.03', arc: -50, overshoot: 5, hesitate: 250, drift: 2.9, pace: 1.1 },
  { id: 'donut', unit: 'U07', label: 'RING', arc: 72, overshoot: 6, hesitate: 210, drift: 2.0, pace: 1.02 },
  { id: 'index', unit: 'U08', label: 'INDEX', arc: -44, overshoot: 4, hesitate: 140, drift: 1.5, pace: 0.9 },
  { id: 'archive', unit: 'U09', label: 'ARCHIVE', arc: 54, overshoot: 5, hesitate: 180, drift: 2.4, pace: 1.0 },
]

/** Irregular launch gaps (ms) so arrivals don't feel metronomic. */
const LAUNCH_GAPS = [0, 245, 205, 278, 196, 262, 228, 288, 214]

const CURSOR_SVG = `
<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M4 2 L20 12 L12.6 13.6 L15.2 21 L11.6 22.6 L9 14.6 L4 19 Z"
        fill="var(--sel-bg)" stroke="var(--sel-ink)" stroke-width="1.1" stroke-linejoin="round"/>
</svg>`
/** Tip of the arrow inside the 30px box, so the tip lands on the point. */
const TIP = { x: 5, y: 2.5 }

interface Point { x: number; y: number }
interface Rect { left: number; top: number; width: number; height: number }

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
/** Press-and-drag: brisk start, careful landing on the corner. */
const dragEase = (t: number) => 1 - Math.pow(1 - t, 2.6)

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
    /** Restorers for mutated text (decode / count-up) — exact originals. */
    const restorers: Array<() => void> = []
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
      .querySelectorAll('[data-intro].intro-revealed, [data-intro-trim].intro-revealed')
      .forEach((el) => el.classList.remove('intro-revealed'))
    setPlaced(0)
    setRunning(true)

    const cleanupDom = () => {
      restorers.forEach((fn) => {
        try { fn() } catch { /* element may be gone */ }
      })
      restorers.length = 0
      document
        .querySelectorAll('.intro-prep, .intro-on, .intro-ring-cascade, .intro-leaders')
        .forEach((el) =>
          el.classList.remove('intro-prep', 'intro-on', 'intro-ring-cascade', 'intro-leaders'),
        )
      document
        .querySelectorAll('[data-intro]')
        .forEach((el) => el.classList.add('intro-revealed'))
      document
        .querySelectorAll('[data-intro-trim]')
        .forEach((el) => el.classList.add('intro-revealed'))
    }

    const finish = () => {
      if (cancelled) return
      cancelled = true
      timers.forEach((t) => clearTimeout(t))
      cleanupDom()
      overlay.innerHTML = ''
      setRunning(false)
      setPlaced(REGIONS.length)
      onDoneRef.current()
    }
    cancelRef.current = finish

    // Fail-safe: the intro must never block the app.
    later(finish, run === 0 ? 11000 : 8000)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)

    /** rAF tween; resolves false when cancelled (skip / fail-safe). */
    function tween(
      duration: number,
      onUpdate: (t: number) => void,
    ): Promise<boolean> {
      return new Promise((resolve) => {
        const start = performance.now()
        const frame = (now: number) => {
          if (cancelled) return resolve(false)
          const t = clamp((now - start) / duration, 0, 1)
          try { onUpdate(t) } catch { /* overlay torn down */ }
          if (t < 1) requestAnimationFrame(frame)
          else resolve(true)
        }
        requestAnimationFrame(frame)
      })
    }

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

    /** Region rect clamped into the viewport for frame drawing. */
    function frameRect(region: HTMLElement): Rect {
      const r = region.getBoundingClientRect()
      const left = clamp(r.left, 4, window.innerWidth - 40)
      const top = clamp(r.top, 4, window.innerHeight - 40)
      return {
        left,
        top,
        width: Math.max(24, Math.min(r.width, window.innerWidth - left - 4)),
        height: Math.max(24, Math.min(r.height, window.innerHeight - top - 30)),
      }
    }

    function clickPulse(p: Point, small = false) {
      const pulse = document.createElement('div')
      pulse.className = small ? 'intro-pulse intro-pulse-small' : 'intro-pulse'
      pulse.style.left = `${p.x}px`
      pulse.style.top = `${p.y}px`
      overlay!.appendChild(pulse)
      later(() => pulse.remove(), 650)
    }

    /** Faint diamond afterimage, spawned while a cursor moves fast. */
    function spawnTrail(p: Point) {
      const d = document.createElement('div')
      d.className = 'intro-trail'
      d.style.left = `${p.x}px`
      d.style.top = `${p.y}px`
      overlay!.appendChild(d)
      later(() => d.remove(), 480)
    }

    interface CursorHandle {
      el: HTMLDivElement
      pos: Point
      lastTrail: Point
      moveTo: (p: Point, opacity?: number) => void
      fly: (to: Point, ms: number, arc: number, ease?: (t: number) => number) => Promise<boolean>
    }

    function makeCursor(spec: RegionSpec, spawn: Point): CursorHandle {
      const el = document.createElement('div')
      el.className = 'intro-cursor'
      el.innerHTML = `${CURSOR_SVG}<span class="intro-cursor-tag">${spec.unit} // ${spec.label}</span>`
      overlay!.appendChild(el)
      const handle: CursorHandle = {
        el,
        pos: { ...spawn },
        lastTrail: { ...spawn },
        moveTo(p, opacity = 1) {
          handle.pos = { ...p }
          el.style.transform = `translate(${p.x - TIP.x}px, ${p.y - TIP.y}px)`
          el.style.opacity = String(opacity)
          // Trail only while actually travelling, not while hesitating.
          if (Math.hypot(p.x - handle.lastTrail.x, p.y - handle.lastTrail.y) > 30) {
            handle.lastTrail = { ...p }
            spawnTrail(p)
          }
        },
        async fly(to, ms, arc, ease = humanEase) {
          const from = { ...handle.pos }
          const dx = to.x - from.x
          const dy = to.y - from.y
          const dist = Math.hypot(dx, dy) || 1
          const perp = { x: -dy / dist, y: dx / dist }
          const control = {
            x: (from.x + to.x) / 2 + perp.x * arc,
            y: (from.y + to.y) / 2 + perp.y * arc,
          }
          return tween(ms, (t) => {
            handle.moveTo(bezier(from, control, to, ease(t)), t === 0 ? 0.9 : 1)
          })
        },
      }
      handle.moveTo(spawn, 0)
      return handle
    }

    /* ---------- sub-element effects (decode / count / rows / …) ---------- */

    const GLYPHS = '▚▞/01#<>◇'
    /** Mutate existing text nodes in place so React keeps owning them —
     *  replacing textContent would freeze dynamic values after the intro. */
    function textNodes(el: HTMLElement): Text[] {
      return [...el.childNodes].filter(
        (n): n is Text => n.nodeType === Node.TEXT_NODE,
      )
    }
    function decodeText(el: HTMLElement) {
      el.classList.add('intro-on')
      if (el.children.length > 0) return // only plain-text elements
      const nodes = textNodes(el)
      const originals = nodes.map((n) => n.nodeValue ?? '')
      const total = originals.join('').length
      if (!total) return
      let done = false
      const restore = () => {
        if (!done) {
          done = true
          nodes.forEach((n, i) => { n.nodeValue = originals[i] })
        }
      }
      restorers.push(restore)
      const duration = clamp(total * 26, 260, 520)
      void tween(duration, (t) => {
        if (done) return
        let settled = Math.floor(t * total)
        nodes.forEach((node, ni) => {
          const chars = [...originals[ni]]
          node.nodeValue = chars
            .map((c) => {
              if (settled > 0) { settled--; return c }
              return c === ' ' || c === '/'
                ? c
                : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
            })
            .join('')
        })
        if (t >= 1) restore()
      })
    }

    function countUp(el: HTMLElement) {
      el.classList.add('intro-on')
      if (el.children.length > 0) return
      const node = textNodes(el).find((n) => /-?[\d,]+(?:\.\d+)?/.test(n.nodeValue ?? ''))
      if (!node) return
      const original = node.nodeValue ?? ''
      const m = original.match(/(-?[\d,]+(?:\.\d+)?)/)
      if (!m) return
      // If React is still animating this number itself, don't fight it:
      // only count when the rendered text has settled.
      later(() => {
        if (cancelled || node.nodeValue !== original) return
        const target = parseFloat(m[1].replace(/,/g, ''))
        if (!Number.isFinite(target)) return
        const decimals = m[1].includes('.') ? m[1].split('.')[1].length : 0
        const prefix = original.slice(0, m.index)
        const suffix = original.slice((m.index ?? 0) + m[1].length)
        let done = false
        const restore = () => {
          if (!done) { done = true; node.nodeValue = original }
        }
        restorers.push(restore)
        const format = (v: number) =>
          prefix +
          v.toLocaleString(undefined, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          }) +
          suffix
        void tween(560, (t) => {
          if (done) return
          const eased = 1 - Math.pow(1 - t, 3)
          let text = format(target * eased)
          // Mono digit flicker on the last digit while counting.
          if (t < 0.92 && Math.random() < 0.35) {
            text = text.replace(/\d(?=\D*$)/, String(Math.floor(Math.random() * 10)))
          }
          node.nodeValue = text
          if (t >= 1) {
            restore()
            el.classList.add('intro-landed')
            later(() => el.classList.remove('intro-landed'), 500)
          }
        })
      }, 130)
    }

    /** Trigger every marked effect inside a tour step. */
    function triggerStep(step: HTMLElement) {
      step.classList.add('intro-on')
      const decodes = step.hasAttribute('data-intro-decode')
        ? [step]
        : [...step.querySelectorAll<HTMLElement>('[data-intro-decode]')]
      decodes.forEach(decodeText)
      const counts = step.hasAttribute('data-intro-count')
        ? [step]
        : [...step.querySelectorAll<HTMLElement>('[data-intro-count]')]
      counts.forEach(countUp)
      step
        .querySelectorAll<HTMLElement>(
          '[data-intro-rows], [data-intro-gauge], [data-intro-pop-children], [data-intro-pop]',
        )
        .forEach((c) => c.classList.add('intro-on'))
      if (
        step.hasAttribute('data-intro-rows') ||
        step.hasAttribute('data-intro-gauge') ||
        step.hasAttribute('data-intro-pop-children') ||
        step.hasAttribute('data-intro-pop')
      ) {
        step.classList.add('intro-on')
      }
    }

    /* ------------------------- one cursor's work ------------------------ */

    async function workCursor(spec: RegionSpec) {
      const region = await waitForRegion(spec.id)
      if (cancelled) return
      if (!region) {
        setPlaced((n) => n + 1)
        return
      }

      const rect = frameRect(region)
      const corner = { x: rect.left, y: rect.top }
      const opposite = { x: rect.left + rect.width, y: rect.top + rect.height }
      const spawn = edgePoint(corner, spec.arc * 1.6)
      const cursor = makeCursor(spec, spawn)

      // 1) Fly to the corner: arc, overshoot, settle, hesitate with drift.
      const dx = corner.x - spawn.x
      const dy = corner.y - spawn.y
      const dist = Math.hypot(dx, dy) || 1
      const dir = { x: dx / dist, y: dy / dist }
      const perp = { x: -dir.y, y: dir.x }
      const overshootPt = {
        x: corner.x + dir.x * spec.overshoot,
        y: corner.y + dir.y * spec.overshoot,
      }
      const flightMs = clamp(dist * 1.05, 460, 820) * spec.pace
      if (!(await cursor.fly(overshootPt, flightMs, spec.arc))) return
      if (!(await cursor.fly(corner, 120, spec.arc * 0.15))) return
      const hesitateOk = await tween(spec.hesitate, (t) => {
        const wobble = Math.sin(t * Math.PI) * spec.drift
        cursor.moveTo({
          x: corner.x + perp.x * wobble,
          y: corner.y + perp.y * wobble * 0.6,
        })
      })
      if (!hesitateOk) return
      cursor.moveTo(corner)

      // 2) Press and drag out the frame (selection box + handles + size).
      clickPulse(corner, true)
      const frame = document.createElement('div')
      frame.className = 'intro-frame'
      frame.innerHTML =
        '<span class="intro-handle intro-handle-tl"></span>' +
        '<span class="intro-handle intro-handle-tr"></span>' +
        '<span class="intro-handle intro-handle-bl"></span>' +
        '<span class="intro-handle intro-handle-br"></span>' +
        '<span class="intro-frame-dim"></span>'
      overlay!.appendChild(frame)
      const dim = frame.querySelector<HTMLElement>('.intro-frame-dim')!
      const drawFrame = (p: Point) => {
        const w = Math.max(2, p.x - rect.left)
        const h = Math.max(2, p.y - rect.top)
        frame.style.left = `${rect.left}px`
        frame.style.top = `${rect.top}px`
        frame.style.width = `${w}px`
        frame.style.height = `${h}px`
        dim.textContent = `${Math.round(w)} × ${Math.round(h)}`
      }
      drawFrame(corner)
      const dragMs = clamp(Math.hypot(rect.width, rect.height) * 0.55, 200, 380)
      const dragOk = await tween(dragMs, (t) => {
        const e = dragEase(t)
        const p = {
          x: corner.x + (opposite.x - corner.x) * e,
          y: corner.y + (opposite.y - corner.y) * e,
        }
        cursor.moveTo(p)
        drawFrame(p)
      })
      if (!dragOk) return
      cursor.moveTo(opposite)
      drawFrame(opposite)

      // 3) Release: alignment guides flash, border draws in, region live.
      ;[
        { cls: 'intro-guide-v', left: rect.left },
        { cls: 'intro-guide-v', left: rect.left + rect.width },
        { cls: 'intro-guide-h', top: rect.top },
        { cls: 'intro-guide-h', top: rect.top + rect.height },
      ].forEach((g) => {
        const line = document.createElement('div')
        line.className = `intro-guide ${g.cls}`
        if (g.left !== undefined) line.style.left = `${g.left}px`
        if (g.top !== undefined) line.style.top = `${g.top}px`
        overlay!.appendChild(line)
        later(() => line.remove(), 420)
      })
      const border = document.createElement('div')
      border.className = 'intro-border-draw'
      border.style.left = `${rect.left}px`
      border.style.top = `${rect.top}px`
      border.style.width = `${rect.width}px`
      border.style.height = `${rect.height}px`
      border.innerHTML =
        '<span class="intro-edge intro-edge-t"></span>' +
        '<span class="intro-edge intro-edge-r"></span>' +
        '<span class="intro-edge intro-edge-b"></span>' +
        '<span class="intro-edge intro-edge-l"></span>' +
        '<span class="intro-scanline"></span>'
      overlay!.appendChild(border)
      later(() => border.remove(), 900)

      region.classList.add('intro-prep', 'intro-revealed')
      document
        .querySelectorAll(`[data-intro-trim="${spec.id}"]`)
        .forEach((el) => el.classList.add('intro-revealed'))
      frame.classList.add('intro-frame-selected')
      setPlaced((n) => n + 1)
      if (!(await tween(140, () => {}))) return

      // 4) Tour the sub-elements, designing each in turn.
      const steps = [...region.querySelectorAll<HTMLElement>('[data-intro-step]')]
        .sort(
          (a, b) =>
            Number(a.dataset.introStep ?? 0) - Number(b.dataset.introStep ?? 0),
        )
        .slice(0, 4)

      for (const step of steps) {
        if (cancelled) return
        const sr = step.getBoundingClientRect()
        const target = {
          x: clamp(sr.left + Math.min(sr.width / 2, 60), 14, window.innerWidth - 14),
          y: clamp(sr.top + Math.min(sr.height / 2, 16), 14, window.innerHeight - 40),
        }
        const hop = Math.hypot(target.x - cursor.pos.x, target.y - cursor.pos.y)
        const hopMs = clamp(hop * 1.1, 150, 340)
        if (!(await cursor.fly(target, hopMs, spec.arc * 0.35))) return
        clickPulse(target, true)
        triggerStep(step)

        if (step.dataset.introEffect === 'donut') {
          // Trace the ring while segments sweep and leader lines extend.
          region.classList.add('intro-ring-cascade', 'intro-leaders')
          later(
            () =>
              region.classList.remove(
                'intro-ring-cascade',
                'intro-leaders',
                'intro-prep',
              ),
            1600,
          )
          const svg = region.querySelector('svg')
          const sr2 = (svg ?? step).getBoundingClientRect()
          // viewBox 400×280, centre (200,140), r 76.
          const scale = sr2.width / 400
          const centre = { x: sr2.left + 200 * scale, y: sr2.top + 140 * scale }
          const radius = 76 * scale
          const traceOk = await tween(680, (t) => {
            const ang = (-90 + 360 * dragEase(t)) * (Math.PI / 180)
            cursor.moveTo({
              x: clamp(centre.x + radius * Math.cos(ang), 10, window.innerWidth - 10),
              y: clamp(centre.y + radius * Math.sin(ang), 10, window.innerHeight - 30),
            })
          })
          if (!traceOk) return
        } else {
          // Dwell while the element assembles, with a hint of idle drift.
          const dwellOk = await tween(190, (t) => {
            const wobble = Math.sin(t * Math.PI) * 1.4
            cursor.moveTo({ x: target.x + wobble, y: target.y + wobble * 0.5 })
          })
          if (!dwellOk) return
        }
      }

      // 5) Deselect and exit on a curve toward the nearest edge.
      frame.classList.add('intro-frame-out')
      later(() => frame.remove(), 320)
      const exit = edgePoint(cursor.pos, -spec.arc * 1.3)
      const from = { ...cursor.pos }
      const exitOk = await tween(400, (t) => {
        const eased = t * t * (0.6 + 0.4 * t)
        const control = {
          x: (from.x + exit.x) / 2 - perp.x * spec.arc * 0.7,
          y: (from.y + exit.y) / 2 - perp.y * spec.arc * 0.7,
        }
        cursor.moveTo(bezier(from, control, exit, eased), 1 - t * t)
      })
      if (!exitOk) return
      cursor.el.remove()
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
            if (!cancelled) await workCursor(spec)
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
