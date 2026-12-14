import { NextResponse } from 'next/server'
import { requireEmmaKey } from '@/lib/emma/auth'
import { EMMA_DEFAULTS, enabledChannels, findEmmaCountry, stakeFor } from '@/lib/emma/config'
import { getEmmaSurebets } from '@/lib/emma/surebets'

export const dynamic = 'force-dynamic'

const number = (value: string | null) => {
  if (value === null || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : NaN
}

export async function GET(request: Request) {
  const denied = requireEmmaKey(request)
  if (denied) return denied

  const params = new URL(request.url).searchParams
  const country = findEmmaCountry(params.get('country'))
  if (!country) return NextResponse.json({ error: 'unknown_country', hint: 'Pass ?country=dk|gb|se|...' }, { status: 400 })

  const minProfitPct = number(params.get('minProfit'))
  const maxProfitPct = number(params.get('maxProfit'))
  const stake = number(params.get('stake'))
  const maxOddsAgeSec = number(params.get('maxAge'))
  const limit = number(params.get('limit'))
  if ([minProfitPct, maxProfitPct, stake, maxOddsAgeSec, limit].some((value) => Number.isNaN(value)) || stake === 0) {
    return NextResponse.json({ error: 'invalid_number_parameter' }, { status: 400 })
  }

  const { items, generatedAt } = await getEmmaSurebets({
    country,
    minProfitPct,
    maxProfitPct,
    stake,
    maxOddsAgeSec,
    sport: params.get('sport') ?? undefined,
    exclude: new Set((params.get('exclude') ?? '').split(',').map((id) => id.trim()).filter(Boolean)),
    onlyId: params.get('id') ?? undefined,
    includeRejected: params.get('includeRejected') === 'true',
  })

  if (params.get('id') && items.length === 0) {
    return NextResponse.json({ error: 'not_found', hint: 'The surebet is no longer in the feed; do not publish it.' }, { status: 404 })
  }

  const page = items.slice(0, Math.min(limit ?? 20, 100))
  return NextResponse.json(
    {
      generatedAt,
      country: country.code,
      currency: country.currency,
      defaultStake: stakeFor(country),
      stakeUsed: stake ?? stakeFor(country),
      minProfitPct: minProfitPct ?? EMMA_DEFAULTS.minProfitPct,
      channelEnabled: enabledChannels().includes(country.code),
      total: items.length,
      count: page.length,
      items: page,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
