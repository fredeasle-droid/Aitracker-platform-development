import { BOOKMAKER_COUNTRY_SETS, LICENCE_ALIASES } from '@/lib/bookmaker-countries'
import { bookmakerKey } from '@/lib/local-bookmakers'

/** Countries we build ourselves from the single unfiltered Bet Hero feed, using the lists in bookmaker-countries.ts. */
export const OWN_FILTER_COUNTRIES = ['dk', 'de', 'fi', 'es', 'se', 'it']

type Book = { name?: string }
type Row = Record<string, unknown> & { books_1?: Book[]; books_2?: Book[]; event?: string }

const idsByCountry = new Map(BOOKMAKER_COUNTRY_SETS.map((set) => [set.code, new Set(set.ids)]))

/** "Betano (PT)" is only valid in the country PT. Names without a suffix are valid when on the country's list. */
function licenceOf(name: string) {
  const code = name.match(/\(([^)]+)\)\s*$/)?.[1]?.trim().toLowerCase()
  if (!code) return undefined
  const normalised = code === 'uk' ? 'gb' : code
  const match = Object.entries(LICENCE_ALIASES).find(([key, aliases]) => key === normalised || aliases.includes(normalised))
  return match?.[0] ?? normalised
}

function booksForCountry(books: Book[] | undefined, code: string, ids: Set<string>, localVariants: Set<string>) {
  return (books ?? []).filter((book) => {
    const name = typeof book.name === 'string' ? book.name.trim() : ''
    if (!name) return false
    const licence = licenceOf(name)
    if (licence) return licence === code
    const key = bookmakerKey(name)
    return ids.has(key) && !localVariants.has(key)
  })
}

function localVariantKeys(row: Row, code: string) {
  const variants = new Set<string>()
  for (const book of [...(row.books_1 ?? []), ...(row.books_2 ?? [])]) {
    const name = typeof book.name === 'string' ? book.name.trim() : ''
    if (name && licenceOf(name) === code) variants.add(bookmakerKey(name))
  }
  return variants
}

function rowIdentity(row: Row) {
  return typeof row._id === 'string' ? row._id : `${row.parent_id ?? row.event}|${row.market_1}|${row.bet_name_1}`
}

/** A row belongs to a country only when both sides have at least one bookmaker on that country's list. */
export function expandRowForCountries(row: Row, countries = OWN_FILTER_COUNTRIES) {
  const result: Row[] = []
  for (const code of countries) {
    const ids = idsByCountry.get(code)
    if (!ids) continue
    const variants = localVariantKeys(row, code)
    const books1 = booksForCountry(row.books_1, code, ids, variants)
    const books2 = booksForCountry(row.books_2, code, ids, variants)
    if (!books1.length || !books2.length) continue
    result.push({ ...row, books_1: books1, books_2: books2, _country: code, _id: `${code}:${rowIdentity(row)}` })
  }
  return result
}

/** Walks a Bet Hero message and replaces every row with its per-country copies; removal ids are announced for every country. */
export function expandMessageForCountries(value: unknown, countries = OWN_FILTER_COUNTRIES): unknown {
  if (Array.isArray(value)) return value.flatMap((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item) && typeof (item as Row).event === 'string' && (item as Row).books_1) {
      return expandRowForCountries(item as Row, countries)
    }
    return [expandMessageForCountries(item, countries)]
  })
  if (!value || typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  if (typeof record.event === 'string' && record.books_1) return expandRowForCountries(record as Row, countries)
  if (Array.isArray(record.gone)) {
    return { ...record, gone: record.gone.flatMap((id) => (typeof id === 'string' ? countries.map((code) => `${code}:${id}`) : [id])) }
  }
  return Object.fromEntries(Object.entries(record).map(([key, inner]) => [key, expandMessageForCountries(inner, countries)]))
}
