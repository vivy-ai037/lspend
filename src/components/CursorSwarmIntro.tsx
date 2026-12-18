import { useEffect, useRef, useState } from 'react'

/**
 * Swarm-of-cursors loading intro — Figma-multiplayer style, per-element.
 *
 * Twelve cursors with roles/personalities design the screen element by
 * element, none skipped: each flies a human arc to its region, drags out
 * a frame (handles + live dimension label), micro-adjusts it (nudge to
 * align with guide flashes; hero/donut get a resize-handle drag), then
 * creates EVERY sub-element ([data-intro-piece]) in order, designer-style:
 *   text   -> drag dashed text box, blinking caret, type char-by-char in
 *             uneven bursts, click outside to deselect
 *   button -> frame, fill, typed label, activating press
 *   row    -> sweep left-to-right as cells fill
 *   cell   -> gauge cells light as the cursor passes
 *   amount -> text box + count-up
 * The donut cursor traces each segment in order, drags its leader line
 * out and types the label, centre % accumulating. A readout names each
 * click (e.g. "U06 CAT-03"). No dialogue bubbles, nothing dragged in.
 *
 * Partner cursors split the heavy regions: U05 GAUGE lights the budget
 * gauge cells, U08 INDEX rows inside the merged SEC.04 panel, U09/U10
 * SEC.05-A/B build 15 bars each, U11/U12 SEC.06-A/B split the archive
 * date groups. Partners enter slightly later and drag only their
 * sub-frame, so paths do not collide with their main cursor.
 *
 * Below 1024px (Plan A, phone/tablet simplified): no auto-scrolling.
 * Three cursors build only the first screen (status, header, SEC.01) in
 * ~2.5s; a fourth (SEC.04 donut) joins only when the donut zone fits
 * the first screen (tablet). Every other region/zone stays pending and
 * reveals piece by piece when scrolled into view (IntersectionObserver),
 * which stays armed after the intro ends. Desktop >=1024px runs the
 * full twelve-cursor intro.
 *
 * Typing/count mutate text nodes in place and restore exact originals,
 * so React keeps owning dynamic values. Caps keep real-data intros
 * bounded: archive rows beyond 18 and index/donut beyond 9 are revealed
 * in a quick pass instead of full visits. SKIP/fail-safe reveal all.
 */

interface RegionSpec {
  /** DOM region: [data-intro="<id>"] */
  id: string
  /** Piece ownership: [data-intro-owner="<owner>"], defaults to id. */
  owner?: string
  unit: string
  label: string
  arc: number
  overshoot: number
  hesitate: number
  drift: number
  pace: number
  resize?: boolean
  /** Partner cursor: drags only a sub-frame, main cursor owns the panel. */
  partner?: boolean
  /** Sub-frame element inside the region. */
  frameSel?: string
  /** Sub-frame = half of the frameSel/region rect. */
  frameHalf?: 'left' | 'right' | 'top' | 'bottom'
}

const REGIONS: RegionSpec[] = [
  { id: 'status', unit: 'U01', label: 'SYS', arc: -38, overshoot: 4, hesitate: 150, drift: 1.6, pace: 0.9 },
  { id: 'header', unit: 'U02', label: 'NAV', arc: 64, overshoot: 6, hesitate: 120, drift: 1.3, pace: 0.92 },
  { id: 'sec1', unit: 'U03', label: 'SEC.01', arc: -58, overshoot: 7, hesitate: 200, drift: 2.4, pace: 1.0, resize: true },
  { id: 'sec2', unit: 'U04', label: 'SEC.02', arc: 42, overshoot: 3, hesitate: 140, drift: 1.5, pace: 0.88 },
  { id: 'sec2', owner: 'gauge', unit: 'U05', label: 'GAUGE', arc: -34, overshoot: 3, hesitate: 110, drift: 1.1, pace: 0.85, partner: true, frameSel: '[data-intro-gauge]' },
  { id: 'sec3', unit: 'U06', label: 'SEC.03', arc: -50, overshoot: 5, hesitate: 230, drift: 2.8, pace: 1.08 },
  { id: 'sec4', unit: 'U07', label: 'SEC.04', arc: 72, overshoot: 4, hesitate: 260, drift: 1.2, pace: 1.15, resize: true },
  { id: 'sec4', owner: 'index', unit: 'U08', label: 'INDEX', arc: -44, overshoot: 4, hesitate: 130, drift: 1.5, pace: 0.9, partner: true, frameSel: '[data-intro-zone="index"]' },
  { id: 'sec5', owner: 'sec5a', unit: 'U09', label: 'SEC.05-A', arc: 48, overshoot: 5, hesitate: 160, drift: 1.8, pace: 0.95 },
  { id: 'sec5', owner: 'sec5b', unit: 'U10', label: 'SEC.05-B', arc: -52, overshoot: 4, hesitate: 140, drift: 1.4, pace: 0.92, partner: true, frameSel: '[data-intro-plot]', frameHalf: 'right' },
  { id: 'sec6', owner: 'sec6a', unit: 'U11', label: 'SEC.06-A', arc: 54, overshoot: 5, hesitate: 170, drift: 2.2, pace: 0.98 },
  { id: 'sec6', owner: 'sec6b', unit: 'U12', label: 'SEC.06-B', arc: -46, overshoot: 4, hesitate: 150, drift: 1.7, pace: 0.94, partner: true, frameSel: '[data-intro-rows]', frameHalf: 'bottom' },
]
const LAUNCH_GAPS = [0, 170, 150, 180, 220, 170, 190, 260, 190, 280, 190, 300]
const MAX_ARCHIVE_ROWS = 18
const MAX_CATEGORIES = 9

const CURSOR_SVG = `
<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M4 2 L20 12 L12.6 13.6 L15.2 21 L11.6 22.6 L9 14.6 L4 19 Z"
        fill="var(--sel-bg)" stroke="var(--sel-ink)" stroke-width="1.1" stroke-linejoin="round"/>
</svg>`
const TIP = { x: 5, y: 2.5 }

interface Point { x: number; y: number }
interface Rect { left: number; top: number; width: number; height: number }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
function bezier(p0: Point, pc: Point, p1: Point, t: number): Point {
  const u = 1 - t
  return { x: u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x, y: u * u * p0.y + 2 * u * t * pc.y + t * t * p1.y }
}
const humanEase = (t: number) => 1 - Math.pow(1 - t, 3.4)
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

interface Props { run: number; onDone: () => void }

export default function CursorSwarmIntro({ run, onDone }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(false)
  const [placed, setPlaced] = useState(0)
  const [total, setTotal] = useState(REGIONS.length)
  const totalRef = useRef(REGIONS.length)
  const observerRef = useRef<IntersectionObserver | null>(null)
  const [readout, setReadout] = useState('')
  const startedForRun = useRef(-1)
  const cancelRef = useRef<(() => void) | null>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (startedForRun.current === run) return
    startedForRun.current = run
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (run === 0 && reduced) { onDoneRef.current(); return }

    const compact = window.innerWidth < 1024
    // Plan A runs the same per-element choreography ~2.2x faster so the
    // first screen is built in ~2.5s. Desktop timing is untouched.
    const rawSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
    const sleep = (ms: number) => rawSleep(compact ? ms / 2.2 : ms)
    let cancelled = false
    const timers: number[] = []
    const restorers: Array<() => void> = []
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)) }
    const overlay = overlayRef.current
    if (!overlay) { onDoneRef.current(); return }
    overlay.innerHTML = ''
    observerRef.current?.disconnect()
    observerRef.current = null
    document.querySelectorAll('.scroll-reveal-pending, .scroll-revealed')
      .forEach((el) => el.classList.remove('scroll-reveal-pending', 'scroll-revealed'))
    document.querySelectorAll('[data-intro].intro-revealed, [data-intro-trim].intro-revealed')
      .forEach((el) => el.classList.remove('intro-revealed'))
    totalRef.current = compact ? 3 : REGIONS.length
    setTotal(totalRef.current)
    setPlaced(0); setReadout(''); setRunning(true)

    const cleanupDom = () => {
      restorers.forEach((fn) => { try { fn() } catch { /* gone */ } })
      restorers.length = 0
      document.querySelectorAll('.intro-prep, .intro-piece-on, .intro-pressed')
        .forEach((el) => el.classList.remove('intro-prep', 'intro-piece-on', 'intro-pressed'))
      document.querySelectorAll('[data-intro], [data-intro-trim]')
        .forEach((el) => {
          // Plan A: below-fold regions stay pending until scrolled to.
          if (!el.classList.contains('scroll-reveal-pending')) el.classList.add('intro-revealed')
        })
    }
    const finish = () => {
      if (cancelled) return
      cancelled = true
      timers.forEach(clearTimeout)
      cleanupDom()
      overlay.innerHTML = ''
      setRunning(false); setPlaced(totalRef.current); setReadout('')
      onDoneRef.current()
    }
    cancelRef.current = finish
    later(finish, compact ? 8000 : run === 0 ? 14000 : 11000)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)

    function tween(duration: number, onUpdate: (t: number) => void): Promise<boolean> {
      return new Promise((resolve) => {
        const start = performance.now()
        const frame = (now: number) => {
          if (cancelled) return resolve(false)
          const t = clamp((now - start) / Math.max(compact ? duration / 2.2 : duration, 1), 0, 1)
          try { onUpdate(t) } catch { /* torn down */ }
          if (t < 1) requestAnimationFrame(frame); else resolve(true)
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
        if (cancelled || performance.now() - start >= maxWait) { regionTimedOut = true; return null }
        await sleep(90)
      }
    }

    function frameRect(spec: RegionSpec, region: HTMLElement): Rect {
      const target = spec.frameSel
        ? region.querySelector<HTMLElement>(spec.frameSel) ?? region
        : region
      const r = target.getBoundingClientRect()
      const left = clamp(r.left, 4, window.innerWidth - 40)
      const top = clamp(r.top, 4, window.innerHeight - 40)
      const rect: Rect = {
        left, top,
        width: Math.max(24, Math.min(r.width, window.innerWidth - left - 4)),
        height: Math.max(24, Math.min(r.height, window.innerHeight - top - 30)),
      }
      if (spec.frameHalf === 'right') { rect.left += rect.width / 2; rect.width /= 2 }
      if (spec.frameHalf === 'left') { rect.width /= 2 }
      if (spec.frameHalf === 'bottom') { rect.top += rect.height / 2; rect.height /= 2 }
      if (spec.frameHalf === 'top') { rect.height /= 2 }
      return rect
    }
    /** Point clamped into viewport; below-fold pieces progress along bottom. */
    const inView = (p: Point): Point => ({
      x: clamp(p.x, 14, window.innerWidth - 14),
      y: clamp(p.y, 14, window.innerHeight - 44),
    })

    function clickPulse(p: Point, small = false) {
      const pulse = document.createElement('div')
      pulse.className = small ? 'intro-pulse intro-pulse-small' : 'intro-pulse'
      pulse.style.left = `${p.x}px`; pulse.style.top = `${p.y}px`
      overlay!.appendChild(pulse)
      later(() => pulse.remove(), 650)
    }
    function spawnTrail(p: Point) {
      const d = document.createElement('div')
      d.className = 'intro-trail'
      d.style.left = `${p.x}px`; d.style.top = `${p.y}px`
      overlay!.appendChild(d)
      later(() => d.remove(), 480)
    }
    function guides(rect: Rect) {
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
        el, pos: { ...spawn }, lastTrail: { ...spawn },
        moveTo(p, opacity = 1) {
          handle.pos = { ...p }
          el.style.transform = `translate(${p.x - TIP.x}px, ${p.y - TIP.y}px)`
          el.style.opacity = String(opacity)
          if (Math.hypot(p.x - handle.lastTrail.x, p.y - handle.lastTrail.y) > 30) {
            handle.lastTrail = { ...p }; spawnTrail(p)
          }
        },
        async fly(to, ms, arc, ease = humanEase) {
          const from = { ...handle.pos }
          const dx = to.x - from.x; const dy = to.y - from.y
          const dist = Math.hypot(dx, dy) || 1
          const perp = { x: -dy / dist, y: dx / dist }
          const control = { x: (from.x + to.x) / 2 + perp.x * arc, y: (from.y + to.y) / 2 + perp.y * arc }
          return tween(ms, (t) => { handle.moveTo(bezier(from, control, to, ease(t)), t === 0 ? 0.9 : 1) })
        },
      }
      handle.moveTo(spawn, 0)
      return handle
    }

    /* ---------------- text typing / count-up (in place) ---------------- */
    function textNodes(el: Element): Text[] {
      return [...el.childNodes].filter((n): n is Text => n.nodeType === Node.TEXT_NODE)
    }
    /** Type plain text char-by-char in uneven bursts. Resolves when done. */
    async function typeText(el: Element): Promise<void> {
      if (el.children.length > 0) return
      const nodes = textNodes(el)
      const originals = nodes.map((n) => n.nodeValue ?? '')
      const full = originals.join('')
      if (!full.trim()) return
      let done = false
      const restore = () => { if (!done) { done = true; nodes.forEach((n, i) => { n.nodeValue = originals[i] }) } }
      restorers.push(restore)
      nodes.forEach((n) => { n.nodeValue = '' })
      const total = full.length
      const duration = clamp(total * 16, 110, 340) / (compact ? 2.2 : 1)
      const start = performance.now()
      let shown = 0
      while (shown < total && !cancelled) {
        const t = clamp((performance.now() - start) / duration, 0, 1)
        // Bursts: ease with small steps so chars land in groups.
        const target = Math.floor(total * Math.min(1, t + Math.sin(t * 22) * 0.04))
        if (target > shown) {
          shown = target
          let remaining = shown
          nodes.forEach((node, ni) => {
            const take = clamp(remaining, 0, originals[ni].length)
            node.nodeValue = originals[ni].slice(0, take)
            remaining -= take
          })
        }
        if (t >= 1) break
        await sleep(24)
      }
      restore()
    }

    async function countUp(el: Element): Promise<void> {
      if (el.children.length > 0) return
      const node = textNodes(el).find((n) => /-?[\d,]+(?:\.\d+)?/.test(n.nodeValue ?? ''))
      if (!node) { await typeText(el); return }
      const original = node.nodeValue ?? ''
      await sleep(120) // let React's own count settle; don't fight it
      if (cancelled || node.nodeValue !== original) return
      const m = original.match(/(-?[\d,]+(?:\.\d+)?)/)
      if (!m) return
      const target = parseFloat(m[1].replace(/,/g, ''))
      if (!Number.isFinite(target)) return
      const decimals = m[1].includes('.') ? m[1].split('.')[1].length : 0
      const prefix = original.slice(0, m.index)
      const suffix = original.slice((m.index ?? 0) + m[1].length)
      let done = false
      const restore = () => { if (!done) { done = true; node.nodeValue = original } }
      restorers.push(restore)
      await tween(420, (t) => {
        if (done) return
        const eased = 1 - Math.pow(1 - t, 3)
        node.nodeValue = prefix + (target * eased).toLocaleString(undefined, {
          minimumFractionDigits: decimals, maximumFractionDigits: decimals,
        }) + suffix
      })
      restore()
      el.classList.add('intro-landed')
      later(() => el.classList.remove('intro-landed'), 500)
    }

    /* ------------------- per-element creation ------------------- */
    async function createPiece(cursor: CursorHandle, spec: RegionSpec, piece: HTMLElement) {
      const name = piece.dataset.introPiece ?? ''
      const kind = piece.dataset.introKind ?? 'pop'
      setReadout(`${spec.unit} ${name}`)
      const r = piece.getBoundingClientRect()
      const rect: Rect = {
        left: clamp(r.left, 2, window.innerWidth - 30),
        top: clamp(r.top, 2, window.innerHeight - 30),
        width: Math.max(10, Math.min(r.width, window.innerWidth - 8)),
        height: Math.max(10, Math.min(r.height, window.innerHeight - 40)),
      }
      const belowFold = r.top > window.innerHeight - 60
      const anchor = inView({ x: rect.left + Math.min(rect.width / 2, 70), y: rect.top + Math.min(rect.height / 2, 18) })
      const hop = Math.hypot(anchor.x - cursor.pos.x, anchor.y - cursor.pos.y)
      const hopMs = kind === 'cell' ? clamp(hop * 0.7, 45, 120) : clamp(hop * 0.95, 110, 300) * spec.pace
      if (!(await cursor.fly(anchor, hopMs, spec.arc * 0.28))) return

      if (kind === 'text' || kind === 'amount' || kind === 'button') {
        // Drag out a dashed text/frame box around the element.
        const box = document.createElement('div')
        box.className = kind === 'button' ? 'intro-textbox intro-textbox-btn' : 'intro-textbox'
        box.innerHTML = '<span class="intro-caret"></span>'
        overlay!.appendChild(box)
        const startPt = inView({ x: rect.left - 3, y: rect.top - 3 })
        const endPt = inView({ x: rect.left + rect.width + 3, y: rect.top + rect.height + 3 })
        if (!(await cursor.fly(startPt, 90, spec.arc * 0.15))) { box.remove(); return }
        clickPulse(startPt, true)
        const dragOk = await tween(clamp(rect.width * 0.5, 90, 220), (t) => {
          const e = dragEase(t)
          const p = { x: startPt.x + (endPt.x - startPt.x) * e, y: startPt.y + (endPt.y - startPt.y) * e }
          cursor.moveTo(p)
          box.style.left = `${Math.min(startPt.x, p.x)}px`
          box.style.top = `${Math.min(startPt.y, p.y)}px`
          box.style.width = `${Math.abs(p.x - startPt.x)}px`
          box.style.height = `${Math.abs(p.y - startPt.y)}px`
        })
        if (!dragOk) { box.remove(); return }
        piece.classList.add('intro-piece-on')
        if (kind === 'amount') await countUp(piece)
        else await typeText(piece)
        if (cancelled) { box.remove(); return }
        if (kind === 'button') {
          // Activating press.
          if (!(await cursor.fly(anchor, 100, spec.arc * 0.12))) { box.remove(); return }
          clickPulse(anchor, true)
          piece.classList.add('intro-pressed')
          later(() => piece.classList.remove('intro-pressed'), 320)
          await sleep(90)
        } else {
          // Click outside to deselect.
          const outside = inView({ x: endPt.x + 16, y: endPt.y + 10 })
          if (!(await cursor.fly(outside, 90, spec.arc * 0.12))) { box.remove(); return }
          clickPulse(outside, true)
        }
        box.classList.add('intro-textbox-out')
        later(() => box.remove(), 220)
        return
      }

      if (kind === 'bar') {
        const bar = piece.querySelector<HTMLElement>('.daily-bar')
        const br = (bar ?? piece).getBoundingClientRect()
        const topPt = inView({ x: br.left + br.width / 2, y: br.top })
        if (!(await cursor.fly(topPt, clamp(hop * 0.8, 70, 200) * spec.pace, spec.arc * 0.2))) return
        clickPulse(topPt, true)
        piece.classList.add('intro-piece-on')
        await sleep(belowFold ? 18 : 42)
        return
      }

      if (kind === 'row') {
        // Sweep across the row as its cells fill left-to-right.
        const sweep = document.createElement('div')
        sweep.className = 'intro-sweep'
        sweep.style.left = `${rect.left}px`
        sweep.style.top = `${rect.top}px`
        sweep.style.height = `${rect.height}px`
        overlay!.appendChild(sweep)
        const from = inView({ x: rect.left + 4, y: rect.top + rect.height / 2 })
        const to = inView({ x: rect.left + rect.width - 4, y: rect.top + rect.height / 2 })
        if (!(await cursor.fly(from, 90, spec.arc * 0.15))) { sweep.remove(); return }
        clickPulse(from, true)
        piece.classList.add('intro-piece-on')
        const sweepOk = await tween(clamp(rect.width * 0.45, 110, 260), (t) => {
          const e = dragEase(t)
          cursor.moveTo({ x: from.x + (to.x - from.x) * e, y: from.y })
          sweep.style.width = `${rect.width * e}px`
        })
        sweep.remove()
        if (!sweepOk) return
        await sleep(belowFold ? 20 : 45)
        return
      }

      // cell / pop: click, element lights/pops.
      clickPulse(anchor, true)
      piece.classList.add('intro-piece-on')
      await sleep(kind === 'cell' ? 26 : 80)
    }

    async function donutTour(cursor: CursorHandle, spec: RegionSpec, region: HTMLElement) {
      const segs = [...region.querySelectorAll<SVGElement>('[data-intro-seg]')].slice(0, MAX_CATEGORIES)
      const centre = region.querySelector<SVGTextElement>('[data-intro-centre="pct"]')
      const centreNode = centre ? textNodes(centre)[0] : undefined
      const centreOriginal = centreNode?.nodeValue ?? ''
      let accumulated = 0
      if (centreNode) {
        let restored = false
        restorers.push(() => { if (!restored) { restored = true; centreNode.nodeValue = centreOriginal } })
        centreNode.nodeValue = '0%'
      }
      const svg = region.querySelector('svg')
      for (const seg of segs) {
        if (cancelled) return
        const code = seg.dataset.introSeg ?? ''
        setReadout(`${spec.unit} ${code}`)
        const lead = region.querySelector<SVGElement>(`[data-intro-lead="${code}"]`)
        const sr = (svg ?? region).getBoundingClientRect()
        const scale = sr.width / 400
        const cx = sr.left + 200 * scale
        const cy = sr.top + 140 * scale
        const radius = 76 * scale
        const midAngle = Number(seg.dataset.introAngle ?? -90)
        const pct = Number(seg.dataset.introPct ?? 0)
        const halfSweep = Math.max(pct * 1.8, 4)
        const ptAt = (deg: number) => inView({
          x: cx + radius * Math.cos((deg * Math.PI) / 180),
          y: cy + radius * Math.sin((deg * Math.PI) / 180),
        })
        // Fly to segment start, trace the arc as it draws.
        if (!(await cursor.fly(ptAt(midAngle - halfSweep), 170, spec.arc * 0.3))) return
        clickPulse(cursor.pos, true)
        seg.classList.add('intro-piece-on')
        const traceOk = await tween(clamp(pct * 7, 130, 420), (t) => {
          cursor.moveTo(ptAt(midAngle - halfSweep + halfSweep * 2 * dragEase(t)))
        })
        if (!traceOk) return
        accumulated += pct
        if (centreNode) centreNode.nodeValue = `${Math.round(accumulated)}%`
        // Drag the leader line out to its label, then type the label.
        if (lead) {
          const label = lead.querySelector('text')
          const lb = (label ?? lead).getBoundingClientRect()
          const labelPt = inView({ x: lb.left + lb.width / 2, y: lb.top + lb.height / 2 })
          lead.classList.add('intro-piece-on')
          if (!(await cursor.fly(labelPt, 160, spec.arc * 0.2))) return
          clickPulse(labelPt, true)
          if (label) await typeText(label)
          if (cancelled) return
        }
        await sleep(40)
      }
      if (centreNode) centreNode.nodeValue = centreOriginal
      // Centre label piece.
      for (const piece of region.querySelectorAll<HTMLElement>('[data-intro-piece="CENTRE LABEL"]')) {
        if (cancelled) return
        await createPiece(cursor, spec, piece)
      }
    }

    /* ------------------------- one cursor's work ------------------------ */
    async function workCursor(spec: RegionSpec) {
      const region = await waitForRegion(spec.id)
      if (cancelled) return
      if (!region) { setPlaced((n) => n + 1); return }
      const rect = frameRect(spec, region)
      const corner = { x: rect.left, y: rect.top }
      const opposite = { x: rect.left + rect.width, y: rect.top + rect.height }
      const spawn = edgePoint(corner, spec.arc * 1.6)
      const cursor = makeCursor(spec, spawn)

      const dx = corner.x - spawn.x; const dy = corner.y - spawn.y
      const dist = Math.hypot(dx, dy) || 1
      const dir = { x: dx / dist, y: dy / dist }
      const perp = { x: -dir.y, y: dir.x }
      const overshootPt = { x: corner.x + dir.x * spec.overshoot, y: corner.y + dir.y * spec.overshoot }
      if (!(await cursor.fly(overshootPt, clamp(dist * 0.95, 420, 760) * spec.pace, spec.arc))) return
      if (!(await cursor.fly(corner, 110, spec.arc * 0.15))) return
      const hesitateOk = await tween(spec.hesitate, (t) => {
        const wobble = Math.sin(t * Math.PI) * spec.drift
        cursor.moveTo({ x: corner.x + perp.x * wobble, y: corner.y + perp.y * wobble * 0.6 })
      })
      if (!hesitateOk) return
      cursor.moveTo(corner)

      // Drag out the frame (hero/donut: slightly small, resized after).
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
      const drawFrame = (left: number, top: number, w: number, h: number) => {
        frame.style.left = `${left}px`; frame.style.top = `${top}px`
        frame.style.width = `${w}px`; frame.style.height = `${h}px`
        dim.textContent = `${Math.round(w)} × ${Math.round(h)}`
      }
      const dragTarget = spec.resize
        ? { x: rect.left + rect.width * 0.94, y: rect.top + rect.height * 0.92 }
        : opposite
      drawFrame(rect.left, rect.top, 2, 2)
      const dragOk = await tween(clamp(Math.hypot(rect.width, rect.height) * 0.5, 190, 360), (t) => {
        const e = dragEase(t)
        const p = { x: corner.x + (dragTarget.x - corner.x) * e, y: corner.y + (dragTarget.y - corner.y) * e }
        cursor.moveTo(p)
        drawFrame(rect.left, rect.top, Math.max(2, p.x - rect.left), Math.max(2, p.y - rect.top))
      })
      if (!dragOk) return

      // Micro-adjust: resize-handle drag (hero/donut) or nudge to align.
      if (spec.resize) {
        await sleep(90)
        const resizeOk = await tween(240, (t) => {
          const e = dragEase(t)
          const p = { x: dragTarget.x + (opposite.x - dragTarget.x) * e, y: dragTarget.y + (opposite.y - dragTarget.y) * e }
          cursor.moveTo(p)
          drawFrame(rect.left, rect.top, p.x - rect.left, p.y - rect.top)
        })
        if (!resizeOk) return
        guides(rect)
      } else {
        // Frame landed a few px off; arrow-key nudge steps push it true.
        let offX = 5; let offY = 3
        drawFrame(rect.left + offX, rect.top + offY, rect.width, rect.height)
        for (const [nx, ny] of [[3, 3], [3, 1], [1, 1], [0, 0]] as const) {
          if (cancelled) return
          await sleep(85)
          offX = nx; offY = ny
          drawFrame(rect.left + offX, rect.top + offY, rect.width, rect.height)
          cursor.moveTo({ x: opposite.x + offX, y: opposite.y + offY })
          if (offX === 0 && offY === 0) guides(rect)
        }
      }
      cursor.moveTo(opposite)
      drawFrame(rect.left, rect.top, rect.width, rect.height)

      // Border draws in; region goes live, pieces still hidden.
      // Partners skip this: their main cursor owns the panel border.
      if (!spec.partner) {
      const border = document.createElement('div')
      border.className = 'intro-border-draw'
      border.style.left = `${rect.left}px`; border.style.top = `${rect.top}px`
      border.style.width = `${rect.width}px`; border.style.height = `${rect.height}px`
      border.innerHTML =
        '<span class="intro-edge intro-edge-t"></span><span class="intro-edge intro-edge-r"></span>' +
        '<span class="intro-edge intro-edge-b"></span><span class="intro-edge intro-edge-l"></span>' +
        '<span class="intro-scanline"></span>'
      overlay!.appendChild(border)
      later(() => border.remove(), 900)
      region.classList.add('intro-revealed')
      document.querySelectorAll<HTMLElement>('[data-intro-trim]')
        .forEach((el) => {
          if (el.dataset.introTrim && spec.id.startsWith(el.dataset.introTrim)) {
            el.classList.add('intro-revealed')
          }
        })
      }
      region.classList.add('intro-prep')
      frame.classList.add('intro-frame-selected')
      setPlaced((n) => n + 1)
      await sleep(110)
      if (cancelled) return

      // Create every element one by one. Ownership splits heavy regions
      // between main and partner cursors; unowned pieces belong to the
      // region's main cursor.
      const owner = spec.owner ?? spec.id
      let pieces = [...region.querySelectorAll<HTMLElement>('[data-intro-piece]')]
        .filter((piece) => (piece.dataset.introOwner ?? spec.id) === owner)
      if (spec.id === 'sec4' && !spec.partner) {
        // SEC.04 head first, then the donut tour (segments/leads/centre).
        for (const piece of pieces.filter((piece) => piece.dataset.introPiece !== 'CENTRE LABEL')) {
          if (cancelled) return
          await createPiece(cursor, spec, piece)
        }
        if (cancelled) return
        await donutTour(cursor, spec, region)
      } else {
        let revealSkipped: (() => void) | null = null
        if (owner === 'index') pieces = pieces.slice(0, MAX_CATEGORIES)
        if (spec.id === 'sec6') {
          const rows = pieces.filter((piece) => piece.dataset.introKind === 'row')
          const cap = Math.ceil(MAX_ARCHIVE_ROWS / 2)
          if (rows.length > cap) {
            const keep = new Set(rows.slice(0, cap))
            const skipped = rows.filter((piece) => !keep.has(piece))
            pieces = pieces.filter((piece) => keep.has(piece) || piece.dataset.introKind !== 'row')
            // Beyond-cap rows: quick reveal pass at the end (noted deviation).
            revealSkipped = () => skipped.forEach((piece) => piece.classList.add('intro-piece-on'))
          }
        }
        for (const piece of pieces) {
          if (cancelled) return
          await createPiece(cursor, spec, piece)
        }
        if (revealSkipped) { setReadout(`${spec.unit} +ROWS`); revealSkipped() }
      }
      if (cancelled) return

      frame.classList.add('intro-frame-out')
      later(() => frame.remove(), 320)
      const exit = edgePoint(cursor.pos, -spec.arc * 1.3)
      const from = { ...cursor.pos }
      const exitOk = await tween(380, (t) => {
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

    /* ------------- Plan A (<1024px): scroll-into-view reveal ------------- */
    async function waitForEl(selector: string, maxMs: number): Promise<HTMLElement | null> {
      const start = performance.now()
      for (;;) {
        const el = document.querySelector<HTMLElement>(selector)
        if (el) return el
        if (performance.now() - start >= maxMs) return null
        await rawSleep(90)
      }
    }

    function revealScrollEl(target: HTMLElement) {
      if (!target.classList.contains('scroll-reveal-pending')) return
      observerRef.current?.unobserve(target)
      target.classList.add('scroll-revealed')
      // Pieces animate in staggered; then drop the reveal classes so
      // the region is plain content again. Raw timeout: this must
      // survive the intro finishing.
      window.setTimeout(() => {
        target.classList.remove('scroll-reveal-pending', 'scroll-revealed')
      }, 1600)
    }

    function armScrollReveal(el: HTMLElement) {
      if (el.classList.contains('scroll-reveal-pending')) return
      el.querySelectorAll<HTMLElement>('[data-intro-piece], .intro-seg, .intro-lead')
        .forEach((piece, i) => piece.style.setProperty('--reveal-i', String(Math.min(i, 24))))
      el.classList.add('scroll-reveal-pending')
      if (!observerRef.current) {
        observerRef.current = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) revealScrollEl(entry.target as HTMLElement)
          })
        }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' })
        // Jump-scroll fallback: IO never fires when an element goes from
        // below the viewport to above it in one frame (ratio 0 -> 0).
        window.addEventListener('scroll', () => {
          document.querySelectorAll<HTMLElement>('.scroll-reveal-pending')
            .forEach((pending) => {
              if (pending.getBoundingClientRect().top < window.innerHeight * 0.94) {
                revealScrollEl(pending)
              }
            })
        }, { passive: true })
      }
      observerRef.current.observe(el)
    }

    async function armScrollRevealRegions(ids: string[]) {
      await Promise.all(ids.map(async (id) => {
        const el = await waitForEl(`[data-intro="${id}"]`, 6000)
        if (el) armScrollReveal(el)
      }))
      document.querySelectorAll<HTMLElement>('[data-intro-trim]').forEach(armScrollReveal)
    }

    async function sequence() {
      while (document.visibilityState !== 'visible' && !cancelled) await sleep(120)
      await sleep(400)
      if (cancelled) return
      if (compact) {
        // Plan A: 3 cursors build the first screen; no auto-scrolling.
        // SEC.02/03/05/06 and the INDEX zone reveal when scrolled into
        // view; bars rise as SEC.05 enters.
        void armScrollRevealRegions(['sec2', 'sec3', 'sec5', 'sec6'])
        void (async () => {
          const indexZone = await waitForEl('[data-intro-zone="index"]', 6000)
          if (indexZone) armScrollReveal(indexZone)
        })()
        const firstScreen = REGIONS.filter((r) => ['status', 'header', 'sec1'].includes(r.id))
        const flights = firstScreen.map(async (spec, i) => {
          await rawSleep(i * 170)
          if (!cancelled) await workCursor(spec)
        })
        // A 4th cursor builds SEC.04 (head + donut) only if the donut
        // zone fits the first screen (tablet); otherwise the donut zone
        // scroll-reveals like the rest. INDEX rows always scroll-reveal.
        flights.push((async () => {
          const donut = await waitForEl('[data-intro-zone="donut"]', 4000)
          if (cancelled || !donut) return
          const r = donut.getBoundingClientRect()
          const fitsFirstScreen = window.innerWidth >= 640 && r.top >= 0 && r.bottom <= window.innerHeight + 8
          if (fitsFirstScreen) {
            totalRef.current = 4
            setTotal(4)
            await workCursor(REGIONS.find((x) => x.id === 'sec4' && !x.partner)!)
          } else {
            armScrollReveal(donut)
          }
        })())
        await Promise.all(flights)
        if (!cancelled) later(finish, 250)
        return
      }
      let launchAt = 0
      const flights: Promise<void>[] = []
      for (let i = 0; i < REGIONS.length; i++) {
        launchAt += LAUNCH_GAPS[i]
        const spec = REGIONS[i]
        const delay = launchAt
        flights.push((async () => { await sleep(delay); if (!cancelled) await workCursor(spec) })())
      }
      await Promise.all(flights)
      if (!cancelled) later(finish, 250)
    }
    void sequence()
    return () => {
      window.removeEventListener('keydown', onKey)
      observerRef.current?.disconnect()
      observerRef.current = null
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
              SWARM {String(placed).padStart(2, '0')}/{String(total).padStart(2, '0')}
              {readout ? ` · ${readout}` : ''}
            </span>
          </div>
          <button type="button" className="intro-skip font-ledger" onClick={() => cancelRef.current?.()}>
            SKIP 跳過
          </button>
        </>
      )}
    </>
  )
}
