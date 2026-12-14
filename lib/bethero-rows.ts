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

/** A bookmaker counts in a country only when it is on that country's list; countries without a list accept their own licence suffix. */
const bookMatchesCountry = (book: BetHeroBook, country: CountryFilter) => {
  if (!book.name) return false
  const key = bookmakerKey(book.name)
  if (key.length < 2) return false
  const onList = country.idSet.size === 0 || country.idSet.has(key)
  const licence = licenceSuffix(book.name)
  if (licence) return country.licences.has(licence) && onList
  if (country.idSet.size === 0) return false
  // When Bet Hero lists "Betano (DK)", the plain "Betano" is another licence (usually .com) and not the Danish one.
  if (licensedBrands.get(country.code)?.has(key)) return false
  return onList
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

const normalize = (text?: string) => (text ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * Same match and the exact same market and line ("Over 2.5" vs "Under 2.5"); "Over 3.5" is another market.
 * The two outcomes are sorted so a row with the legs swapped still lands in the same group.
 */
export const marketKey = (row: BetHeroRow) =>
  [
    normalize(row.event),
    row.start ?? '',
    normalize(row.market_1),
    ...[normalize(row.bet_name_1), normalize(row.bet_name_2)].sort(),
  ].join('|')

const byProfit = (a: BetHeroRow, b: BetHeroRow) => Number(b.profit ?? 0) - Number(a.profit ?? 0)

/**
 * Every row a country can play: Bet Hero's own filter for the country when stored, and always limited to
 * bookmakers on the country's list. Rows on the same match and market are kept so they can be shown as options.
 */
export const rowsForCountry = (rows: BetHeroRow[], country: CountryFilter) => {
  const source = rows.some((row) => row.filter_country) ? rows.filter((row) => row.filter_country === country.code) : rows
  return source.filter((row) => rowMatchesCountry(row, country)).sort(byProfit)
}

/** Rows on the same match and market, best option first; groups ordered by their best profit. */
export function groupByMarket(rows: BetHeroRow[]) {
  const groups = new Map<string, BetHeroRow[]>()
  for (const row of rows) {
    const key = marketKey(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, rows: group.sort(byProfit) }))
    .sort((a, b) => byProfit(a.rows[0]!, b.rows[0]!))
}

/** The country's bookmakers on one leg, each once; "Betano (DK)" wins over a plain "Betano" in the same list. */
export const booksForCountry = (books: BetHeroBook[] | undefined, country?: CountryFilter) => {
  if (!country) return books
  const kept = new Map<string, BetHeroBook>()
  for (const book of books ?? []) {
    if (!bookMatchesCountry(book, country)) continue
    const key = bookmakerKey(book.name!)
    const current = kept.get(key)
    if (!current || (!licenceSuffix(current.name!) && licenceSuffix(book.name!))) kept.set(key, book)
  }
  return [...kept.values()]
}

export const rowMatchesCountry = (row: BetHeroRow, country: CountryFilter) =>
  (booksForCountry(row.books_1, country)?.length ?? 0) > 0 && (booksForCountry(row.books_2, country)?.length ?? 0) > 0
