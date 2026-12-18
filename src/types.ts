export interface Transaction {
  id: number
  date: string
  kind: string
  merchant: string
  merchant_raw: string
  category: string
  amount_orig: number
  currency: string
  rate: number
  amount_hkd: number
  payment_method: string
  source: string
  note: string
  created_at: string
  duplicate_of?: number
}

export interface Summary {
  month: string
  month_total_hkd: number
  prev_month: string
  prev_total_hkd: number
  change_pct: number | null
}

export interface ByCategory {
  category: string
  total_hkd: number
  count: number
}

export interface MonthlyPoint {
  month: string
  total_hkd: number
}

export interface DailyPoint {
  date: string
  total_hkd: number
  // Fixed/flexible split (is_fixed=1 vs 0/NULL); optional so an older
  // backend without the split still type-checks against the UI.
  fixed_hkd?: number
  flexible_hkd?: number
}

export interface DailyLimit {
  month: string
  base_daily_limit: number
  daily_available: number
  cumulative_surplus: number
  month_fixed_total: number
  month_flexible_total: number
  monthly_available: number
  days_in_month: number
  days_passed: number
  days_remaining: number
  daily_breakdown: Array<{
    date: string
    spent: number
    surplus: number
    cumulative: number
  }>
}
