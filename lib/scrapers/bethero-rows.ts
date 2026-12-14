import 'server-only'
import { getBetHeroMessages } from '@/lib/bethero-ingest'
import { BOOKMAKER_COUNTRIES, deriveCountry } from '@/lib/countries'
import { bookmakerKey } from '@/lib/local-bookmakers'
import { MAX_REALISTIC_PROFIT_PCT } from '@/lib/limits'
import { displaySport, splitTeams, type ScrapedLeg, type ScrapedSurebet } from './types'

type BetHeroBook = { name?: string }
type BetHeroRow = {
  parent_id?: string
  event?: string
  league?: string
  sport?: string
  country?: string
  country_name?: string
  country_code?: string
  countryCode?: string
  live?: boolean
  start?: number
  timestamp?: number
  profit?: number
  market_1?: string
  market_2?: string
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
}

const baseName = (name: string) => name.replace(/\s*\(.*?\)\s*$/, '').trim()

function lineOf(betName: string | undefined) {
  const match = betName?.match(/([+-]?\d+(?:\.\d+)?)\s*$/)?.[1]
  return match === undefined ? null : Number(match)
}

function legLabel(short: string, betName: string | undefined, line: number | null, market: string | null) {
  const rawLine = betName?.match(/([+-]?\d+(?:\.\d+)?)\s*$/)?.[1]
  const pick = line !== null && rawLine && !/\d/.test(short) ? `${short} ${rawLine}` : short
  return market ? `${pick} (${market})` : pick
}

function listBooks(books: BetHeroBook[] | undefined) {
  const unique = new Map<string, string>()
  for (const book of books ?? []) {
    const name = typeof book.name === 'string' ? baseName(book.name) : ''
    const id = bookmakerKey(name)
    if (name && id && !unique.has(id)) unique.set(id, name)
  }
  return [...unique.values()]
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

function parseRow(row: BetHeroRow, now: number): ScrapedSurebet[] {
  const kickoffTimestamp = row.start ?? row.timestamp
  if (row.live || !kickoffTimestamp) return []
  const kickoff = new Date(kickoffTimestamp * 1000)
  if (kickoff.getTime() < now) return []

  const teams = splitTeams(row.event ?? '')
  const profit = Number(row.profit)
  // Show the odds the bookmaker actually lists; adjusted odds have exchange commission subtracted.
  const oddsA = Number(row.odds_1 ?? row.adjusted_odds_1)
  const oddsB = Number(row.odds_2 ?? row.adjusted_odds_2)
  if (!teams || !(profit > 0) || profit > MAX_REALISTIC_PROFIT_PCT || !(oddsA > 1) || !(oddsB > 1)) return []

  const booksA = listBooks(row.books_1)
  const booksB = listBooks(row.books_2)
  if (!booksA.length || !booksB.length) return []

  const marketA = row.market_1 || row.market_2 || 'Marked'
  const marketB = row.market_2 || row.market_1 || 'Marked'
  const lineA = lineOf(row.bet_name_1)
  const lineB = lineOf(row.bet_name_2)
  const sameMarket = marketA.toLowerCase() === marketB.toLowerCase()
  const sameLine = (lineA === null && lineB === null) || (lineA !== null && lineB !== null && Math.abs(lineA) === Math.abs(lineB))
  const shortA = row.bet_name_short_1 || 'Udfald 1'
  const shortB = row.bet_name_short_2 || 'Udfald 2'
  let market: string
  let labelA = shortA
  let labelB = shortB
  if (sameMarket && sameLine) {
    market = lineA !== null ? `${marketA} ${Math.abs(lineA)}` : marketA
  } else {
    // The legs cover different lines or markets, so each pick carries its own line/market.
    market = sameMarket ? marketA : `${marketA} / ${marketB}`
    labelA = legLabel(shortA, row.bet_name_1, lineA, sameMarket ? null : marketA)
    labelB = legLabel(shortB, row.bet_name_2, lineB, sameMarket ? null : marketB)
  }
  const derivedCountry = deriveCountry([row.country_name, row.country, row.league].filter(Boolean).join(' '))
  const rawCountryCode = (row.country_code ?? row.countryCode)?.trim().toLowerCase()
  const countryCode = rawCountryCode === 'gb' || rawCountryCode === 'uk' ? derivedCountry?.code ?? 'gb-eng' : rawCountryCode || derivedCountry?.code || 'international'
  const countryName = row.country_name?.trim() || derivedCountry?.name || BOOKMAKER_COUNTRIES.find((country) => country.code === countryCode)?.name || row.country?.trim() || 'International'
  const sport = displaySport(row.sport ?? '')
  const league = row.league || 'Ukendt liga'
  const result: ScrapedSurebet[] = []

  for (const bookA of booksA) {
    for (const bookB of booksB) {
      if (bookmakerKey(bookA) === bookmakerKey(bookB)) continue
      const legs: ScrapedLeg[] = [
        { label: labelA, bookmaker: bookA, odds: oddsA },
        { label: labelB, bookmaker: bookB, odds: oddsB },
      ]
      result.push({
        source: 'bethero',
        homeTeam: teams[0],
        awayTeam: teams[1],
        league,
        sport,
        market,
        country: countryName,
        countryCode,
        kickoff,
        profit,
        legs,
      })
    }
  }

  return result
}

export async function scrapeBetHero() {
  const messages = await getBetHeroMessages()
  if (messages.length === 0) throw new Error('Ingen Bet Hero-data gemt endnu')

  const rows: BetHeroRow[] = []
  collectRows(messages, rows)

  const now = Date.now()
  const parsed = rows.flatMap((row) => parseRow(row, now))

  const latest = new Map<string, ScrapedSurebet>()
  for (const item of parsed) {
    const key = `${item.countryCode}|${item.homeTeam}|${item.awayTeam}|${item.market}|${item.legs.map((leg) => `${bookmakerKey(leg.bookmaker)}:${leg.label}`).join('|')}`
    const current = latest.get(key)
    if (!current || item.profit > current.profit) latest.set(key, item)
  }

  return [...latest.values()]
}
