import { NextResponse } from 'next/server'
import { getOwnerState } from '@/lib/admin'
import { scrapeAll } from '@/lib/scrapers'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

let inFlight: ReturnType<typeof scrapeAll> | null = null
let cached: Awaited<ReturnType<typeof scrapeAll>> | null = null
let cachedAt = 0
const CACHE_MS = 30_000

export async function POST() {
  const state = await getOwnerState()
  if (state !== 'owner') {
    return NextResponse.json({ error: state === 'signed-out' ? 'Unauthorized' : 'Forbidden' }, { status: state === 'signed-out' ? 401 : 403 })
  }

  if (cached && Date.now() - cachedAt < CACHE_MS) {
    return NextResponse.json({ reports: cached.coverageReports, diagnosticItems: cached.diagnosticItems, cached: true }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (!inFlight) {
    inFlight = scrapeAll()
      .then((result) => {
        cached = result
        cachedAt = Date.now()
        return result
      })
      .finally(() => {
        inFlight = null
      })
  }

  try {
    const result = await inFlight
    return NextResponse.json({ reports: result.coverageReports, diagnosticItems: result.diagnosticItems, cached: false }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[scanner-test] source scan failed', error)
    return NextResponse.json({ error: 'Testscanningen kunne ikke gennemføres.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
