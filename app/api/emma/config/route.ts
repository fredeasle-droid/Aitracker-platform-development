import { NextResponse } from 'next/server'
import { requireEmmaKey } from '@/lib/emma/auth'
import { EMMA_COUNTRIES, EMMA_DEFAULTS, autoPublishEnabled, enabledChannels, stakeFor } from '@/lib/emma/config'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const denied = requireEmmaKey(request)
  if (denied) return denied

  const enabled = enabledChannels()
  return NextResponse.json(
    {
      defaults: EMMA_DEFAULTS,
      autoPublish: autoPublishEnabled(),
      countries: EMMA_COUNTRIES.map((country) => ({
        code: country.code,
        currency: country.currency,
        defaultStake: stakeFor(country),
        stakeRoundedTo: country.roundTo,
        locale: country.locale,
        timeZone: country.timeZone,
        channelEnabled: enabled.includes(country.code),
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
