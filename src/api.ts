import type {
  ByCategory,
  DailyLimit,
  DailyPoint,
  MonthlyPoint,
  Summary,
  Transaction,
} from './types'

const BASE_URL = 'http://127.0.0.1:8000'

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(BASE_URL + path)
  if (!res.ok) {
    throw new Error(`${path} → HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export function fetchTransactions(
  params: Record<string, string>,
  limit?: number,
  offset?: number,
): Promise<Transaction[]> {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v)
  })
  if (limit !== undefined) qs.set('limit', String(limit))
  if (offset !== undefined) qs.set('offset', String(offset))
  const s = qs.toString()
  return getJson<Transaction[]>(`/api/transactions${s ? `?${s}` : ''}`)
}

export function fetchSummary(month: string): Promise<Summary> {
  return getJson<Summary>(`/api/stats/summary?month=${month}`)
}

export function fetchByCategory(month: string): Promise<ByCategory[]> {
  return getJson<ByCategory[]>(`/api/stats/by-category?month=${month}`)
}

export function fetchMonthly(): Promise<MonthlyPoint[]> {
  return getJson<MonthlyPoint[]>('/api/stats/monthly')
}

export function fetchDailyLast30Days(): Promise<DailyPoint[]> {
  return getJson<DailyPoint[]>('/api/stats/daily-last-30-days')
}

export function fetchDailyLimit(
  salary: number,
  month?: string,
  mpfRate?: number,
  savingsRate?: number,
): Promise<DailyLimit> {
  const qs = new URLSearchParams()
  qs.set('salary', String(salary))
  if (month) qs.set('month', month)
  if (mpfRate !== undefined) qs.set('mpf_rate', String(mpfRate))
  if (savingsRate !== undefined) qs.set('savings_rate', String(savingsRate))
  const s = qs.toString()
  return getJson<DailyLimit>(`/api/stats/daily-limit${s ? `?${s}` : ''}`)
}
