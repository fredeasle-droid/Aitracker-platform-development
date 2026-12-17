export type MonitorBook = { name?: string }

export type MonitorRow = {
  _id?: string
  _country?: string
  event?: string
  league?: string
  sport?: string
  start?: number
  profit?: number
  market_1?: string
  bet_name_short_1?: string
  bet_name_1?: string
  bet_name_short_2?: string
  bet_name_2?: string
  adjusted_odds_1?: number
  adjusted_odds_2?: number
  odds_1?: number
  odds_2?: number
  books_1?: MonitorBook[]
  books_2?: MonitorBook[]
}

export type CountrySummary = {
  code: string
  filterId: string | null
  rows: number
  matches: number
  bestProfit: number | null
  bookmakers: { name: string; count: number }[]
}

export function collectMonitorRows(value: unknown, rows: MonitorRow[] = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectMonitorRows(item, rows)
  } else if (value && typeof value === 'object') {
    const candidate = value as MonitorRow
    if (typeof candidate.event === 'string' && candidate.books_1) rows.push(candidate)
    else for (const inner of Object.values(value)) collectMonitorRows(inner, rows)
  }
  return rows
}

export function bookNames(books?: MonitorBook[]) {
  return [...new Set((books ?? []).map((book) => book.name?.trim()).filter((name): name is string => Boolean(name)))]
}

export function summarizeByCountry(rows: MonitorRow[], filters: Record<string, string>) {
  const groups = new Map<string, MonitorRow[]>()
  const untagged: MonitorRow[] = []
  for (const row of rows) {
    if (!row._country) untagged.push(row)
    else groups.set(row._country, [...(groups.get(row._country) ?? []), row])
  }

  const codes = [...new Set([...Object.keys(filters), ...groups.keys()])]
  const countries: CountrySummary[] = codes.map((code) => {
    const list = groups.get(code) ?? []
    const counts = new Map<string, number>()
    for (const row of list) {
      for (const name of new Set([...bookNames(row.books_1), ...bookNames(row.books_2)])) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const profits = list.map((row) => Number(row.profit)).filter(Number.isFinite)
    return {
      code,
      filterId: filters[code] ?? null,
      rows: list.length,
      matches: new Set(list.map((row) => `${row.event}|${row.start}`)).size,
      bestProfit: profits.length ? Math.max(...profits) : null,
      bookmakers: [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    }
  })

  return { countries: countries.sort((a, b) => b.rows - a.rows), untagged: untagged.length, tagged: rows.length - untagged.length }
}

export function rowsForCountry(rows: MonitorRow[], code: string) {
  return rows.filter((row) => row._country === code).sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))
}

export function formatAge(ms: number) {
  if (!Number.isFinite(ms)) return 'aldrig'
  const seconds = Math.round(ms / 1000)
  if (seconds < 90) return `${seconds} sek. siden`
  const minutes = Math.round(seconds / 60)
  if (minutes < 90) return `${minutes} min. siden`
  return `${Math.round(minutes / 60)} t. siden`
}
