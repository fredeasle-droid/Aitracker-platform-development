import type { Metadata } from 'next'
import Link from 'next/link'
import { getBetHeroMessages, getBetHeroSnapshot } from '@/lib/bethero-ingest'
import { BOOKMAKER_COUNTRY_SETS } from '@/lib/bookmaker-countries'
import { LOCALES } from '@/lib/i18n'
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
  dk: ['denmark', 'danmark'],
  se: ['sweden', 'sverige'],
  de: ['germany', 'deutschland', 'tyskland'],
  es: ['spain', 'espana', 'españa', 'spanien'],
  fi: ['finland', 'suomi'],
  it: ['italy', 'italia', 'italien'],
  fr: ['france', 'frankrig'],
  tr: ['turkey', 'turkiye', 'türkiye', 'tyrkiet'],
  hu: ['hungary', 'magyarorszag', 'ungarn'],
  pt: ['portugal'],
  nl: ['netherlands', 'nederland', 'holland'],
  ar: ['argentina', 'argentinien'],
  mx: ['mexico', 'méxico'],
  br: ['brazil', 'brasil', 'brasilien'],
  cz: ['czech', 'czechia', 'czech republic', 'cesko', 'česko', 'tjekkiet'],
  hr: ['croatia', 'hrvatska', 'kroatien'],
  gr: ['greece', 'hellas', 'ellada', 'grækenland', 'graekenland'],
  at: ['austria', 'österreich', 'osterreich', 'oesterreich', 'østrig', 'ostrig'],
  sk: ['slovakia', 'slovensko', 'slovakiet'],
  ch: ['switzerland', 'schweiz', 'suisse', 'svizzera'],
  gb: ['uk', 'england'],
  be: ['belgium', 'belgie', 'belgië', 'belgique', 'belgien'],
}

type CountryFilter = {
  code: string
  name: string
  idSet: Set<string>
  licences: Set<string>
  /** Bookmakers that have their own variant for this country, e.g. "Betano (ES)" for Spain. */
  localVariants?: Set<string>
}

const regionNames = new Intl.DisplayNames(['da'], { type: 'region' })

/** The 24 markets of the site; countries with a bookmaker list also match unsuffixed names on that list. */
const SITE_COUNTRIES: CountryFilter[] = Object.values(LOCALES).map(({ countryCode }) => {
  const code = countryCode.toLowerCase()
  const list = BOOKMAKER_COUNTRY_SETS.find((country) => country.code === code)
  return {
    code,
    name: list?.name ?? regionNames.of(countryCode) ?? countryCode,
    idSet: new Set(list?.ids ?? []),
    licences: new Set([code, ...(LICENCE_ALIASES[code] ?? [])]),
  }
})

/** "Betano (PT)" is the Portuguese licence; it must not count as Betano in Denmark. */
const licenceSuffix = (name: string) => name.match(/\(([^)]*)\)\s*$/)?.[1].trim().toLowerCase()

const baseKey = (name: string) => bookmakerKey(name.replace(/\s*\([^)]*\)\s*$/, ''))

/** When "Betano (ES)" exists, plain "Betano" must not count in Spain; only the Spanish variant does. */
const withLocalVariants = (country: CountryFilter, rows: Row[]): CountryFilter => {
  const localVariants = new Set<string>()
  for (const row of rows) {
    for (const book of [...(row.books_1 ?? []), ...(row.books_2 ?? [])]) {
      const licence = book.name ? licenceSuffix(book.name) : undefined
      if (book.name && licence && country.licences.has(licence)) localVariants.add(baseKey(book.name))
    }
  }
  return { ...country, localVariants }
}

const bookMatchesCountry = (book: Book, country: CountryFilter) => {
  if (!book.name) return false
  const licence = licenceSuffix(book.name)
  if (licence) return country.licences.has(licence)
  const key = bookmakerKey(book.name)
  if (country.localVariants?.has(key)) return false
  return country.idSet.has(key)
}

const booksForCountry = (books: Book[] | undefined, country?: CountryFilter) =>
  country ? (books ?? []).filter((book) => bookMatchesCountry(book, country)) : books

const rowMatchesCountry = (row: Row, country: CountryFilter) =>
  (booksForCountry(row.books_1, country)?.length ?? 0) > 0 && (booksForCountry(row.books_2, country)?.length ?? 0) > 0

type GroupedRow = Row & { alternatives: Row[] }

const TEAM_FILLER_WORDS = new Set(['fc', 'cf', 'cd', 'sd', 'ud', 'sc', 'ac', 'afc', 'fk', 'sk', 'bk', 'if', 'ik', 'real', 'club', 'de', 'the', 'w', 'women'])

/** "Real Zaragoza" and "Zaragoza", or "Al-Jahra" and "Al Jahra", must count as the same team. */
const teamKey = (team: string) =>
  team
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word && !TEAM_FILLER_WORDS.has(word))
    .join('')

const eventTeams = (row: Row) =>
  (row.event ?? '')
    .split(/\s+(?:vs\.?|v|-|–)\s+/i)
    .map(teamKey)
    .filter(Boolean)

/** "Lyon" and "Olympique Lyon" are the same team when one name contains the other. */
const sameTeam = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a)))

const sameMatch = (a: string[], b: string[]) =>
  a.length === b.length &&
  a.length > 0 &&
  (a.every((team, index) => sameTeam(team, b[index])) || (a.length === 2 && sameTeam(a[0], b[1]) && sameTeam(a[1], b[0])))

/**
 * Bet Hero sends every market, line and bookmaker combination of a match as its own row (also
 * "Betano" and "Betano (ES)" separately) but shows one card per match. Rows are sorted by profit,
 * so the first row of each match is the best one.
 */
const uniqueForCountry = (rows: Row[], country: CountryFilter): GroupedRow[] => {
  const groups: { teams: string[]; hour: number; row: GroupedRow }[] = []
  for (const row of rows) {
    if (!rowMatchesCountry(row, country)) continue
    const teams = eventTeams(row)
    const hour = row.start ? Math.round(row.start / 3600) : 0
    const existing = groups.find((group) => group.hour === hour && sameMatch(group.teams, teams))
    if (existing) existing.row.alternatives.push(row)
    else groups.push({ teams, hour, row: { ...row, alternatives: [] } })
  }
  return groups.map((group) => group.row)
}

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

  const withCount = (siteCountry: CountryFilter) => {
    const country = withLocalVariants(siteCountry, all)
    return { ...country, count: uniqueForCountry(all, country).length }
  }
  const countryCounts = SITE_COUNTRIES.map(withCount)
  const activeCountry = countryCounts.find((country) => country.code === land)
  const countryRows = activeCountry ? uniqueForCountry(all, activeCountry) : all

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
                <td className="px-3 py-2 text-muted-foreground">
                  {row.market_1}
                  {'alternatives' in row && Array.isArray(row.alternatives) && row.alternatives.length > 0 && (
                    <details className="mt-1 text-xs">
                      <summary className="cursor-pointer font-medium text-primary">
                        +{row.alternatives.length} {row.alternatives.length === 1 ? 'mulighed' : 'muligheder'} på kampen
                      </summary>
                      <ul className="mt-2 flex flex-col gap-2">
                        {(row.alternatives as Row[]).map((alt, altIndex) => (
                          <li key={alt._id ?? altIndex} className="flex flex-col gap-0.5 rounded-md border border-border bg-muted p-2">
                            <span className="font-medium text-foreground">
                              {Number(alt.profit ?? 0).toFixed(2)}% · {alt.market_1}
                            </span>
                            <span className="text-foreground">
                              {alt.bet_name_short_1 ?? alt.bet_name_1} @ {formatOdds(alt.adjusted_odds_1 ?? alt.odds_1)}
                              <span className="text-muted-foreground"> ({bookNames(booksForCountry(alt.books_1, activeCountry))})</span>
                            </span>
                            <span className="text-foreground">
                              {alt.bet_name_short_2 ?? alt.bet_name_2} @ {formatOdds(alt.adjusted_odds_2 ?? alt.odds_2)}
                              <span className="text-muted-foreground"> ({bookNames(booksForCountry(alt.books_2, activeCountry))})</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </td>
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
