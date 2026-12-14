import 'server-only'
import { createHash } from 'node:crypto'
import { getBetHeroMessages } from '@/lib/bethero-ingest'
import { SITE_COUNTRIES, booksForCountry, rowMatchesCountry, uniqueBetHeroRows, type BetHeroRow } from '@/lib/bethero-rows'
import { EMMA_DEFAULTS, stakeFor, type EmmaCountry } from '@/lib/emma/config'

export type EmmaLeg = {
  pick: string
  odds: number
  stake: number
  returns: number
  bookmaker: string
  bookmakerUrl: string | null
  alternativeBookmakers: { name: string; url: string | null }[]
}

export type EmmaSurebet = {
  id: string
  oddsHash: string
  country: string
  sport: string
  league: string
  event: string
  market: string
  kickoff: string | null
  kickoffLocal: string | null
  foundAt: string
  oddsAgeSec: number
  legs: [EmmaLeg, EmmaLeg]
  currency: string
  totalStake: number
  guaranteedReturn: number
  profit: number
  profitPct: number
  status: 'ok' | 'review' | 'rejected'
  publishable: boolean
  checks: { name: string; passed: boolean; note?: string }[]
}

export type EmmaQuery = {
  country: EmmaCountry
  minProfitPct?: number
  maxProfitPct?: number
  stake?: number
  maxOddsAgeSec?: number
  sport?: string
  exclude?: Set<string>
  onlyId?: string
  includeRejected?: boolean
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const roundTo = (value: number, step: number) => Math.max(step, Math.round(value / step) * step)
const money = (value: number) => Math.round(value * 100) / 100

function bookOf(books: { name?: string; url?: string }[] | undefined, country: EmmaCountry) {
  const site = SITE_COUNTRIES.find((entry) => entry.code === country.code)
  const matching = booksForCountry(books, site) ?? []
  const named = matching.filter((book) => book.name)
  const [first, ...rest] = named
  return first
    ? {
        name: first.name!,
        url: first.url ?? null,
        alternatives: rest.map((book) => ({ name: book.name!, url: book.url ?? null })),
      }
    : null
}

/** Splits the stake so both outcomes pay out about the same, then recomputes everything from the rounded stakes. */
function splitStake(odds1: number, odds2: number, total: number, step: number) {
  const w1 = 1 / odds1 / (1 / odds1 + 1 / odds2)
  const stake1 = roundTo(total * w1, step)
  const stake2 = roundTo(total * (1 - w1), step)
  const returns1 = money(stake1 * odds1)
  const returns2 = money(stake2 * odds2)
  const outlay = stake1 + stake2
  const guaranteed = Math.min(returns1, returns2)
  const profit = money(guaranteed - outlay)
  return { stake1, stake2, returns1, returns2, outlay, guaranteed, profit, profitPct: (profit / outlay) * 100 }
}

function build(row: BetHeroRow, query: EmmaQuery, now: number): EmmaSurebet | null {
  const { country } = query
  const odds1 = Number(row.adjusted_odds_1 ?? row.odds_1)
  const odds2 = Number(row.adjusted_odds_2 ?? row.odds_2)
  const book1 = bookOf(row.books_1, country)
  const book2 = bookOf(row.books_2, country)
  if (!book1 || !book2 || !(odds1 > 1) || !(odds2 > 1)) return null

  const pick1 = row.bet_name_1 ?? row.bet_name_short_1 ?? ''
  const pick2 = row.bet_name_2 ?? row.bet_name_short_2 ?? ''
  const market = row.market_1 ?? ''
  const key = row._id ?? `${row.event}|${market}|${pick1}|${pick2}`
  const id = hash(`${country.code}|${key}`)

  const total = query.stake ?? stakeFor(country)
  const split = splitStake(odds1, odds2, total, country.roundTo)
  const seen = Number(row.seenAt ?? row.timestamp_ms ?? now)
  const ageSec = Math.max(0, Math.floor((now - seen) / 1000))
  const maxAge = query.maxOddsAgeSec ?? EMMA_DEFAULTS.maxOddsAgeSec
  const startMs = row.start ? row.start * 1000 : null
  const feedProfit = Number(row.profit)

  const checks: EmmaSurebet['checks'] = [
    { name: 'both_legs_have_local_bookmaker', passed: true },
    { name: 'distinct_outcomes', passed: Boolean(pick1) && Boolean(pick2) && pick1 !== pick2, note: 'Both legs must name different, non-empty outcomes.' },
    { name: 'market_known', passed: Boolean(market) },
    { name: 'distinct_bookmakers', passed: book1.name !== book2.name, note: 'Legs at the same bookmaker are not a real arbitrage.' },
    { name: 'covers_all_outcomes', passed: Boolean(market) && pick1 !== pick2 && 1 / odds1 + 1 / odds2 < 1, note: 'Two-way market assumed from the scanner; implied probabilities sum below 100%.' },
    { name: 'profit_positive_after_rounding', passed: split.profit > 0 },
    { name: 'odds_fresh', passed: ageSec <= maxAge, note: `Odds last seen ${ageSec}s ago, limit ${maxAge}s.` },
    { name: 'event_not_started', passed: startMs === null || startMs > now },
    {
      name: 'profit_matches_scanner',
      passed: !Number.isFinite(feedProfit) || Math.abs(feedProfit - split.profitPct) < 3,
      note: 'Recomputed profit differs from the scanner by 3 points or more.',
    },
  ]

  const reviewAbove = EMMA_DEFAULTS.reviewAboveProfitPct
  const hardFail = checks.some((check) => !check.passed)
  const extraordinary = split.profitPct > reviewAbove
  checks.push({ name: 'profit_not_extraordinary', passed: !extraordinary, note: `Above ${reviewAbove}% must be validated manually.` })

  const status: EmmaSurebet['status'] = hardFail ? 'rejected' : extraordinary ? 'review' : 'ok'

  const leg = (book: NonNullable<typeof book1>, pick: string, odds: number, stake: number, returns: number): EmmaLeg => ({
    pick,
    odds,
    stake,
    returns,
    bookmaker: book.name,
    bookmakerUrl: book.url,
    alternativeBookmakers: book.alternatives,
  })

  return {
    id,
    oddsHash: hash(`${odds1}|${odds2}|${book1.name}|${book2.name}`),
    country: country.code,
    sport: row.sport ?? '',
    league: row.league ?? '',
    event: row.event ?? '',
    market,
    kickoff: startMs ? new Date(startMs).toISOString() : null,
    kickoffLocal: startMs ? new Date(startMs).toLocaleString(country.locale, { timeZone: country.timeZone, dateStyle: 'short', timeStyle: 'short' }) : null,
    foundAt: new Date(seen).toISOString(),
    oddsAgeSec: ageSec,
    legs: [leg(book1, pick1, odds1, split.stake1, split.returns1), leg(book2, pick2, odds2, split.stake2, split.returns2)],
    currency: country.currency,
    totalStake: split.outlay,
    guaranteedReturn: split.guaranteed,
    profit: split.profit,
    profitPct: Math.round(split.profitPct * 100) / 100,
    status,
    publishable: status === 'ok',
    checks,
  }
}

/** Surebets for one country, rebuilt from the stored scanner feed without touching the scanner itself. */
export async function getEmmaSurebets(query: EmmaQuery) {
  const now = Date.now()
  const site = SITE_COUNTRIES.find((entry) => entry.code === query.country.code)
  const messages = await getBetHeroMessages().catch(() => [])
  const rows = uniqueBetHeroRows(messages).filter((row) => (site ? rowMatchesCountry(row, site) : false))

  const minProfit = query.minProfitPct ?? EMMA_DEFAULTS.minProfitPct
  const items = rows
    .map((row) => build(row, query, now))
    .filter((item): item is EmmaSurebet => item !== null)
    .filter((item) => (query.onlyId ? item.id === query.onlyId : true))
    .filter((item) => (query.onlyId ? true : item.profitPct >= minProfit))
    .filter((item) => (query.maxProfitPct === undefined ? true : item.profitPct <= query.maxProfitPct))
    .filter((item) => (query.sport ? item.sport.toLowerCase() === query.sport.toLowerCase() : true))
    .filter((item) => !query.exclude?.has(item.id))
    .filter((item) => query.includeRejected || query.onlyId || item.status !== 'rejected')
    .sort((a, b) => b.profitPct - a.profitPct)

  return { items, generatedAt: new Date(now).toISOString() }
}
