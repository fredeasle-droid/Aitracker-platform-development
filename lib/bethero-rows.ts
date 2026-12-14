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
  /** Set when the row came from that country's saved Bet Hero filter. */
  filter_country?: string
}

/** Book lists of rows taken straight from a country filter; Bet Hero already chose those bookmakers. */
const mirroredBooks = new WeakSet<BetHeroBook[]>()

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
  for (const row of collected) {
    unique.set(`${row.filter_country ?? ''}:${row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`}`, row)
    if (row.filter_country) {
      if (row.books_1) mirroredBooks.add(row.books_1)
      if (row.books_2) mirroredBooks.add(row.books_2)
    }
  }
  const rows = [...unique.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))
  rememberLicensedBrands(rows)
  return rows
}

/** Each surebet once, even when several country filters list it. */
export function distinctBetHeroRows(rows: BetHeroRow[]) {
  const unique = new Map<string, BetHeroRow>()
  for (const row of rows) {
    const key = row._id ?? `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`
    if (!unique.has(key)) unique.set(key, row)
  }
  return [...unique.values()]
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
  const key = bookmakerKey(book.name)
  // When Bet Hero lists "Betano (DK)", the plain "Betano" is another licence (usually .com) and not the Danish one.
  if (licensedBrands.get(country.code)?.has(key)) return false
  return country.idSet.has(key)
  }

/** Brands that Bet Hero lists with a licence suffix per site country, taken from the latest feed. */
let licensedBrands = new Map<string, Set<string>>()

function rememberLicensedBrands(rows: BetHeroRow[]) {
  const next = new Map<string, Set<string>>()
  for (const row of rows) {
    for (const book of [...(row.books_1 ?? []), ...(row.books_2 ?? [])]) {
      const licence = book.name && licenceSuffix(book.name)
      if (!licence) continue
      for (const country of SITE_COUNTRIES) {
        if (!country.licences.has(licence)) continue
        const brands = next.get(country.code) ?? new Set<string>()
        brands.add(bookmakerKey(book.name!))
        next.set(country.code, brands)
      }
    }
  }
  licensedBrands = next
}

/**
 * Bet Hero splits one bet into several rows, one per group of bookmakers with the same odds.
 * Within a country those are the same surebet, so only the most profitable row is kept.
 */
export const rowsForCountry = (rows: BetHeroRow[], country: CountryFilter) => {
  // Once Bet Hero's own country filters are stored, a country shows exactly what Bet Hero lists for it.
  if (rows.some((row) => row.filter_country)) return rows.filter((row) => row.filter_country === country.code)
  const best = new Map<string, BetHeroRow>()
  for (const row of rows) {
    if (!rowMatchesCountry(row, country)) continue
    const key = [row.parent_id ?? row.event, row.market_1, row.bet_name_1, row.bet_name_2].join('|')
    const current = best.get(key)
    if (!current || Number(row.profit ?? 0) > Number(current.profit ?? 0)) best.set(key, row)
  }
  return [...best.values()].sort((a, b) => Number(b.profit ?? 0) - Number(a.profit ?? 0))
}

export const booksForCountry = (books: BetHeroBook[] | undefined, country?: CountryFilter) =>
  !country || (books && mirroredBooks.has(books)) ? books : (books ?? []).filter((book) => bookMatchesCountry(book, country))

export const rowMatchesCountry = (row: BetHeroRow, country: CountryFilter) =>
  (booksForCountry(row.books_1, country)?.length ?? 0) > 0 && (booksForCountry(row.books_2, country)?.length ?? 0) > 0
