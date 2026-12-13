import 'server-only'
import { after } from 'next/server'
import { inArray, max } from 'drizzle-orm'
import { db } from '@/lib/db'
import { opportunities } from '@/lib/db/schema'
import { scrapeAll } from '@/lib/scrapers'
import { displayLeague, surebetIdentity, type ScrapedSurebet } from '@/lib/scrapers/types'
import { marginPercent } from '@/lib/odds'
import { MAX_PAIRS_PER_MARKET, MAX_STORED_MARKETS } from '@/lib/limits'

const opportunityKey = (row: typeof opportunities.$inferSelect) => surebetIdentity({
  homeTeam: row.homeTeam,
  awayTeam: row.awayTeam,
  market: row.market,
  player: row.player,
  kickoff: row.kickoff,
  legs: [
    { label: row.aLabel, bookmaker: row.aBookmaker, odds: Number(row.aOdds) },
    { label: row.bLabel, bookmaker: row.bBookmaker, odds: Number(row.bOdds) },
  ],
})

const margin = (item: ScrapedSurebet) => marginPercent(item.legs[0].odds, item.legs[1].odds)

const marketGroupKey = (item: ScrapedSurebet) =>
  [
    item.homeTeam,
    item.awayTeam,
    item.market,
    item.player ?? '',
    item.kickoff.toISOString().slice(0, 10),
    ...item.legs.map((leg) => leg.label.trim()).sort(),
  ].join('|').toLowerCase()

/**
 * Every feed row expands into one candidate per bookmaker pair (thousands in total). Keep every market,
 * and per market only the pairs needed so each bookmaker offering a pick still shows up as an option.
 */
function selectPairsPerMarket(scraped: ScrapedSurebet[]) {
  const byMarket = new Map<string, ScrapedSurebet[]>()
  for (const item of scraped) {
    const key = marketGroupKey(item)
    const bucket = byMarket.get(key) ?? []
    bucket.push(item)
    byMarket.set(key, bucket)
  }

  const groups: ScrapedSurebet[][] = []
  for (const bucket of byMarket.values()) {
    bucket.sort((x, y) => margin(y) - margin(x))
    const chosen: ScrapedSurebet[] = []
    const covered = [new Set<string>(), new Set<string>()]
    for (const item of bucket) {
      const keys = item.legs.map((leg) => leg.bookmaker.toLowerCase())
      const adds = keys.some((key, index) => !covered[index].has(key))
      if (chosen.length > 0 && !adds) continue
      keys.forEach((key, index) => covered[index].add(key))
      chosen.push(item)
      if (chosen.length >= MAX_PAIRS_PER_MARKET) break
    }
    groups.push(chosen)
  }

  groups.sort((x, y) => margin(y[0]) - margin(x[0]))
  return groups.slice(0, MAX_STORED_MARKETS).flat()
}

const MIN_REFRESH_INTERVAL_MS = 20_000

async function refreshedRecently() {
  const [latest] = await db.select({ at: max(opportunities.updatedAt) }).from(opportunities)
  return latest?.at ? Date.now() - new Date(latest.at).getTime() < MIN_REFRESH_INTERVAL_MS : false
}

async function runRefresh() {
  if (await refreshedRecently()) return { ok: true as const, skipped: true as const, count: 0 }

  const { items: scraped, reports } = await scrapeAll()
  if (scraped.length === 0) return { ok: false as const, count: 0, reports }

  const items = selectPairsPerMarket(scraped)

  const stats = await db.transaction(async (tx) => {
    const existing = await tx.select().from(opportunities)
    const byKey = new Map(existing.map((row) => [opportunityKey(row), row]))
    const seen = new Set<number>()
    const toInsert: Array<typeof opportunities.$inferInsert> = []
    const unchanged: number[] = []
    let updated = 0

    for (const item of items) {
      const [a, b] = item.legs
      const values = {
        sport: item.sport,
        country: item.country?.trim() || 'International',
        countryCode: item.countryCode?.trim().toUpperCase() || '',
        league: displayLeague(item.league, item.sport),
        homeTeam: item.homeTeam,
        awayTeam: item.awayTeam,
        market: item.market,
        player: item.player ?? null,
        kickoff: item.kickoff,
        aLabel: a.label,
        aBookmaker: a.bookmaker,
        aOdds: a.odds.toFixed(2),
        bLabel: b.label,
        bBookmaker: b.bookmaker,
        bOdds: b.odds.toFixed(2),
      }
      const match = byKey.get(surebetIdentity(item))
      if (match) {
        seen.add(match.id)
        const same = match.league === values.league && match.country === values.country && match.countryCode === values.countryCode
        if (same) unchanged.push(match.id)
        else {
          await tx.update(opportunities).set({ ...values, updatedAt: new Date() }).where(inArray(opportunities.id, [match.id]))
          updated++
        }
      } else {
        toInsert.push(values)
      }
    }

    for (let i = 0; i < toInsert.length; i += 500) await tx.insert(opportunities).values(toInsert.slice(i, i + 500))
    for (let i = 0; i < unchanged.length; i += 1000) {
      await tx.update(opportunities).set({ updatedAt: new Date() }).where(inArray(opportunities.id, unchanged.slice(i, i + 1000)))
    }
    updated += unchanged.length

    const stale = existing.filter((row) => !seen.has(row.id)).map((row) => row.id)
    for (let i = 0; i < stale.length; i += 1000) await tx.delete(opportunities).where(inArray(opportunities.id, stale.slice(i, i + 1000)))
    return { inserted: toInsert.length, updated, removed: stale.length }
  })

  return { ok: true as const, count: items.length, ...stats, reports }
}

let inFlight: ReturnType<typeof runRefresh> | null = null

export function refreshOpportunities() {
  if (process.env.VERCEL_ENV === 'preview') {
    return Promise.resolve({ ok: true as const, skipped: true as const, count: 0 })
  }
  if (!inFlight) inFlight = runRefresh().finally(() => { inFlight = null })
  return inFlight
}

const STALE_AFTER_MS = 60_000
const RETRY_AFTER_MS = 30_000
let lastVisitAttempt = 0

export function scheduleStaleRefresh(latestUpdateMs: number | null) {
  const now = Date.now()
  if (latestUpdateMs !== null && now - latestUpdateMs < STALE_AFTER_MS) return
  if (now - lastVisitAttempt < RETRY_AFTER_MS) return
  lastVisitAttempt = now
  try {
    after(async () => {
      try {
        await refreshOpportunities()
      } catch (error) {
        console.error('[scanner] background refresh failed', error)
      }
    })
  } catch (error) {
    console.error('[scanner] could not schedule background refresh', error)
  }
}
