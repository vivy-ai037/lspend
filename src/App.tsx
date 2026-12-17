import { useEffect, useState } from 'react'
import Overview from './pages/Overview'
import CursorSwarmIntro from './components/CursorSwarmIntro'
import { currentMonth, monthLabel, shiftMonth } from './format'

export type ViewTab = 'all' | 'analytics' | 'records'
export type UiTheme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'lspend_yorha_theme'

export default function App() {
  const [month, setMonth] = useState(currentMonth())
  const [activeTab, setActiveTab] = useState<ViewTab>('all')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [theme, setTheme] = useState<UiTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY)
      return saved === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // ignore storage quota errors
    }
  }, [theme])

  const [introRun, setIntroRun] = useState(0)
  const [introActive, setIntroActive] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const replayIntro = () => {
    window.scrollTo({ top: 0 })
    setIntroActive(true)
    setIntroRun((r) => r + 1)
  }

  const resetToCurrent = () => {
    setMonth(currentMonth())
  }

  return (
    <div className={`min-h-screen overflow-x-clip${introActive ? ' intro-active' : ''}`}>

      {/* ================= Main Area ================= */}
      <div className="min-h-screen overflow-x-clip">
        {/* Top Status Strip */}
        <div
          data-intro="status"
          className="border-b px-4 py-1.5 text-[11px] font-ledger tracking-wider"
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--ink-muted)',
          }}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <span data-intro-anchor="status" data-intro-piece="SYS" data-intro-kind="text">SYS // </span>
              <strong data-intro-piece="NORMAL" data-intro-kind="text" style={{ color: 'var(--ink-secondary)' }}>NORMAL</strong>
              <span data-intro-piece="POD-042" data-intro-kind="text" className="hidden sm:inline">POD-042 // SYNCED</span>
              <span data-intro-piece="MODE" data-intro-kind="text">MODE // {theme === 'dark' ? 'DARK_GREYSCALE' : 'LIGHT_PAPER'}</span>
            </div>
            <div data-intro-piece="CYCLE" data-intro-kind="text" className="font-ledger">
              CYCLE: <span style={{ color: 'var(--ink-secondary)' }}>{monthLabel(month)}</span>
            </div>
          </div>
        </div>

        {/* Header */}
        <header
          data-intro="header"
          className="border-b px-4 py-3"
          style={{
            borderColor: 'var(--border-main)',
          }}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-4">
              <div className="flex flex-col gap-1">
                <span data-intro-anchor="header" data-intro-piece="L.S.P.E.N.D" data-intro-kind="text" className="block text-lg font-extrabold tracking-tight font-ledger leading-none">
                  L.S.P.E.N.D
                </span>
                <span data-intro-piece="YoRHa Ledger Unit" data-intro-kind="text" className="mt-[2px] block text-[10px] font-ledger tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
                  YoRHa Ledger Unit
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* View tabs (moved from the deleted left rail) */}
              <div className="flex items-center border" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)' }} role="group" aria-label="View Tabs">
                {[
                  { id: 'all', code: '01', label: 'ALL' },
                  { id: 'analytics', code: '02', label: 'ANALYTICS' },
                  { id: 'records', code: '03', label: 'ARCHIVE' },
                ].map((tab) => {
                  const active = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-intro-piece={`TAB ${tab.code}`}
                      data-intro-kind="button"
                      onClick={() => setActiveTab(tab.id as ViewTab)}
                      className="px-2.5 py-1.5 text-[11px] font-ledger font-bold tracking-wider transition"
                      style={{
                        backgroundColor: active ? 'var(--sel-bg)' : 'transparent',
                        color: active ? 'var(--sel-ink)' : 'var(--ink-secondary)',
                      }}
                      aria-label={tab.label}
                    >
                      {active ? '■ ' : ''}{tab.code}
                    </button>
                  )
                })}
              </div>

              <button type="button" data-intro-piece="REPLAY INTRO" data-intro-kind="button" onClick={replayIntro} className="border px-3 py-1.5 text-[11px] font-ledger font-bold tracking-wider yorha-invert-hover" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)' }} aria-label="重播載入動畫">
                ◇ REPLAY INTRO
              </button>

              {/* Theme */}
              <div className="flex items-center border" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)' }} role="group" aria-label="Theme Switcher">
                <button type="button" data-intro-piece="DARK" data-intro-kind="button" onClick={() => setTheme('dark')} className="px-2.5 py-1.5 text-[11px] font-ledger font-bold tracking-wider transition" style={{ backgroundColor: theme === 'dark' ? 'var(--sel-bg)' : 'transparent', color: theme === 'dark' ? 'var(--sel-ink)' : 'var(--ink-secondary)' }}>
                  {theme === 'dark' ? '■ ' : ''}DARK
                </button>
                <button type="button" data-intro-piece="LIGHT" data-intro-kind="button" onClick={() => setTheme('light')} className="border-l px-2.5 py-1.5 text-[11px] font-ledger font-bold tracking-wider transition" style={{ borderColor: 'var(--border-main)', backgroundColor: theme === 'light' ? 'var(--sel-bg)' : 'transparent', color: theme === 'light' ? 'var(--sel-ink)' : 'var(--ink-secondary)' }}>
                  {theme === 'light' ? '■ ' : ''}LIGHT
                </button>
              </div>

              <button type="button" data-intro-piece="NOW" data-intro-kind="button" onClick={resetToCurrent} className="border px-3 py-1.5 text-[11px] font-ledger font-bold tracking-wider yorha-invert-hover" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)', color: 'var(--ink-primary)' }} aria-label="本月">
                NOW
              </button>

              <div className="flex items-center border" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)' }}>
                <button type="button" data-intro-piece="PREV MONTH" data-intro-kind="button" onClick={() => setMonth(shiftMonth(month, -1))} className="grid h-8 w-8 place-items-center text-xs font-ledger yorha-invert-hover" style={{ color: 'var(--ink-primary)' }} aria-label="上個月">
                  ◀
                </button>
                <span data-intro-piece="MONTH" data-intro-kind="text" className="min-w-[78px] border-x px-2 py-1 text-center text-xs font-bold font-ledger" style={{ borderColor: 'var(--border-subtle)' }}>
                  {monthLabel(month)}
                </span>
                <button type="button" data-intro-piece="NEXT MONTH" data-intro-kind="button" onClick={() => setMonth(shiftMonth(month, 1))} className="grid h-8 w-8 place-items-center text-xs font-ledger yorha-invert-hover" style={{ color: 'var(--ink-primary)' }} aria-label="下個月">
                  ▶
                </button>
              </div>

              <button type="button" data-intro-piece="NEW ENTRY" data-intro-kind="button" onClick={() => setIsAddOpen(true)} className="hidden sm:inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs font-ledger font-bold tracking-wider yorha-invert-hover" style={{ backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)', borderColor: 'var(--border-main)' }} aria-label="新增記錄">
                <span>+</span> NEW ENTRY
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Overview
            month={month}
            activeTab={activeTab}
            isAddOpen={isAddOpen}
            onCloseAdd={() => setIsAddOpen(false)}
          />
        </main>

        {/* Mobile FAB */}
        <button type="button" data-intro-hide onClick={() => setIsAddOpen(true)} aria-label="記一筆" className="fixed bottom-5 right-5 z-30 grid h-14 w-14 place-items-center border text-2xl font-ledger font-bold sm:hidden yorha-invert-hover" style={{ backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)', borderColor: 'var(--border-main)' }}>
          +
        </button>
      </div>

      <CursorSwarmIntro run={introRun} onDone={() => setIntroActive(false)} />
    </div>
  )
}