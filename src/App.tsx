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
      {/* ================= Left Command Rail ================= */}
      <aside
        data-intro="rail"
        className="fixed inset-y-0 left-0 z-40 w-20 border-r"
        style={{
          backgroundColor: 'var(--bg-panel-alt)',
          borderColor: 'var(--border-main)',
        }}
      >
        <div className="flex flex-col items-center justify-between h-full p-4">
          <div className="flex flex-col items-center gap-4">
            {/* Brand mark */}
            <div
              data-intro-anchor="rail"
              data-intro-step="1"
              data-intro-pop
              className="grid h-10 w-10 place-items-center border text-base font-black font-ledger"
              style={{
                backgroundColor: 'var(--sel-bg)',
                color: 'var(--sel-ink)',
                borderColor: 'var(--border-main)',
              }}
            >
              S
            </div>
            <nav data-intro-step="2" data-intro-pop-children className="flex flex-col gap-1">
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
                    onClick={() => setActiveTab(tab.id as ViewTab)}
                    className="grid h-10 w-10 place-items-center border text-xs font-ledger font-bold tracking-wider transition"
                    style={{
                      borderColor: 'var(--border-main)',
                      backgroundColor: active ? 'var(--sel-bg)' : 'transparent',
                      color: active ? 'var(--sel-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {active ? '■' : ''}
                    {tab.code}
                  </button>
                )
              })}
            </nav>
          </div>

          <div data-intro-step="3" data-intro-pop-children className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="grid h-10 w-10 place-items-center border text-xl font-ledger font-bold yorha-invert-hover"
              style={{
                backgroundColor: 'var(--sel-bg)',
                color: 'var(--sel-ink)',
                borderColor: 'var(--border-main)',
              }}
              aria-label="新增記錄"
            >
              +
            </button>
            <button
              type="button"
              onClick={resetToCurrent}
              className="grid h-10 w-10 place-items-center border text-xs font-ledger yorha-invert-hover"
              style={{
                borderColor: 'var(--border-main)',
                color: 'var(--ink-primary)',
              }}
              aria-label="本月"
            >
              NOW
            </button>
          </div>
        </div>
      </aside>

      {/* ================= Main Area ================= */}
      <div className="ml-20 min-h-screen overflow-x-clip">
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
              <span data-intro-anchor="status" data-intro-step="1" data-intro-decode>SYS // </span>
              <strong style={{ color: 'var(--ink-secondary)' }}>NORMAL</strong>
              <span className="hidden sm:inline">POD-042 // SYNCED</span>
              <span>MODE // {theme === 'dark' ? 'DARK_GREYSCALE' : 'LIGHT_PAPER'}</span>
            </div>
            <div data-intro-step="2" data-intro-pop className="font-ledger">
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
                <span data-intro-anchor="header" data-intro-step="1" data-intro-decode className="block text-lg font-extrabold tracking-tight font-ledger leading-none">
                  L.S.P.E.N.D
                </span>
                <span className="mt-[2px] block text-[10px] font-ledger tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
                  YoRHa Ledger Unit
                </span>
              </div>
            </div>

            <div data-intro-step="2" data-intro-pop-children className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={replayIntro} className="border px-3 py-1.5 text-[11px] font-ledger font-bold tracking-wider yorha-invert-hover" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)' }} aria-label="重播載入動畫">
                ◇ REPLAY INTRO
              </button>

              {/* Theme */}
              <div className="flex items-center border" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)' }} role="group" aria-label="Theme Switcher">
                <button type="button" onClick={() => setTheme('dark')} className="px-2.5 py-1.5 text-[11px] font-ledger font-bold tracking-wider transition" style={{ backgroundColor: theme === 'dark' ? 'var(--sel-bg)' : 'transparent', color: theme === 'dark' ? 'var(--sel-ink)' : 'var(--ink-secondary)' }}>
                  {theme === 'dark' ? '■ ' : ''}DARK
                </button>
                <button type="button" onClick={() => setTheme('light')} className="border-l px-2.5 py-1.5 text-[11px] font-ledger font-bold tracking-wider transition" style={{ borderColor: 'var(--border-main)', backgroundColor: theme === 'light' ? 'var(--sel-bg)' : 'transparent', color: theme === 'light' ? 'var(--sel-ink)' : 'var(--ink-secondary)' }}>
                  {theme === 'light' ? '■ ' : ''}LIGHT
                </button>
              </div>

              <button type="button" onClick={resetToCurrent} className="border px-3 py-1.5 text-xs font-semibold yorha-invert-hover" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)', color: 'var(--ink-primary)' }} aria-label="本月">
                今個月
              </button>

              <div className="flex items-center border" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-panel-alt)' }}>
                <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="grid h-8 w-8 place-items-center text-xs font-ledger yorha-invert-hover" style={{ color: 'var(--ink-primary)' }} aria-label="上個月">
                  ◀
                </button>
                <span className="min-w-[78px] border-x px-2 py-1 text-center text-xs font-bold font-ledger" style={{ borderColor: 'var(--border-subtle)' }}>
                  {monthLabel(month)}
                </span>
                <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="grid h-8 w-8 place-items-center text-xs font-ledger yorha-invert-hover" style={{ color: 'var(--ink-primary)' }} aria-label="下個月">
                  ▶
                </button>
              </div>

              <button type="button" onClick={() => setIsAddOpen(true)} className="hidden sm:inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs font-ledger font-bold tracking-wider yorha-invert-hover" style={{ backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)', borderColor: 'var(--border-main)' }} aria-label="新增記錄">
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