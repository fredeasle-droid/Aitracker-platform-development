import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import { requireEmmaKey } from '@/lib/emma/auth'
import { findEmmaCountry } from '@/lib/emma/config'
import { getEmmaSurebets } from '@/lib/emma/surebets'

export const dynamic = 'force-dynamic'

const BACKGROUND = '#0b1220'
const PANEL = '#131c2e'
const TEXT = '#f1f5f9'
const MUTED = '#8b9ab3'
const ACCENT = '#22c55e'

export async function GET(request: Request) {
  const denied = requireEmmaKey(request)
  if (denied) return denied

  const params = new URL(request.url).searchParams
  const country = findEmmaCountry(params.get('country'))
  const id = params.get('id')
  const stake = params.get('stake') ? Number(params.get('stake')) : undefined
  if (!country || !id || (stake !== undefined && !(stake > 0))) return NextResponse.json({ error: 'country_and_id_required' }, { status: 400 })

  const { items } = await getEmmaSurebets({ country, onlyId: id, stake })
  const bet = items[0]
  if (!bet) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const fmt = new Intl.NumberFormat(country.locale, { style: 'currency', currency: bet.currency, maximumFractionDigits: 0 })
  const fmt2 = new Intl.NumberFormat(country.locale, { style: 'currency', currency: bet.currency, maximumFractionDigits: 2 })

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: BACKGROUND, color: TEXT, padding: 64, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 34 }}>
          <div style={{ display: 'flex', fontWeight: 700 }}>BetTrackerAI</div>
          <div style={{ display: 'flex', color: MUTED, fontSize: 28 }}>{bet.league || bet.sport}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 56 }}>
          <div style={{ display: 'flex', fontSize: 56, fontWeight: 700, lineHeight: 1.15 }}>{bet.event}</div>
          <div style={{ display: 'flex', fontSize: 30, color: MUTED, marginTop: 16 }}>{[bet.market, bet.kickoffLocal].filter(Boolean).join('  |  ')}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 48, gap: 20 }}>
          {bet.legs.map((leg) => (
            <div key={leg.bookmaker + leg.pick} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: PANEL, borderRadius: 20, padding: '28px 32px' }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', fontSize: 36, fontWeight: 700 }}>{leg.bookmaker}</div>
                <div style={{ display: 'flex', fontSize: 28, color: MUTED, marginTop: 6 }}>{leg.pick}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>{leg.odds.toFixed(2)}</div>
                <div style={{ display: 'flex', fontSize: 28, color: MUTED, marginTop: 6 }}>{fmt.format(leg.stake)}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', background: PANEL, borderRadius: 24, padding: '32px 36px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 30, color: MUTED }}>
            <div style={{ display: 'flex' }}>{fmt.format(bet.totalStake)}</div>
            <div style={{ display: 'flex' }}>{fmt2.format(bet.guaranteedReturn)}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 12 }}>
            <div style={{ display: 'flex', fontSize: 84, fontWeight: 700, color: ACCENT }}>{`+${fmt2.format(bet.profit)}`}</div>
            <div style={{ display: 'flex', fontSize: 40, color: ACCENT, marginLeft: 24 }}>{`${bet.profitPct.toFixed(2)}%`}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { 'Cache-Control': 'no-store' } },
  )
}
