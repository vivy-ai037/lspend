import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import {
  fetchByCategory,
  fetchMonthly,
  fetchSummary,
  fetchTransactions,
} from '../api'
import {
  CATEGORY_META,
  CATEGORY_NAMES,
  PAYMENT_METHODS,
} from '../categories'
import ChangeBadge from '../components/ChangeBadge'
import { dateHeader, fmtHKD, fmtOrig, fmtTime, monthLabel } from '../format'
import type { ByCategory, MonthlyPoint, Summary, Transaction } from '../types'

const card =
  'rounded-none bg-[#fbfcfc] p-4 sm:p-6 lg:p-7'
const PAGE_SIZE = 30
const inputCls =
  'w-full rounded-lg border border-[#d3dade] bg-white min-h-11 px-3.5 py-2.5 text-base sm:text-sm text-[#596168] placeholder:text-[#7f8890] transition focus:outline-none focus:ring-2 focus:ring-[#707a82]/25'

interface DateGroup {
  date: string
  subtotal: number
  items: Transaction[]
}

function groupByDate(rows: Transaction[]): DateGroup[] {
  const map = new Map<string, Transaction[]>()
  for (const t of rows) {
    const list = map.get(t.date)
    if (list) list.push(t)
    else map.set(t.date, [t])
  }
  return [...map.entries()]
    .map(([date, items]) => ({
      date,
      subtotal: items.reduce((sum, t) => sum + t.amount_hkd, 0),
      items: items
        .slice()
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

interface DonutSegment {
  name: string
  icon: string
  color: string
  frac: number
  start: number
  angle: number
  radius: number
}

// 分類圓環用 CSS conic-gradient 畫，唔用 SVG
function CategoryDonut({
  data,
  total,
  month,
}: {
  data: { name: string; value: number; color: string }[]
  total: number
  month: string
}) {
  let acc = 0
  const segments: DonutSegment[] = data.map((d) => {
    const frac = total > 0 ? d.value / total : 0
    const seg: DonutSegment = {
      name: d.name,
      icon: CATEGORY_META[d.name]?.icon ?? '📦',
      color: d.color,
      frac,
      start: acc,
      angle: -90 + (acc + frac / 2) * 360,
      radius: 41,
    }
    acc += frac
    return seg
  })

  const GAP = 24
  for (let i = 1; i < segments.length; i++) {
    if (segments[i].angle < segments[i - 1].angle + GAP) {
      segments[i].angle = segments[i - 1].angle + GAP
    }
  }
  if (
    segments.length > 1 &&
    segments[segments.length - 1].angle > segments[0].angle + 360 - GAP
  ) {
    segments[segments.length - 1].angle = segments[0].angle + 360 - GAP
    for (let i = segments.length - 2; i >= 0; i--) {
      if (segments[i].angle > segments[i + 1].angle - GAP) {
        segments[i].angle = segments[i + 1].angle - GAP
      }
    }
  }
  segments.forEach((seg, i) => {
    seg.radius =
      i > 0 && seg.angle - segments[i - 1].angle < 34
        ? segments[i - 1].radius === 41
          ? 47.5
          : 41
        : 41
  })

  const stops: string[] = []
  segments.forEach((seg) => {
    const a = (seg.start * 100).toFixed(2)
    const b = ((seg.start + seg.frac) * 100).toFixed(2)
    const gapEnd = Math.min(100, (seg.start + seg.frac) * 100 + 0.5).toFixed(2)
    stops.push(`${seg.color} ${a}% ${b}%`)
    stops.push(`#fbfcfc ${b}% ${gapEnd}%`)
  })

  const ariaLabel =
    '分類佔比圓環圖：' +
    segments
      .map((seg) => `${seg.name} ${(seg.frac * 100).toFixed(1)}%`)
      .join('、')

  return (
    <div
      className="relative mx-auto aspect-square max-w-full"
      style={{ width: 'min(300px, 92vw)' }}
      role="img"
      aria-label={ariaLabel}
    >
      <div
        className="absolute inset-[19%] rounded-full bg-[#e2e7e9]"
        style={{
          background: segments.length
            ? `conic-gradient(from -90deg, ${stops.join(',')})`
            : undefined,
        }}
      />
      <div className="absolute inset-[29.5%] rounded-full bg-[#fbfcfc]" />
      {segments.map((seg) => {
        const mid = (seg.angle * Math.PI) / 180
        const x = 50 + seg.radius * Math.cos(mid)
        const y = 50 + seg.radius * Math.sin(mid)
        return (
          <span
            key={seg.name}
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-[#fbfcfc] px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-[#596168]"
            style={{ left: `${x.toFixed(1)}%`, top: `${y.toFixed(1)}%` }}
          >
            <span
              className="mr-1.5 inline-block h-2 w-2 align-[-1px]"
              style={{ backgroundColor: seg.color }}
            />
            {seg.icon} {(seg.frac * 100).toFixed(1)}%
          </span>
        )
      })}
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <div className="text-xl font-bold tabular-nums tracking-tight text-[#596168]">
          HK${Math.round(total).toLocaleString('zh-HK')}
        </div>
        <div className="mt-0.5 text-[11px] tracking-[0.1em] text-[#68727a]">
          {monthLabel(month)}
        </div>
      </div>
    </div>
  )
}

// 統計小卡片
function StatCard({ label, value, unit }: { label: string; value: number | string; unit?: string }) {
  return (
    <div className="bg-[#fafafa] rounded-xl p-3 border border-[#e2e7e9]">
      <p className="text-[10px] text-[#7f8890] uppercase tracking-wider font-semibold">{label}</p>
      <p className="text-lg font-bold text-[#596168] mt-1">
        {typeof value === 'number' ? value.toLocaleString('zh-HK') : value}{unit ?? ''}
      </p>
    </div>
  )
}

export default function Overview({
  month,
  onSelectMonth,
}: {
  month: string
  onSelectMonth: (month: string) => void
}) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [byCategory, setByCategory] = useState<ByCategory[]>([])
  const [monthly, setMonthly] = useState<MonthlyPoint[]>([])

  const [category, setCategory] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [merchant, setMerchant] = useState('')
  const [rows, setRows] = useState<Transaction[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)

  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setError(null)
    Promise.all([fetchSummary(month), fetchByCategory(month)])
      .then(([s, c]) => {
        if (cancelled) return
        setSummary(s)
        setByCategory(c)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      cancelled = true
    }
  }, [month])

  useEffect(() => {
    fetchMonthly()
      .then(setMonthly)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      )
  }, [])

  // 篩選條件變動時重設分頁
  useEffect(() => {
    setPage(0)
    setHasMore(true)
    setRows([])
  }, [month, category, paymentMethod, merchant])

  useEffect(() => {
    let cancelled = false
    setError(null)
    const offset = page * PAGE_SIZE
    fetchTransactions(
      {
        month,
        category,
        payment_method: paymentMethod,
        merchant,
      },
      PAGE_SIZE + 1,
      offset,
    )
      .then((data) => {
        if (!cancelled) {
          const next = data.slice(0, PAGE_SIZE)
          setRows((prev) => (page === 0 ? next : [...prev, ...next]))
          setHasMore(data.length > PAGE_SIZE)
          setLoadingMore(false)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e))
          setLoadingMore(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [month, category, paymentMethod, merchant, page])

  const pieData = useMemo(
    () =>
      byCategory.map((d) => ({
        name: d.category,
        value: d.total_hkd,
        color: CATEGORY_META[d.category]?.color ?? '#8b959d',
      })),
    [byCategory],
  )

  const barData = useMemo(
    () =>
      monthly.map((d) => ({
        ...d,
        label: `${Number(d.month.slice(5))}月`,
      })),
    [monthly],
  )

  const groups = useMemo(() => groupByDate(rows), [rows])

  const total = summary?.month_total_hkd ?? 0
  const change = summary?.change_pct ?? null
  const topCategory = byCategory.length > 0 ? byCategory[0].category : '—'
  const dailyAvg = total / 30

  return (
    <div className="space-y-5 sm:space-y-6">
      {error && (
        <div className="rounded-xl bg-white px-4 py-3 text-sm text-[#596168]">
          載入失敗：{error}
        </div>
      )}

      {/* 頂部主卡片 + 統計卡 */}
      <section className="bg-[#fafafa] rounded-2xl p-6 sm:p-8 border border-[#e2e7e9]/50 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 lg:gap-8">
          <div className="flex-1">
            <p className="text-sm font-medium tracking-[0.2em] text-[#68727a] uppercase">
              {monthLabel(month)} 總支出
            </p>
            <div className="flex items-baseline gap-2 mt-1.5 sm:mt-2">
              <span className="text-5xl sm:text-6xl font-black tracking-tight text-[#596168]">
                {fmtHKD(total)}
              </span>
              <ChangeBadge changePct={change} />
            </div>
            <p className="text-sm text-[#68727a] mt-2 sm:mt-3">
              上月 {fmtHKD(summary?.prev_total_hkd ?? 0)}（{summary?.prev_month ?? '—'}）
            </p>
          </div>
          <div className="w-full sm:w-auto grid grid-cols-3 gap-3 sm:gap-4 mt-4 sm:mt-0">
            <StatCard label="支出筆數" value={rows.length} unit="筆" />
            <StatCard label="日均支出" value={Math.round(dailyAvg)} />
            <StatCard label="最大分類" value={topCategory} />
          </div>
        </div>
      </section>

      {/* 圖表區 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 分類佔比 */}
        <section className="min-w-0 rounded-2xl bg-[#fbfcfc] p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#596168]">
                分類佔比
              </h2>
              <p className="text-[10px] text-[#707a82] mt-1">
                搓分類即刻篩選下面明細
              </p>
            </div>
          </div>
          {pieData.length === 0 ? (
            <p className="py-16 text-center text-sm text-[#707a82]">
              本月未有支出
            </p>
          ) : (
            <div className="flex flex-col lg:flex-row lg:items-start gap-6">
              <div className="mx-auto shrink-0 lg:mx-0" style={{ width: 'min(260px, 80vw)' }}>
                <CategoryDonut data={pieData} total={total} month={month} />
              </div>
              <ul className="min-w-0 flex-1 space-y-2.5">
                {byCategory.map((d) => {
                  const meta = CATEGORY_META[d.category] ?? {
                    icon: '📦',
                    color: '#8b959d',
                  }
                  const pct = total > 0 ? (d.total_hkd / total) * 100 : 0
                  return (
                    <li key={d.category} className="group">
                      <button type="button" onClick={() => setCategory(category === d.category ? '' : d.category)} className="block w-full text-left" aria-pressed={category === d.category}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                          <span className="text-sm font-medium text-[#596168] truncate">
                            {meta.icon} {d.category}
                          </span>
                        </div>
                        <div className="text-right hidden sm:block">
                          <span className="text-sm font-medium text-[#596168]">
                            {fmtHKD(d.total_hkd)}
                          </span>
                          <span className="text-[10px] text-[#7f8890] block mt-0.5">
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#707a82]/10">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: meta.color,
                          }}
                        />
                      </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>

        {/* 趨勢圖 - 近 12 個月 */}
        <section className="min-w-0 rounded-2xl bg-[#fbfcfc] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#596168]">
                近 12 個月趨勢
              </h2>
              <p className="text-[10px] text-[#707a82] mt-1">
                搓任何一條柱跳去嗰個月
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barData}
                margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
                animationDuration={0}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(112,122,130,0.18)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#68727a', fontSize: 12 }}
                  axisLine={{ stroke: '#596168' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#68727a', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <defs>
                  <linearGradient id="spendBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#596168" />
                    <stop offset="100%" stopColor="#8b959d" />
                  </linearGradient>
                </defs>
                <Bar dataKey="total_hkd" fill="url(#spendBar)" radius={[8, 8, 2, 2]} maxBarSize={42} isAnimationActive={false} cursor="pointer" onClick={(data: { month?: string }) => { if (data?.month) onSelectMonth(data.month) }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 明細區 */}
      <section id="transactions" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#596168]">明細</h2>
        </div>

        {/* 篩選列 */}
        <div className="grid grid-cols-1 gap-3 bg-[#fbfcfc] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3 border border-[#e2e7e9]/50 rounded-xl">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#68727a]">分類</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputCls}
            >
              <option value="">全部</option>
              {CATEGORY_NAMES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].icon} {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#68727a]">付款方式</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className={inputCls}
            >
              <option value="">全部</option>
              {PAYMENT_METHODS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#68727a]">商家搜尋</span>
            <input
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="輸入關鍵字…"
              className={inputCls}
            />
          </label>
        </div>

        <p className="text-sm text-[#707a82]">共 {rows.length} 筆</p>

        {groups.length === 0 ? (
          <div className="bg-[#fbfcfc] py-16 text-center text-[#707a82] rounded-xl">
            未有支出紀錄
          </div>
        ) : (
          <>
            {/* 手機：卡片式列表 */}
            <div className="space-y-6 lg:hidden">
              {groups.map((g) => (
                <section key={g.date}>
                  <h3 className="mb-3 text-sm font-semibold text-[#596168]">
                    {dateHeader(g.date)} · 當日小計 {fmtHKD(g.subtotal)}
                  </h3>
                  <ul className="space-y-3">
                    {g.items.map((t) => {
                      const meta = CATEGORY_META[t.category] ?? {
                        icon: '📦',
                        color: '#8b959d',
                      }
                      return (
                        <li
                          key={t.id}
                          className="bg-[#fafafa] rounded-xl p-4 border border-[#e2e7e9]/50"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="text-sm font-medium text-[#596168] truncate">
                                {t.merchant}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-bold text-[#596168]">
                                {fmtHKD(t.amount_hkd)}
                              </span>
                              <span className="text-[10px] text-[#7f8890] block mt-0.5">
                                {t.payment_method}
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-3">
                            <span className="text-[10px] text-[#707a82]">
                              {t.date}
                              {fmtTime(t) && ` · ${fmtTime(t)}`}
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#707a82]/10 text-[10px] font-medium text-[#596168]"
                            >
                              {meta.icon} {t.category}
                            </span>
                          </div>
                          {t.note && (
                            <p className="mt-2 break-words text-xs text-[#707a82]">
                              {t.note}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>

            {/* 電腦／平板：table */}
            <div className="hidden overflow-x-auto bg-[#fbfcfc] lg:block border border-[#e2e7e9]/50 rounded-xl">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#707a82]/[0.04] text-xs uppercase tracking-wider text-[#596168]">
                  <tr>
                    <th className="px-4 py-3">日期</th>
                    <th className="px-4 py-3">商家</th>
                    <th className="px-4 py-3">分類</th>
                    <th className="px-4 py-3 text-right">原幣金額</th>
                    <th className="px-4 py-3 text-right">港紙金額</th>
                    <th className="px-4 py-3">付款方式</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <Fragment key={g.date}>
                      <tr className="bg-[#707a82]/[0.06]">
                        <td
                          colSpan={6}
                          className="px-4 py-2 text-xs font-semibold text-[#596168]"
                        >
                          {dateHeader(g.date)} · 當日小計 {fmtHKD(g.subtotal)}
                        </td>
                      </tr>
                      {g.items.map((t) => {
                        const meta = CATEGORY_META[t.category] ?? {
                          icon: '📦',
                          color: '#8b959d',
                        }
                        return (
                          <tr
                            key={t.id}
                            className="transition-colors hover:bg-[#707a82]/[0.06]"
                          >
                            <td className="whitespace-nowrap px-4 py-3 text-[#596168]">
                              <div>{t.date}</div>
                              {fmtTime(t) && (
                                <div className="text-[10px] text-[#707a82] mt-0.5">
                                  {fmtTime(t)}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="max-w-[200px]">
                                <div className="truncate font-medium text-[#596168]">
                                  {t.merchant}
                                </div>
                                {t.merchant_raw &&
                                  t.merchant_raw !== t.merchant && (
                                  <div className="truncate text-xs text-[#707a82]">
                                    {t.merchant_raw}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-[#596168]">
                              {meta.icon} {t.category}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[#596168]">
                              {fmtOrig(t.amount_orig, t.currency)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-[#596168]">
                              {fmtHKD(t.amount_hkd)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-[#596168]">
                              {t.payment_method}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3"></td>
                          </tr>
                        )
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {rows.length > 0 && hasMore && (
          <div className="flex justify-center py-4">
            <button
              type="button"
              onClick={() => {
                setLoadingMore(true)
                setPage((p) => p + 1)
              }}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#e2e7e9] bg-[#fbfcfc] text-[#596168] text-sm font-medium transition hover:bg-[#707a82]/10 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingMore ? '載入中…' : '顯示更多'}
              {!loadingMore && ' ▸'}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
