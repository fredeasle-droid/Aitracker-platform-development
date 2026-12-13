import 'server-only'
import { scrapeBetHero } from './bethero-rows'
import { scrapeBetMonitor } from './betmonitor'
import { scrapeOddsator } from './oddsator'
import { scrapeSureBetsToday } from './surebets-today'
import { scrapeSureBetDanmark } from './surebetdanmark'
import { scrapeOddsJam } from './oddsjam'
import { isHockeySport, surebetIdentity, type ScrapedSurebet } from './types'
import { isAllowedBookmaker } from '@/lib/allowed-bookmakers'

export type SourceReport = { source: string; ok: boolean; count: number; error?: string }

export type SourceCoverageReport = SourceReport & {
  sports: string[]
  leagues: string[]
  markets: string[]
  bookmakers: string[]
  countries: string[]
  legCounts: Record<string, number>
}

const unique = (values: Array<string | null | undefined>) =>
  [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b))

function coverage(items: ScrapedSurebet[]) {
  const legCounts: Record<string, number> = {}
  for (const item of items) {
    const key = String(item.legs.length)
    legCounts[key] = (legCounts[key] ?? 0) + 1
  }
  return {
    sports: unique(items.map((item) => item.sport)),
    leagues: unique(items.map((item) => item.league)),
    markets: unique(items.map((item) => item.market)),
    bookmakers: unique(items.flatMap((item) => item.legs.map((leg) => leg.bookmaker))),
    countries: unique(items.flatMap((item) => [item.country, item.countryCode])),
    legCounts,
  }
}

// Every scanner source stays registered here. Flip `enabled` to switch one on or off,
// or set SCANNER_SOURCES (comma-separated names) in the environment to override the defaults.
const SOURCES = [
  { source: 'betmonitor', run: scrapeBetMonitor, enabled: true },
  { source: 'surebets-today', run: scrapeSureBetsToday, enabled: true },
  { source: 'oddsator', run: scrapeOddsator, enabled: true },
  { source: 'oddsjam', run: scrapeOddsJam, enabled: true },
  { source: 'bethero', run: scrapeBetHero, enabled: true },
  { source: 'surebetdanmark', run: scrapeSureBetDanmark, enabled: true },
]

function activeSources() {
  const override = process.env.SCANNER_SOURCES?.split(',').map((name) => name.trim().toLowerCase()).filter(Boolean)
  return SOURCES.filter((entry) => (override?.length ? override.includes(entry.source) : entry.enabled))
}

export async function scrapeAll() {
  const active = activeSources()
  const results = await Promise.allSettled(active.map((entry) => entry.run()))
  const reports: SourceReport[] = []
  const coverageReports: SourceCoverageReport[] = []
  const all: ScrapedSurebet[] = []

  results.forEach((result, index) => {
    const { source } = active[index]
    if (result.status === 'fulfilled') {
      reports.push({ source, ok: true, count: result.value.length })
      coverageReports.push({ source, ok: true, count: result.value.length, ...coverage(result.value) })
      all.push(...result.value)
    } else {
      const error = result.reason instanceof Error ? result.reason.message : 'Ukendt fejl'
      reports.push({ source, ok: false, count: 0, error })
      coverageReports.push({
        source, ok: false, count: 0, error,
        sports: [], leagues: [], markets: [], bookmakers: [], countries: [], legCounts: {},
      })
    }
  })

  const now = Date.now()
  const best = new Map<string, ScrapedSurebet>()
  for (const item of all) {
    if (isHockeySport(item.sport) && item.source !== 'oddsjam') continue
    if (item.legs.length !== 2 || item.profit <= 0 || item.kickoff.getTime() < now) continue
    if (!['surebetdanmark', 'bethero', 'oddsjam'].includes(item.source) && !item.legs.every((leg) => isAllowedBookmaker(leg.bookmaker))) continue
    const key = surebetIdentity(item)
    const current = best.get(key)
    if (!current || item.profit > current.profit) best.set(key, item)
  }

  return { items: [...best.values()], reports, coverageReports, diagnosticItems: all.slice(0, 200) }
}
