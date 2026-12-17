export default function ChangeBadge({
  changePct,
}: {
  changePct: number | null
}) {
  if (changePct === null) {
    return <span className="rounded-full px-3 py-1 text-sm text-[#596168]">比上月 —</span>
  }
  const up = changePct >= 0
  const color = '#596168'
  const arrow = up ? '▲' : '▼'
  return (
    <span className="inline-flex items-center rounded-full bg-[#fbfcfc] px-3 py-1 text-base font-bold sm:text-lg" style={{ color }}>
      {arrow} {Math.abs(changePct).toFixed(1)}%
      <span className="ml-1 text-xs font-normal text-[#68727a]">比上月</span>
    </span>
  )
}
