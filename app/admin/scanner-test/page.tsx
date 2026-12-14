import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getOwnerState } from '@/lib/admin'
import { ScannerTestPanel } from '@/components/admin/scanner-test-panel'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Scanner testlab – BetTracker',
  robots: { index: false, follow: false },
}

export default async function ScannerTestPage() {
  const state = await getOwnerState()
  if (state === 'signed-out') redirect('/konto')

  if (state === 'forbidden') {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-16">
        <h1 className="text-2xl font-bold text-foreground">Ingen adgang</h1>
        <p className="text-muted-foreground">Scanner-testlabbet er kun for BetTracker-ejere.</p>
      </main>
    )
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-20 pt-8 lg:px-10 lg:pt-12">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Admin · Preview test</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Global scanner testlab</h1>
        <p className="max-w-3xl text-pretty leading-relaxed text-muted-foreground">
          Kontrollér hvilke sportsgrene, markeder, ligaer, bookmakere og lande de aktive kilder faktisk leverer, før ændringerne rulles ud på den primære side.
        </p>
      </header>

      <aside className="rounded-2xl border border-border bg-muted p-4 text-sm leading-relaxed text-foreground" aria-label="Testmiljø information">
        Brug denne side på grenens Vercel Preview. Testen læser eksterne feeds direkte, men skriver ikke til live-databasen eller sender brugeralarmer.
      </aside>

      <ScannerTestPanel />
    </main>
  )
}
