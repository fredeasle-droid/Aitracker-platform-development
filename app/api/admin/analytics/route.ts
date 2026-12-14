import { NextResponse } from 'next/server'
import { getOwnerState } from '@/lib/admin'
import { getGa4DashboardData } from '@/lib/ga4-analytics'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const state = await getOwnerState()
  if (state === 'signed-out') return NextResponse.json({ error: 'Log ind for at fortsætte.' }, { status: 401 })
  if (state === 'forbidden') return NextResponse.json({ error: 'Kun ejere har adgang til analytics.' }, { status: 403 })

  try {
    return NextResponse.json(await getGa4DashboardData(), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    const { email } = process.env.GSC_CLIENT_EMAIL ? { email: process.env.GSC_CLIENT_EMAIL } : { email: null }
    const message = error instanceof Error ? error.message : 'Ukendt fejl fra Google Analytics.'
    return NextResponse.json(
      {
        error: message,
        serviceAccountEmail: email,
        setupHint: email && process.env.GSC_PRIVATE_KEY
          ? `Kontrollér, at Google Analytics Data API er aktiveret, og at ${email} har rollen Viewer på GA4-ejendommen.`
          : 'Kontrollér, at både GSC_CLIENT_EMAIL og GSC_PRIVATE_KEY er konfigureret på serveren.',
      },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}
