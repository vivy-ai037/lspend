import { useState } from 'react'
import Overview from './pages/Overview'
import { currentMonth, monthLabel, shiftMonth } from './format'

export default function App() {
  const [month, setMonth] = useState(currentMonth())

  const resetToCurrent = () => {
    setMonth(currentMonth())
  }

  return (
    <div className="min-h-screen overflow-x-clip text-[#596168]">
      <header className="sticky top-0 z-20 bg-[#edf0f1]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#707a82] text-lg font-black text-[#edf0f1]">
              S
            </span>
            <span className="leading-tight">
              <span className="block text-xl font-extrabold tracking-tight text-[#596168]">
                L.S.P.E.N.D
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={resetToCurrent}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#e2e7e9] bg-white text-[#68727a] transition hover:bg-[#707a82]/10"
              aria-label="今個月"
            >
              今個月
            </button>
            <div className="flex items-center gap-1 rounded-full border border-[#e2e7e9] bg-white p-1">
              <button
                type="button"
                onClick={() => setMonth(shiftMonth(month, -1))}
                className="grid h-10 w-10 sm:h-9 sm:w-9 place-items-center rounded-full text-[#596168] transition hover:bg-[#707a82] hover:text-[#edf0f1] active:scale-95"
                aria-label="上個月"
              >
                ◀
              </button>
              <span className="min-w-[80px] text-center text-sm font-semibold text-[#596168]">
                {monthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth(shiftMonth(month, 1))}
                className="grid h-10 w-10 sm:h-9 sm:w-9 place-items-center rounded-full text-[#596168] transition hover:bg-[#707a82] hover:text-[#edf0f1] active:scale-95"
                aria-label="下個月"
              >
                ▶
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <Overview month={month} onSelectMonth={setMonth} />
      </main>
    </div>
  )
}
