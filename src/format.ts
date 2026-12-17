export function currentMonth(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function monthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-')
  if (!y || !m) return monthStr
  return `${y}.${m}`
}

export function shiftMonth(monthStr: string, delta: number): string {
  const parts = monthStr.split('-').map(Number)
  let year = parts[0] || new Date().getFullYear()
  let month = (parts[1] || 1) + delta

  while (month > 12) {
    month -= 12
    year += 1
  }
  while (month < 1) {
    month += 12
    year -= 1
  }

  return `${year}-${String(month).padStart(2, '0')}`
}
