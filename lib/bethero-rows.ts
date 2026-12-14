import { BOOKMAKER_COUNTRY_SETS } from '@/lib/bookmaker-countries'
import { LOCALES } from '@/lib/i18n'
import { bookmakerKey } from '@/lib/local-bookmakers'

export type BetHeroBook = { name?: string; url?: string }
export type BetHeroRow = {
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
  books_1?: BetHeroBook[]
  books_2?: BetHeroBook[]
  is_player_prop?: boolean
  timestamp_ms?: number
  seenAt?: number
  _id?: string
  parent_id?: string
  filter?: string
}

function collectRows(value: unknown, rows: BetHeroRow[]) {
  if (Array.isArray(value)) {
    for (const item of value) collectRows(item, rows)
  } else if (value && typeof value === 'object') {
    const candidate = value as BetHeroRow
    if (typeof candidate.event === 'string' && candidate.books_1) rows.push(candidate)
    else for (const inner of Object.values(value)) collectRows(inner, rows)
  }
}

/** Every distinct row in the stored feed, highest profit first. */
export function uniqueBetHeroRows(messages: unknown[]): BetHeroRow[] {
  const collected: BetHeroRow[] = []
  collectRows(messages, collected)
  const unique = new Map<string, BetHeroRow>()
  for (const row of collected) unique.set(row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`, row)
  return [...unique.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))
}

/** Rows grouped by the Bet Hero filter they arrived on; rows without a filter are listed under "". */
export function betHeroRowsByFilter(messages: unknown[]): Map<string, BetHeroRow[]> {
  const collected: BetHeroRow[] = []
  collectRows(messages, collected)
  const groups = new Map<string, Map<string, BetHeroRow>>()
  for (const row of collected) {
    const filter = row.filter ?? ''
    const group = groups.get(filter) ?? new Map<string, BetHeroRow>()
    group.set(row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`, row)
    groups.set(filter, group)
  }
  return new Map([...groups].map(([filter, group]) => [filter, [...group.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))]))
}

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

export type CountryFilter = { code: string; name: string; idSet: Set<string>; licences: Set<string> }

const regionNames = new Intl.DisplayNames(['da'], { type: 'region' })

/** The markets of the site; countries with a bookmaker list also match unsuffixed names on that list. */
export const SITE_COUNTRIES: CountryFilter[] = Object.values(LOCALES).map(({ countryCode }) => {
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

const bookMatchesCountry = (book: BetHeroBook, country: CountryFilter) => {
  if (!book.name) return false
  const licence = licenceSuffix(book.name)
  if (licence) return country.licences.has(licence)
  return country.idSet.has(bookmakerKey(book.name))
}

export const booksForCountry = (books: BetHeroBook[] | undefined, country?: CountryFilter) =>
  country ? (books ?? []).filter((book) => bookMatchesCountry(book, country)) : books

export const rowMatchesCountry = (row: BetHeroRow, country: CountryFilter) =>
  (booksForCountry(row.books_1, country)?.length ?? 0) > 0 && (booksForCountry(row.books_2, country)?.length ?? 0) > 0
