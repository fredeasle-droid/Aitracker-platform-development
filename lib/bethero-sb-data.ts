import 'server-only'
import { getBetHeroMessages } from '@/lib/bethero-ingest'
import { SITE_COUNTRIES, booksForCountry, groupByMarket, rowsForCountry, uniqueBetHeroRows, type BetHeroBook, type BetHeroRow, type CountryFilter } from '@/lib/bethero-rows'
import { LOCAL_IDS, bookmakerKey } from '@/lib/local-bookmakers'
import { displaySport } from '@/lib/scrapers/types'
import { surebetProfitPct, type BookmakerInfo, type Leg, type Surebet, type SurebetVariant } from '@/components/sb/data'
import type { SbData } from '@/lib/sb-data'

/** Bookmaker pairs listed per surebet so the bookmaker filter can still find a match. */
const MAX_VARIANTS = 60

function numericId(text: string) {
  let hash = 0
  for (let i = 0; i < text.length; i++) hash = (Math.imul(31, hash) + text.charCodeAt(i)) | 0
  return Math.abs(hash)
}

function leagueShort(league: string) {
  const words = league.split(/\s+/).filter(Boolean)
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]!).join('').toUpperCase()
  return league.slice(0, 3).toUpperCase()
}

function foundAgo(ts: number, now: number) {
  const sec = Math.max(1, Math.floor((now - ts) / 1000))
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.floor(sec / 60)}m`
  if (sec < 86400) return `${Math.floor(sec / 3600)}t`
  return `${Math.floor(sec / 86400)}d`
}

function accentFor(pct: number): Surebet['accent'] {
  if (pct >= 3) return 'success'
  if (pct >= 2) return 'warning'
  if (pct >= 1) return 'primary'
  return 'violet'
}

const kickoffLabel = (start?: number) =>
  start
    ? new Date(start * 1000).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : ''

const distinctIds = (books: BetHeroBook[]) => [...new Set(books.map((book) => bookmakerKey(book.name ?? '')).filter((id) => id.length > 1))]

type PlayableRow = { row: BetHeroRow; ids1: string[]; ids2: string[]; odds1: number; odds2: number; pick1: string; pick2: string; profitPct: number }

function playable(row: BetHeroRow, country: CountryFilter): PlayableRow | null {
  const ids1 = distinctIds(booksForCountry(row.books_1, country) ?? [])
  const ids2 = distinctIds(booksForCountry(row.books_2, country) ?? [])
  const odds1 = Number(row.adjusted_odds_1 ?? row.odds_1)
  const odds2 = Number(row.adjusted_odds_2 ?? row.odds_2)
  if (!ids1.length || !ids2.length || !(odds1 > 1) || !(odds2 > 1)) return null
  const pick1 = row.bet_name_short_1 ?? row.bet_name_1 ?? ''
  const pick2 = row.bet_name_short_2 ?? row.bet_name_2 ?? ''
  return { row, ids1, ids2, odds1, odds2, pick1, pick2, profitPct: surebetProfitPct([odds1, odds2]) }
}

/** One surebet per match and market; every Bet Hero row on that exact market becomes an option under it. */
function toSurebet(group: BetHeroRow[], country: CountryFilter, now: number): Surebet | null {
  const options = group
    .map((row) => playable(row, country))
    .filter((option): option is PlayableRow => option !== null)
    .sort((a, b) => b.profitPct - a.profitPct)
  const best = options[0]
  if (!best) return null
  const { row, ids1, ids2, odds1, odds2, pick1, profitPct } = best
  const baseId = numericId(`${country.code}|${row._id ?? `${row.event}|${row.market_1}|${pick1}`}`)

  const variants: SurebetVariant[] = []
  for (const option of options) {
    for (const a of option.ids1) {
      for (const b of option.ids2) {
        if (variants.length >= MAX_VARIANTS) break
        variants.push({
          id: baseId + variants.length,
          profitPct: option.profitPct,
          legs: [
            { bookmaker: a, pick: option.pick1, odds: option.odds1 },
            { bookmaker: b, pick: option.pick2, odds: option.odds2 },
          ] as [Leg, Leg],
        })
      }
    }
  }

  const [home = row.event ?? '', away = ''] = (row.event ?? '').split(/\s+vs\.?\s+|\s+-\s+/i)
  const league = row.league ?? ''
  const seen = Number(row.seenAt ?? row.timestamp_ms ?? now)

  return {
    id: baseId,
    sport: displaySport(row.sport ?? ''),
    home: { name: home, crest: null },
    away: { name: away, crest: null },
    league,
    country: country.name,
    countryCode: country.code,
    leagueShort: leagueShort(league),
    foundAgo: foundAgo(seen, now),
    foundAt: seen,
    time: kickoffLabel(row.start),
    market: row.market_1 ?? '',
    profitPct,
    legs: variants[0]!.legs,
    alternatives: [
      ...ids1.slice(1).map((bookmaker) => ({ leg: 0 as const, bookmaker, odds: odds1 })),
      ...ids2.slice(1).map((bookmaker) => ({ leg: 1 as const, bookmaker, odds: odds2 })),
    ],
    variants,
    accent: accentFor(profitPct),
    favorite: false,
  }
}

export type BetHeroCountryCount = { code: string; name: string; count: number }

/**
 * Every BetHero surebet where both legs are at bookmakers licensed in the country; no row limit.
 * `code` "alle" combines every site country, listing a surebet once per country it qualifies for.
 */
export async function getBetHeroCountrySbData(
  code: string,
  hasOddsAccess = false,
): Promise<SbData & { total: number; selected: string; counts: BetHeroCountryCount[] }> {
  const messages = await getBetHeroMessages().catch(() => [])
  const allRows = uniqueBetHeroRows(messages)
  const now = Date.now()

  const perCountry = SITE_COUNTRIES.map((country) => {
    const rows = rowsForCountry(allRows, country)
    const surebets = groupByMarket(rows)
      .map((group) => toSurebet(group.rows, country, now))
      .filter((bet): bet is Surebet => bet !== null)
    return { country, rows, surebets }
  })
  const counts = perCountry
    .map(({ country, surebets }) => ({ code: country.code, name: country.name, count: surebets.length }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'da'))

  const selected = code === 'alle' ? 'alle' : (perCountry.find((entry) => entry.country.code === code) ? code : 'dk')
  const chosen = selected === 'alle' ? perCountry : perCountry.filter((entry) => entry.country.code === selected)
  const surebets = chosen.flatMap((entry) => entry.surebets)

  const names = new Map<string, string>()
  const localIds = new Set<string>()
  for (const { country, rows } of chosen) {
    for (const row of rows) {
      for (const book of [...(booksForCountry(row.books_1, country) ?? []), ...(booksForCountry(row.books_2, country) ?? [])]) {
        const id = bookmakerKey(book.name ?? '')
        if (id.length < 2) continue
        if (!names.has(id)) names.set(id, (book.name ?? id).replace(/\s*\([^)]*\)\s*$/, '').trim())
        if (country.idSet.has(id)) localIds.add(id)
      }
    }
  }
  const bookmakers: BookmakerInfo[] = [...names]
    .map(([id, name]) => ({ id, name, category: LOCAL_IDS.has(id) || localIds.has(id) ? 'local' : 'other' }) as BookmakerInfo)
    .sort((a, b) => a.name.localeCompare(b.name, 'da'))

  const sportCounts = new Map<string, number>()
  for (const bet of surebets) sportCounts.set(bet.sport, (sportCounts.get(bet.sport) ?? 0) + 1)
  const fresh = [...surebets].sort((a, b) => b.foundAt - a.foundAt)

  return {
    total: surebets.length,
    selected,
    counts,
    surebets: hasOddsAccess
      ? surebets
      : surebets.map((bet) => ({
          ...bet,
          market: '',
          legs: bet.legs.map((leg) => ({ bookmaker: leg.bookmaker, pick: '', odds: 0 })) as Surebet['legs'],
          alternatives: [],
          variants: (bet.variants ?? []).map((v) => ({ ...v, legs: v.legs.map((leg) => ({ bookmaker: leg.bookmaker, pick: '', odds: 0 })) as Surebet['legs'] })),
        })),
    bookmakers,
    sports: [...sportCounts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    countries: chosen.map(({ country }) => ({ code: country.code, name: country.name })),
    lastScanSec: fresh[0] ? Math.max(1, Math.floor((now - fresh[0].foundAt) / 1000)) : null,
    trend: fresh.slice(0, 12).reverse().map((bet) => bet.profitPct),
  }
}
