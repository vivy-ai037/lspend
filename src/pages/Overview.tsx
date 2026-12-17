import { useMemo, useState, useEffect, useRef } from 'react'
import type { ViewTab } from '../App'
import { monthLabel } from '../format'
import {
  fetchTransactions,
  fetchSummary,
  fetchByCategory,
  fetchDailyLast30Days,
  fetchDailyLimit,
} from '../api'
import type {
  Transaction,
  Summary,
  ByCategory,
  DailyPoint,
  DailyLimit,
} from '../types'

interface OverviewProps {
  month: string
  activeTab?: ViewTab
  isAddOpen?: boolean
  onCloseAdd?: () => void
}

interface ExpenseRecord {
  id: number
  code: string
  title: string
  category: string
  date: string
  amount: number
  isFixed: number
}

interface DailyGroup {
  date: string
  displayDate: string
  items: ExpenseRecord[]
  total: number
}

const DEFAULT_SALARY = 19200

function useCountUp(end: number, duration = 800): number {
  const [count, setCount] = useState(0)
  const endRef = useRef(end)
  endRef.current = end

  useEffect(() => {
    let startTime: number
    let frame: number
    const start = count

    function animate(timestamp: number) {
      if (!startTime) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setCount(Math.floor(start + (endRef.current - start) * eased))
      if (progress < 1) {
        frame = requestAnimationFrame(animate)
      }
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [end, duration, count])

  return count
}

function CornerMarks() {
  return (
    <>
      <span
        className="absolute top-0 left-0 w-1 h-1 border-t border-l"
        style={{ borderColor: 'var(--border-main)' }}
      />
      <span
        className="absolute top-0 right-0 w-1 h-1 border-t border-r"
        style={{ borderColor: 'var(--border-main)' }}
      />
      <span
        className="absolute bottom-0 left-0 w-1 h-1 border-b border-l"
        style={{ borderColor: 'var(--border-main)' }}
      />
      <span
        className="absolute bottom-0 right-0 w-1 h-1 border-b border-r"
        style={{ borderColor: 'var(--border-main)' }}
      />
    </>
  )
}

export default function Overview({
  month,
  activeTab = 'all',
  isAddOpen = false,
  onCloseAdd,
}: OverviewProps) {
  const [records, setRecords] = useState<ExpenseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summaryData, setSummaryData] = useState<Summary | null>(null)
  const [categoryData, setCategoryData] = useState<ByCategory[]>([])
  const [dailyData, setDailyData] = useState<DailyPoint[]>([])
  const [dailyLimit, setDailyLimit] = useState<DailyLimit | null>(null)
  const [salary, setSalary] = useState<number>(DEFAULT_SALARY)
  const [selectedCategory, setSelectedCategory] = useState<string>('全部')
  const [titleInput, setTitleInput] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [categoryInput, setCategoryInput] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const [txs, summ, cats, dailies, limit] = await Promise.all([
          fetchTransactions({ month }),
          fetchSummary(month),
          fetchByCategory(month),
          fetchDailyLast30Days(),
          fetchDailyLimit(salary, month),
        ])
        if (cancelled) return

        const mappedRecords: ExpenseRecord[] = txs.map((tx: Transaction) => ({
          id: tx.id,
          code: `LOG-${tx.id}`,
          title: tx.merchant,
          category: tx.category || '其他',
          date: tx.date.slice(5).replace('-', '/'),
          amount: tx.amount_hkd,
          isFixed: tx.is_fixed,
        }))

        setRecords(mappedRecords)
        setSummaryData(summ)
        setCategoryData(cats)
        setDailyData(dailies)
        setDailyLimit(limit)
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || '載入失敗')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [month, salary])

  const showAnalytics = activeTab === 'all' || activeTab === 'analytics'
  const showRecords = activeTab === 'all' || activeTab === 'records'

  const filteredRecords = useMemo(() => {
    if (selectedCategory === '全部') return records
    return records.filter((item) => item.category === selectedCategory)
  }, [records, selectedCategory])

  const dailyGroups = useMemo((): DailyGroup[] => {
    const groups: Record<string, ExpenseRecord[]> = {}
    filteredRecords.forEach((item) => {
      const key = item.date
      if (!groups[key]) groups[key] = []
      groups[key].push(item)
    })
    return Object.entries(groups)
      .map(([date, items]) => ({
        date,
        displayDate: date,
        items,
        total: items.reduce((sum, i) => sum + i.amount, 0),
      }))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [filteredRecords])

  const totalOutflow = summaryData?.month_total_hkd ?? 0
  const entriesCount = records.length
  const peakDaily = useMemo(
    () =>
      dailyData.length > 0
        ? Math.max(...dailyData.map((d) => d.total_hkd))
        : 0,
    [dailyData]
  )

  const baseDailyLimit = dailyLimit?.base_daily_limit ?? 0
  const dailyAvailable = dailyLimit?.daily_available ?? 0
  const cumulativeSurplus = dailyLimit?.cumulative_surplus ?? 0
  const monthFixedTotal = dailyLimit?.month_fixed_total ?? 0

  const animatedTotalOutflow = useCountUp(totalOutflow)
  const animatedEntriesCount = useCountUp(entriesCount, 600)
  const animatedPeakDaily = useCountUp(peakDaily)
  const animatedDailyAvailable = useCountUp(dailyAvailable)
  const animatedBaseDailyLimit = useCountUp(baseDailyLimit)
  const animatedCumulativeSurplus = useCountUp(cumulativeSurplus)
  const animatedMonthFixedTotal = useCountUp(monthFixedTotal)
  const budgetPct = salary > 0 ? Math.min((monthFixedTotal / salary) * 100, 100) : 0

  const chartCategories = useMemo(() => {
    if (categoryData.length === 0) return []
    const total = categoryData.reduce((sum, c) => sum + c.total_hkd, 0)
    let cumStart = 0
    return categoryData.map((c, i) => {
      const percent = total > 0 ? Math.round((c.total_hkd / total) * 100) : 0
      const entry = {
        name: c.category,
        code: `CAT-${String(i + 1).padStart(2, '0')}`,
        amount: c.total_hkd,
        percent,
        cumStart,
      }
      cumStart += percent
      return entry
    })
  }, [categoryData])

  const selectedCatData = chartCategories.find((c) => c.name === selectedCategory)
  const isAllSelected = selectedCategory === '全部'
  const selectedCatPct = isAllSelected ? 100 : (selectedCatData?.percent ?? 0)
  const selectedCatName = isAllSelected ? '全部' : (selectedCatData?.name ?? '全部')
  const selectedCatAmount = isAllSelected ? totalOutflow : (selectedCatData?.amount ?? 0)
  const catColorMap = [
    '#7c83a8',
    '#8da9a4',
    '#6d9a98',
    '#c9a88a',
    '#a892b8',
    '#8fc3b3',
    '#d9b36f',
    '#b07aa1',
    '#e0a458',
  ];
  const selectedCatIndex = isAllSelected ? 0 : chartCategories.findIndex((c) => c.name === selectedCategory)
  const selectedCatColor = selectedCatIndex >= 0 ? catColorMap[selectedCatIndex % catColorMap.length] : '--accent-slate'

  const dailySeries = useMemo(
    () =>
      dailyData.map((d) => ({
        day: d.date.slice(-2),
        value: d.total_hkd,
      })),
    [dailyData]
  )

  const maxDaily = useMemo(
    () => Math.max(...dailySeries.map((d) => d.value), 1),
    [dailySeries]
  )

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault()
    const numericAnswer = Number(amountInput)
    if (!titleInput.trim() || !numericAnswer || numericAnswer <= 0) return

    const nextEntry: ExpenseRecord = {
      id: Date.now(),
      code: `LOG-${Date.now()}`,
      title: titleInput.trim(),
      category: categoryInput || '其他',
      date: new Date().toISOString().slice(5, 10).replace('-', '/'),
      amount: numericAnswer,
      isFixed: 0,
    }
    setRecords((prev) => [nextEntry, ...prev])
    setTitleInput('')
    setAmountInput('')
    setCategoryInput('')
    onCloseAdd?.()
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#596168]">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 border border-t border-dotted animate-spin" />
          <span>SYSTEM BOOTING…</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-red-500 text-center">
        <div className="border border-red-500 bg-red-500/10 p-4">
          <span className="font-ledger">SYSTEM ERROR</span>
          <br />
          <span className="text-xs mt-1">{error}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* ================= Chapter 01: KPI Bento Grid ================= */}
      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-12">
        {/* Hero Card (6 cols) */}
        <div className="relative yorha-panel p-6 lg:col-span-6">
          <CornerMarks />
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest">
              SEC.01 // {monthLabel(month)} TOTAL OUTFLOW
            </span>
            <span className="border px-2 py-0.5 text-[10px] font-ledger font-semibold">
              VS LAST -8.4%
            </span>
          </div>

          <div className="my-6">
            <div className="text-5xl font-extrabold font-ledger tracking-tighter">
              ${animatedTotalOutflow.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>

          <div className="border-t pt-4 flex flex-wrap items-center gap-4 text-xs font-ledger">
            <span style={{ borderColor: 'var(--border-main)' }}>
              ENTRIES: {animatedEntriesCount}
            </span>
            <span style={{ color: 'var(--ink-muted)' }}>╱</span>
            <span>PEAK: {animatedPeakDaily.toLocaleString()}</span>
          </div>
        </div>

        {/* Budget Block Gauge Card (3 cols) */}
        <div className="relative yorha-panel p-6 lg:col-span-3">
          <CornerMarks />
          <div className="flex items-center justify-between">
            <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest">
              SEC.02 // BUDGET
            </span>
            <span className="text-xs font-ledger font-bold">67.6%</span>
          </div>

          <div className="my-6">
            <div className="text-3xl font-extrabold font-ledger">
              ${animatedMonthFixedTotal.toLocaleString()}
            </div>
            <p className="mt-2 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              固定支出總額
            </p>
          </div>

          <div className="grid grid-cols-16 gap-1 mt-6" aria-label="預算刻度">
            {Array.from({ length: 16 }).map((_, idx) => (
              <span
                key={idx}
                className="h-3 border"
                style={{
                  borderColor: 'var(--border-main)',
                  backgroundColor:
                    idx < 11 ? 'var(--sel-bg)' : 'var(--bg-subtle)',
                }}
              />
            ))}
          </div>
        </div>

        {/* Daily Limit Card (3 cols) */}
        <div className="relative yorha-panel p-6 lg:col-span-3">
          <CornerMarks />
          <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest mb-4">
            SEC.03 // DAILY LIMIT
          </span>

          <div className="my-4">
            <div className="text-3xl font-extrabold font-ledger">
              ${animatedDailyAvailable.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <p className="mt-2 text-xs font-ledger" style={{ color: 'var(--ink-secondary)' }}>
              基線: {animatedBaseDailyLimit.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })} / 日
            </p>
          </div>

          <div
            className="border px-3 py-2 text-xs font-ledger"
            style={{
              borderColor:
                cumulativeSurplus < 0
                  ? 'var(--border-danger)'
                  : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-subtle)',
              color: cumulativeSurplus < 0 ? 'var(--ink-danger)' : 'var(--ink-secondary)',
            }}
          >
            {cumulativeSurplus >= 0
              ? `STATUS: SURPLUS +${animatedCumulativeSurplus.toFixed(2)}`
              : `STATUS: DEFICIT ${animatedCumulativeSurplus.toFixed(2)}`}
          </div>
        </div>
      </section>

      <div className="yorha-trim" aria-hidden="true" />

      {/* ================= Chapter 02: Category Proportion ================= */}
      {showAnalytics && (
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Donut Chart */}
          <div className="relative lg:col-span-6 flex flex-col items-center justify-center min-h-[420px]">
            <CornerMarks />
            <div className="relative w-64 h-64 flex items-center justify-center">
              <svg
                className="w-full h-full"
                viewBox="0 0 100 100"
                style={{ transform: 'rotate(-90deg)' }}
              >
                {/* Background ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="var(--border-subtle)"
                  strokeWidth="12"
                  fill="transparent"
                  strokeLinecap="round"
                />
                {/* Multi-segment donut arcs */}
                {chartCategories.map((cat, i) => {
                  const catColor = catColorMap[i % catColorMap.length]
                  return cat.percent > 0 ? (
                    <circle
                      key={cat.name}
                      cx="50"
                      cy="50"
                      r="40"
                      stroke={catColor}
                      strokeWidth="12"
                      fill="transparent"
                      strokeLinecap="round"
                      strokeDasharray={`${cat.percent}, 100`}
                      strokeDashoffset={-cat.cumStart * 3.6}
                    />
                  ) : null
                })}
                {/* Inner label */}
                <foreignObject
                  x="15"
                  y="40"
                  width="70"
                  height="20"
                >
                  <div
                    xmlns="http://www.w3.org/1999/xhtml"
                    className="text-center leading-none"
                    style={{ width: '70px' }}
                  >
                    <div className="text-3xl font-extrabold font-ledger" style={{ color: 'var(--ink-primary)' }}>
                      100%
                    </div>
                  </div>
                </foreignObject>
              </svg>
              <div className="mt-5 text-center">
                <div className="text-[11px] font-ledger font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  ALL CATEGORIES
                </div>
                <div className="text-[9px] font-ledger text-[#596168]">
                  ${totalOutflow.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Category List */}
          <div className="relative lg:col-span-6 flex flex-col min-h-[420px]">
            <CornerMarks />
            <div className="flex items-center justify-between border-b pb-4 mb-6" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest">
                  INDEX // CATEGORIES
                </span>
                <h2 className="font-editorial text-lg font-bold">消費分類佔比</h2>
              </div>
              <span className="text-[10px] font-ledger text-[#596168]">
                TOTAL: ${totalOutflow.toLocaleString()}
              </span>
            </div>

            <div className="space-y-2">
              {chartCategories.map((cat) => (
                <div className="relative border p-3 transition group" key={cat.name}>
                  <CornerMarks className="absolute inset-0 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className="border-0 bg-transparent p-0 w-full flex items-center justify-between gap-4"
                    style={{
                      borderColor: 'var(--border-main)',
                      backgroundColor: selectedCategory === cat.name ? 'var(--bg-hover)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="text-[10px] font-ledger font-bold"
                        style={{ color: catColorMap[chartCategories.indexOf(cat) % catColorMap.length] }}
                      >
                        {cat.code}
                      </span>
                      <span className="text-sm font-ledger" style={{ color: 'var(--ink-primary)' }}>
                        {cat.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 w-32">
                      <div
                        className="h-1 w-20 rounded overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full"
                          style={{
                            width: `${cat.percent}%`,
                            backgroundColor: catColorMap[chartCategories.indexOf(cat) % catColorMap.length],
                            transition: 'width 1s ease-out',
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-ledger font-bold" style={{ color: 'var(--ink-secondary)' }}>
                        {cat.percent}%
                      </span>
                    </div>
                    <span className="text-[10px] font-ledger font-bold" style={{ color: 'var(--ink-muted)' }}>
                      ${cat.amount.toLocaleString()}
                    </span>
                  </button>
                </div>
              ))}
              </div>
            </div>
          </section>
      )}

      {showAnalytics && showRecords && <div className="yorha-trim" aria-hidden="true" />}

      {/* ================= Chapter 03: Transaction Archive ================= */}
      {showRecords && (
        <section className="relative yorha-panel p-6">
          <CornerMarks />
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest">
                ARCHIVE // {selectedCategory.toUpperCase()}
              </span>
              <h2 className="font-editorial text-lg font-bold">交易明細紀錄</h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['全部', ...chartCategories.map((c) => c.name)].map((cat) => {
                const active = selectedCategory === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className="border px-3 py-1 text-xs font-semibold transition"
                    style={{
                      borderColor: 'var(--border-main)',
                      backgroundColor: active ? 'var(--bg-hover)' : 'transparent',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    }}
                  >
                    {active ? '■ ' : ''}
                    {cat}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-4">
            {dailyGroups.map((group) => (
              <div
                key={group.date}
                className="relative border border-l-4 overflow-hidden"
                style={{
                  borderColor: 'var(--border-main)',
                  borderLeftColor: 'var(--ink-secondary)',
                }}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel-alt)' }}>
                  <div className="flex items-center gap-3">
                    <span className="border px-2 py-1 text-[10px] font-ledger font-bold" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--sel-bg)', color: 'var(--sel-ink)' }}>
                      DAY
                    </span>
                    <div>
                      <div className="text-sm font-semibold">{group.displayDate}</div>
                      <div className="text-xs font-ledger" style={{ color: 'var(--ink-muted)' }}>
                        {group.items.length} 筆交易
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold font-ledger" style={{ color: 'var(--ink-primary)' }}>
                      -${group.total.toLocaleString()}
                    </div>
                    <div className="text-xs font-ledger" style={{ color: 'var(--ink-muted)' }}>
                      日總支出
                    </div>
                  </div>
                </div>

                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-4 py-3 transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="border px-2 py-1 text-[10px] font-ledger font-bold" style={{ borderColor: 'var(--border-main)' }}>
                          {item.code}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{item.title}</div>
                          <div className="text-xs font-ledger" style={{ color: 'var(--ink-muted)' }}>
                            {item.category}
                          </div>
                        </div>
                      </div>
                      <div className="text-sm font-extrabold font-ledger" style={{ color: 'var(--ink-danger)' }}>
                        -${item.amount}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {dailyGroups.length === 0 && (
              <div className="text-center py-12 text-[#596168]">
                <div className="text-4xl mb-2 border border-dashed rounded-lg inline-block px-4 py-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  📭
                </div>
                <p className="font-ledger mt-2">無交易紀錄</p>
                <p className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>試試新增一筆支出？</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================= Pod-042 New Entry Modal ================= */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ backgroundColor: 'rgba(0, 0, 0, 0.75)' }}>
          <div className="relative yorha-panel w-full max-w-md p-6">
            <CornerMarks />
            <button
              type="button"
              onClick={onCloseAdd}
              className="absolute top-4 right-4 grid h-8 w-8 place-items-center border text-xs font-ledger"
              style={{ borderColor: 'var(--border-main)' }}
              aria-label="關閉"
            >
              X
            </button>
            <div className="mb-4 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <span className="block text-[10px] font-ledger font-bold uppercase tracking-widest">
                  POD-042 // INPUT STREAM
                </span>
                <h3 className="font-editorial text-lg font-bold">新增支出紀錄</h3>
              </div>
            </div>

            <form onSubmit={handleAddRecord} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-ledger">ITEM / DESCRIPTION</label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="例如：晚餐 · 雲吞麵"
                  className="w-full border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    borderColor: 'var(--border-main)',
                    color: 'var(--ink-primary)',
                  }}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-ledger">AMOUNT (HKD)</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="65"
                    className="w-full border px-3 py-2 text-sm font-ledger outline-none"
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      borderColor: 'var(--border-main)',
                      color: 'var(--ink-primary)',
                    }}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-ledger">CATEGORY</label>
                  <select
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value)}
                    className="w-full border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      borderColor: 'var(--border-main)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {chartCategories.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isFixed"
                  checked={false}
                  onChange={() => {}}
                  className="h-4 w-4 border text-[#707a82] focus:ring-[#707a82]"
                />
                <label htmlFor="isFixed" className="text-xs text-[#68727a] ml-1 font-ledger">
                  固定支出（不計入每日安全線）
                </label>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onCloseAdd}
                  className="border px-4 py-2 text-xs font-ledger"
                  style={{ borderColor: 'var(--border-main)' }}
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="border px-4 py-2 text-xs font-ledger font-bold"
                  style={{
                    backgroundColor: 'var(--sel-bg)',
                    color: 'var(--sel-ink)',
                    borderColor: 'var(--border-main)',
                  }}
                >
                  CONFIRM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}