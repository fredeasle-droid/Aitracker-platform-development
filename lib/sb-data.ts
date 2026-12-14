import 'server-only'
import { getAllOpportunities, type Opportunity } from '@/lib/data'
import { getBetHeroCatalog, getBetHeroMessages } from '@/lib/bethero-ingest'
import { FILTER_BOOKMAKERS } from '@/lib/bookmaker-filter'
import { KICKOFF_TOLERANCE_MS, MAX_COUNTRY_OPPORTUNITIES, MAX_REALISTIC_PROFIT_PCT } from '@/lib/limits'
import { displaySport } from '@/lib/scrapers/types'
import { LOCAL_BOOKMAKERS, LOCAL_IDS, bookmakerKey } from '@/lib/local-bookmakers'
import { BOOKMAKER_COUNTRY_SETS, COUNTRY_BOOKMAKER_NAMES } from '@/lib/bookmaker-countries'
import { surebetProfitPct, type BookmakerCategory, type BookmakerInfo, type LegAlternative, type Surebet } from '@/components/sb/data'

export type SbSport = { label: string; count: number }
export type SbCountry = { code: string; name: string }

export type SbData = {
  surebets: Surebet[]
  bookmakers: BookmakerInfo[]
  sports: SbSport[]
  countries: SbCountry[]
  /** Seconds since the newest find was stored; null when there are no finds. */
  lastScanSec: number | null
  /** Margins (oldest first) used for the small trend line. */
  trend: number[]
}

const EXCHANGES = new Set(['smarkets', 'matchbook', 'betdaq'])
const CRYPTO = new Set(['1xbet', 'cloudbet', 'bitcasino', 'sportsbet.io', 'thunderpick'])

/** Button text from the source site that older scans stored as a bookmaker name, e.g. "Open Calculator". */
const NOT_A_BOOKMAKER = /calculator|betslip|bet tracker|\bopen\b|\bclick\b|\bshare\b|\bcopy\b/i

const hasRealBookmakers = (o: Opportunity) =>
  [o.a.bookmaker, o.b.bookmaker].every((name) => bookmakerKey(name).length > 1 && !NOT_A_BOOKMAKER.test(name))

const marketKey = (o: Opportunity) =>
  [o.countryCode, o.homeTeam, o.awayTeam, o.league, o.market, o.player ?? '', [o.a.label, o.b.label].sort().join('/')]
    .join('|')
    .toLowerCase()

const isRealistic = (o: Opportunity) => o.margin > 0 && o.margin <= MAX_REALISTIC_PROFIT_PCT

type Group = { primary: Opportunity; alternatives: LegAlternative[]; variants: Opportunity[] }

/**
 * Scans store the same market several times with different bookmaker pairs. Keep the pair with the best
 * margin as the card, and list the other bookmakers offering each pick as alternatives.
 */
function groupOpportunities(list: Opportunity[]): Group[] {
  const byMarket = new Map<string, Group[]>()
  const groups: Group[] = []

  for (const o of [...list].sort((x, y) => y.margin - x.margin)) {
    const key = marketKey(o)
    const candidates = byMarket.get(key) ?? []
    const group = candidates.find((g) => Math.abs(g.primary.kickoffTs - o.kickoffTs) <= KICKOFF_TOLERANCE_MS)
    if (!group) {
      const created = { primary: o, alternatives: [], variants: [o] }
      candidates.push(created)
      groups.push(created)
      byMarket.set(key, candidates)
      continue
    }

    group.variants.push(o)
    const primaryLegs = [group.primary.a, group.primary.b]
    for (const leg of [o.a, o.b]) {
      const index = primaryLegs.findIndex((p) => p.label === leg.label)
      if (index === -1) continue
      const bookmaker = bookmakerKey(leg.bookmaker)
      const sameLeg = group.alternatives.filter((a) => a.leg === index)
      const known = bookmaker === bookmakerKey(primaryLegs[index].bookmaker) || sameLeg.some((a) => a.bookmaker === bookmaker)
      if (!known) group.alternatives.push({ leg: index as 0 | 1, bookmaker, odds: leg.odds })
    }
  }

  return groups
}

function categoryOf(key: string): BookmakerCategory {
  if (LOCAL_IDS.has(key)) return 'local'
  if (EXCHANGES.has(key)) return 'exchange'
  if (CRYPTO.has(key)) return 'crypto'
  return 'other'
}

function leagueShort(league: string) {
  const words = league.split(/\s+/).filter(Boolean)
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]!).join('').toUpperCase()
  return league.slice(0, 3).toUpperCase()
}

function foundAgo(createdTs: number, now: number) {
  const sec = Math.max(1, Math.floor((now - createdTs) / 1000))
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.floor(sec / 60)}m`
  if (sec < 86400) return `${Math.floor(sec / 3600)}t`
  return `${Math.floor(sec / 86400)}d`
}

function accentFor(margin: number): Surebet['accent'] {
  if (margin >= 3) return 'success'
  if (margin >= 2) return 'warning'
  if (margin >= 1) return 'primary'
  return 'violet'
}

function toSurebet({ primary: o, alternatives, variants }: Group, now: number): Surebet {
  return {
    alternatives,
    id: o.id,
    sport: displaySport(o.sport),
    home: { name: o.homeTeam, crest: o.homeLogo ?? null },
    away: { name: o.awayTeam, crest: o.awayLogo ?? null },
    league: o.league,
    country: o.country,
    countryCode: o.countryCode || 'international',
    leagueShort: leagueShort(o.league),
    foundAgo: foundAgo(o.createdTs, now),
    foundAt: o.createdTs,
    time: o.kickoffLabel,
    market: o.player ? `${o.player} · ${o.market}` : o.market,
    profitPct: surebetProfitPct([o.a.odds, o.b.odds]),
    legs: [
      { bookmaker: bookmakerKey(o.a.bookmaker), pick: o.a.label, odds: o.a.odds },
      { bookmaker: bookmakerKey(o.b.bookmaker), pick: o.b.label, odds: o.b.odds },
    ],
    variants: variants.map((variant) => ({
      id: variant.id,
      profitPct: surebetProfitPct([variant.a.odds, variant.b.odds]),
      legs: [
        { bookmaker: bookmakerKey(variant.a.bookmaker), pick: variant.a.label, odds: variant.a.odds },
        { bookmaker: bookmakerKey(variant.b.bookmaker), pick: variant.b.label, odds: variant.b.odds },
      ] as Surebet['legs'],
    })),
    accent: accentFor(o.margin),
    favorite: o.favorite,
  }
}

export async function getSbData(hasOddsAccess = false): Promise<SbData> {
  const [opportunities, catalog, feedMessages] = await Promise.all([
    getAllOpportunities(),
    getBetHeroCatalog().catch(() => []),
    getBetHeroMessages().catch(() => []),
  ])
  const all = opportunities.filter((o) => hasRealBookmakers(o) && isRealistic(o))
  const now = Date.now()
  const fresh = [...all].sort((a, b) => b.createdTs - a.createdTs)
  const grouped = groupOpportunities(all).sort((a, b) => b.primary.margin - a.primary.margin)
  const groupsByCountry = new Map<string, Group[]>()
  for (const group of grouped) {
    const code = group.primary.countryCode?.toLowerCase() || 'international'
    const bucket = groupsByCountry.get(code) ?? []
    if (bucket.length < MAX_COUNTRY_OPPORTUNITIES) bucket.push(group)
    groupsByCountry.set(code, bucket)
  }
  const groups = [...groupsByCountry.values()].flat()
  const countryMap = new Map<string, string>()
  for (const opportunity of all) {
    const code = opportunity.countryCode?.toLowerCase() || 'international'
    countryMap.set(code, opportunity.country || 'International')
  }
  const countries = [...countryMap].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name, 'da'))

  const names = new Map<string, string>(LOCAL_BOOKMAKERS.map((b) => [b.id, b.name]))
  const addName = (raw: string) => {
    const name = raw.replace(/\s*\([^)]*\)\s*$/, '').trim()
    const key = bookmakerKey(name)
    if (key.length > 1 && !NOT_A_BOOKMAKER.test(name) && !names.has(key)) names.set(key, name)
  }
  for (const entry of catalog) addName(entry.name)
  for (const { name } of FILTER_BOOKMAKERS) addName(name)
  const collectFeedBooks = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(collectFeedBooks)
    if (!value || typeof value !== 'object') return
    const row = value as { books_1?: Array<{ name?: string }>; books_2?: Array<{ name?: string }> }
    for (const book of [...(row.books_1 ?? []), ...(row.books_2 ?? [])]) if (book.name) addName(book.name)
    Object.values(value).forEach(collectFeedBooks)
  }
  feedMessages.forEach(collectFeedBooks)
  for (const o of all) {
    for (const raw of [o.a.bookmaker, o.b.bookmaker]) {
      const key = bookmakerKey(raw)
      if (key && !names.has(key)) names.set(key, raw)
    }
  }
  for (const { ids } of BOOKMAKER_COUNTRY_SETS) {
    for (const id of ids) if (!names.has(id)) names.set(id, COUNTRY_BOOKMAKER_NAMES[id] ?? id)
  }
  const bookmakers = [...names.entries()]
    .map(([id, name]) => ({ id, name, category: categoryOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'da'))

  const sportCounts = new Map<string, number>()
  for (const o of all) {
    const label = displaySport(o.sport)
    sportCounts.set(label, (sportCounts.get(label) ?? 0) + 1)
  }
  const sports = [...sportCounts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)

  return {
    surebets: groups.map((g) => {
      const bet = toSurebet(g, now)
      if (hasOddsAccess) return bet
      return {
        ...bet,
        market: '',
        legs: bet.legs.map((leg) => ({ bookmaker: leg.bookmaker, pick: '', odds: 0 })) as Surebet['legs'],
        alternatives: [],
        variants: [],
      }
    }),
    bookmakers,
    sports,
    countries,
    lastScanSec: fresh[0] ? Math.max(1, Math.floor((now - fresh[0].createdTs) / 1000)) : null,
    trend: fresh.slice(0, 12).reverse().map((o) => o.margin),
  }
}
