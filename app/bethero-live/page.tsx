import type { Metadata } from 'next'
import Link from 'next/link'
import { getBetHeroMessages, getBetHeroSnapshot } from '@/lib/bethero-ingest'
import { BOOKMAKER_COUNTRY_SETS } from '@/lib/bookmaker-countries'
import { bookmakerKey } from '@/lib/local-bookmakers'
import { AutoRefresh } from './auto-refresh'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Bet Hero live', robots: { index: false, follow: false } }

type Book = { name?: string }
type Row = {
  event?: string
  league?: string
  sport?: string
  country?: string
  country_name?: string
  start?: number
  profit?: number
  market_1?: string
  bet_name_1?: string
  bet_name_2?: string
  bet_name_short_1?: string
  bet_name_short_2?: string
  adjusted_odds_1?: number
  adjusted_odds_2?: number
  odds_1?: number
  odds_2?: number
  books_1?: Book[]
  books_2?: Book[]
  _id?: string
  parent_id?: string
}

function collectRows(value: unknown, rows: Row[]) {
  if (Array.isArray(value)) {
    for (const item of value) collectRows(item, rows)
  } else if (value && typeof value === 'object') {
    const candidate = value as Row
    if (typeof candidate.event === 'string' && candidate.books_1) rows.push(candidate)
    else for (const inner of Object.values(value)) collectRows(inner, rows)
  }
}

const bookNames = (books?: Book[]) => [...new Set((books ?? []).map((book) => book.name?.trim()).filter(Boolean))].join(', ')
const formatOdds = (value?: number) => (typeof value === 'number' ? value.toFixed(2) : '-')
const formatKickoff = (start?: number) =>
  start ? new Date(start * 1000).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'

const LICENCE_ALIASES: Record<string, string[]> = {
  DK: ['dk', 'denmark', 'danmark'],
  SE: ['se', 'sweden', 'sverige'],
  DE: ['de', 'germany', 'deutschland', 'tyskland'],
  ES: ['es', 'spain', 'espana', 'españa', 'spanien'],
  FI: ['fi', 'finland', 'suomi'],
}

type CountryFilter = { code: string; name: string; idSet: Set<string>; licences: Set<string> }

const LIST_COUNTRIES: CountryFilter[] = BOOKMAKER_COUNTRY_SETS.map((country) => ({
  code: country.code,
  name: country.name,
  idSet: new Set(country.ids),
  licences: new Set([country.code.toLowerCase(), ...(LICENCE_ALIASES[country.code.toUpperCase()] ?? [])]),
}))
const LIST_CODES = new Set(LIST_COUNTRIES.map((country) => country.code))

/** "Betano (PT)" is the Portuguese licence; it must not count as Betano in Denmark. */
const licenceSuffix = (name: string) => name.match(/\(([^)]*)\)\s*$/)?.[1].trim().toLowerCase()

const regionNames = new Intl.DisplayNames(['da'], { type: 'region' })
const countryName = (code: string) => {
  try {
    return regionNames.of(code === 'uk' ? 'GB' : code.toUpperCase()) ?? code.toUpperCase()
  } catch {
    return code.toUpperCase()
  }
}

/** Countries without a bookmaker list are taken from the licence BetHero writes after the name, e.g. "Superbet (RO)". */
function licenceCountries(rows: Row[]): CountryFilter[] {
  const codes = new Set<string>()
  for (const row of rows) {
    for (const book of [...(row.books_1 ?? []), ...(row.books_2 ?? [])]) {
      const licence = book.name ? licenceSuffix(book.name) : undefined
      if (licence && /^[a-z]{2}$/.test(licence) && !LIST_CODES.has(licence)) codes.add(licence)
    }
  }
  return [...codes].map((code) => ({ code, name: countryName(code), idSet: new Set<string>(), licences: new Set([code]) }))
}

const bookMatchesCountry = (book: Book, country: CountryFilter) => {
  if (!book.name) return false
  const licence = licenceSuffix(book.name)
  if (licence) return country.licences.has(licence)
  return country.idSet.has(bookmakerKey(book.name))
}

const booksForCountry = (books: Book[] | undefined, country?: CountryFilter) =>
  country ? (books ?? []).filter((book) => bookMatchesCountry(book, country)) : books

const rowMatchesCountry = (row: Row, country: CountryFilter) =>
  (booksForCountry(row.books_1, country)?.length ?? 0) > 0 && (booksForCountry(row.books_2, country)?.length ?? 0) > 0

const liveHref = (land?: string, q?: string) => {
  const params = new URLSearchParams()
  if (land) params.set('land', land)
  if (q) params.set('q', q)
  const query = params.toString()
  return query ? `/bethero-live?${query}` : '/bethero-live'
}

export default async function BetHeroLivePage({ searchParams }: { searchParams: Promise<{ q?: string; land?: string }> }) {
  const { q, land } = await searchParams
  const [messages, snapshot] = await Promise.all([getBetHeroMessages(), getBetHeroSnapshot()])

  const collected: Row[] = []
  collectRows(messages, collected)
  const unique = new Map<string, Row>()
  for (const row of collected) unique.set(row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`, row)
  const all = [...unique.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))

  const withCount = (country: CountryFilter) => ({ ...country, count: all.filter((row) => rowMatchesCountry(row, country)).length })
  const countryCounts = [
    ...LIST_COUNTRIES.map(withCount),
    ...licenceCountries(all)
      .map(withCount)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'da')),
  ]
  const activeCountry = countryCounts.find((country) => country.code === land)
  const countryRows = activeCountry ? all.filter((row) => rowMatchesCountry(row, activeCountry)) : all

  const needle = q?.trim().toLowerCase()
  const rows = needle
    ? countryRows.filter((row) =>
        [row.event, row.league, row.sport, row.country_name, row.country, row.market_1, bookNames(row.books_1), bookNames(row.books_2)]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
    : countryRows

  return (
    <main className="mx-auto flex max-w-[1600px] flex-col gap-4 p-4 md:p-6">
      <AutoRefresh seconds={30} />
      <header className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-balance text-2xl font-semibold text-foreground">Bet Hero live</h1>
          <p className="text-sm text-muted-foreground">
            {activeCountry
              ? `${activeCountry.name}: begge ben hos bookmakere på landets liste. `
              : 'Alle gemte rækker, uden landefilter og uden sammenlægning. '}
            Viser {rows.length} af {all.length}.
            {snapshot ? ` Sidst opdateret ${snapshot.updatedAt.toLocaleTimeString('da-DK', { timeZone: 'Europe/Copenhagen' })}.` : ' Ingen data gemt endnu.'}
          </p>
        </div>
        <form className="flex gap-2" action="/bethero-live">
          {activeCountry && <input type="hidden" name="land" value={activeCountry.code} />}
          <label className="sr-only" htmlFor="q">
            Søg
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q ?? ''}
            placeholder="Søg hold, liga, marked eller bookmaker"
            className="h-9 w-full min-w-64 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          />
          <button type="submit" className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
            Søg
          </button>
        </form>
      </header>

      <nav aria-label="Land" className="flex flex-wrap gap-2">
        {[{ code: undefined, name: 'Alle', count: all.length }, ...countryCounts].map((country) => {
          const active = country.code === activeCountry?.code
          return (
            <Link
              key={country.code ?? 'alle'}
              href={liveHref(country.code, q)}
              aria-current={active ? 'page' : undefined}
              className={`rounded-md border px-3 py-1.5 text-sm ${
                active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'
              }`}
            >
              {country.name} ({country.count})
            </Link>
          )
        })}
      </nav>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="bg-muted text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Profit</th>
              <th className="px-3 py-2">Start</th>
              <th className="px-3 py-2">Kamp</th>
              <th className="px-3 py-2">Liga</th>
              <th className="px-3 py-2">Marked</th>
              <th className="px-3 py-2">Ben 1</th>
              <th className="px-3 py-2">Ben 2</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row._id ?? `${row.event}-${index}`} className="border-t border-border align-top">
                <td className="px-3 py-2 font-medium text-foreground">{Number(row.profit ?? 0).toFixed(2)}%</td>
                <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatKickoff(row.start)}</td>
                <td className="px-3 py-2 text-foreground">{row.event}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {[row.sport, row.country_name ?? row.country, row.league].filter(Boolean).join(' / ')}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{row.market_1}</td>
                <td className="px-3 py-2">
                  <div className="text-foreground">
                    {row.bet_name_short_1 ?? row.bet_name_1} @ {formatOdds(row.adjusted_odds_1 ?? row.odds_1)}
                  </div>
                  <div className="text-xs text-muted-foreground">{bookNames(booksForCountry(row.books_1, activeCountry))}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-foreground">
                    {row.bet_name_short_2 ?? row.bet_name_2} @ {formatOdds(row.adjusted_odds_2 ?? row.odds_2)}
                  </div>
                  <div className="text-xs text-muted-foreground">{bookNames(booksForCountry(row.books_2, activeCountry))}</div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                  Ingen rækker.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  )
}
