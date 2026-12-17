import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getOwnerState } from '@/lib/admin'
import { getBetHeroMessages, getBetHeroSnapshot } from '@/lib/bethero-ingest'
import { getSessionInfo } from '@/lib/scraper-session'
import { resolveBetHeroCookie } from '@/lib/bethero-cookie'
import { BETHERO_SOURCE, getCountryFilters } from '@/lib/scrapers/bethero'
import { bookNames, collectMonitorRows, formatAge, rowsForCountry, summarizeByCountry } from '@/lib/bethero-monitor'
import { SyncButton } from './sync-button'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
export const metadata: Metadata = { title: 'Bet Hero overvågning – BetTracker', robots: { index: false, follow: false } }

const formatOdds = (value?: number) => (typeof value === 'number' ? value.toFixed(2) : '-')
const formatKickoff = (start?: number) =>
  start ? new Date(start * 1000).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'

type Check = { label: string; ok: boolean; detail: string }

export default async function BetHeroMonitorPage({ searchParams }: { searchParams: Promise<{ land?: string }> }) {
  const state = await getOwnerState()
  if (state === 'signed-out') redirect('/konto')
  if (state === 'forbidden') {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-16">
        <h1 className="text-2xl font-bold text-foreground">Ingen adgang</h1>
        <p className="text-muted-foreground">Siden er kun for BetTracker-ejere.</p>
      </main>
    )
  }

  const { land } = await searchParams
  const filters = getCountryFilters()
  const [messages, snapshot, session, cookie] = await Promise.all([
    getBetHeroMessages(),
    getBetHeroSnapshot(),
    getSessionInfo(BETHERO_SOURCE).catch(() => null),
    resolveBetHeroCookie().catch(() => null),
  ])

  const rows = collectMonitorRows(messages)
  const { countries, untagged, tagged } = summarizeByCountry(rows, filters)
  const snapshotAge = snapshot ? Date.now() - snapshot.updatedAt.getTime() : Number.POSITIVE_INFINITY
  const withData = countries.filter((country) => country.rows > 0).length
  const activeCountry = countries.find((country) => country.code === land)
  const countryRows = activeCountry ? rowsForCountry(rows, activeCountry.code).slice(0, 150) : []

  const checks: Check[] = [
    { label: '1. Cookie til Bet Hero', ok: Boolean(cookie), detail: cookie ? 'Cookie er gemt.' : 'Ingen cookie. Læg den ind under Kilder.' },
    {
      label: '2. Sidste hentning',
      ok: Boolean(session?.lastStatus?.startsWith('OK')),
      detail: session?.lastStatus ? `${session.lastStatus.slice(0, 160)}` : 'Ingen hentning registreret endnu.',
    },
    { label: '3. Data er friske (under 5 min.)', ok: snapshotAge < 5 * 60 * 1000, detail: `Sidst gemt ${formatAge(snapshotAge)}.` },
    { label: '4. Alle lande har data', ok: withData === Object.keys(filters).length && withData > 0, detail: `${withData} af ${Object.keys(filters).length} lande har kampe.` },
    {
      label: '5. Ingen rækker uden land',
      ok: untagged === 0,
      detail: untagged === 0 ? 'Alle rækker kommer fra et landefilter.' : `${untagged} rækker mangler land. Det er rester fra browser-scriptet og blander tallene.`,
    },
  ]

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-20 pt-8 lg:px-10 lg:pt-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Admin</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-foreground">Bet Hero overvågning</h1>
        <p className="max-w-3xl text-pretty leading-relaxed text-muted-foreground">
          Her kan du følge, hvad serveren henter fra Bet Hero for hvert land, og sammenligne med Bet Hero selv. Tallene er præcis det, Bet Hero returnerer for landets gemte filter.
        </p>
      </header>

      <section aria-label="Sundhedstjek" className="flex flex-col gap-3 rounded-xl border border-border p-4">
        <h2 className="text-lg font-semibold text-foreground">Trin for trin: virker kæden?</h2>
        <ul className="flex flex-col gap-2">
          {checks.map((check) => (
            <li key={check.label} className="flex flex-col gap-0.5 rounded-md bg-muted px-3 py-2 text-sm">
              <span className="flex items-center gap-2 font-medium text-foreground">
                <span className={`rounded px-1.5 py-0.5 text-xs ${check.ok ? 'bg-primary text-primary-foreground' : 'bg-destructive text-primary-foreground'}`}>
                  {check.ok ? 'OK' : 'Fejl'}
                </span>
                {check.label}
              </span>
              <span className="text-muted-foreground">{check.detail}</span>
            </li>
          ))}
        </ul>
        <SyncButton />
      </section>

      <section aria-label="Lande" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          Kampe pr. land <span className="text-sm font-normal text-muted-foreground">({tagged} rækker i alt)</span>
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Land</th>
                <th className="px-3 py-2">Rækker</th>
                <th className="px-3 py-2">Kampe</th>
                <th className="px-3 py-2">Bedste profit</th>
                <th className="px-3 py-2">Bookmakere (antal rækker)</th>
              </tr>
            </thead>
            <tbody>
              {countries.map((country) => (
                <tr key={country.code} className={`border-t border-border align-top ${country.code === activeCountry?.code ? 'bg-muted' : ''}`}>
                  <td className="px-3 py-2 font-medium text-foreground">
                    <Link href={`/admin/bethero?land=${country.code}`} className="uppercase text-primary underline-offset-2 hover:underline">
                      {country.code}
                    </Link>
                    {!country.filterId && <span className="ml-2 text-xs text-destructive">intet filter</span>}
                  </td>
                  <td className={`px-3 py-2 ${country.rows === 0 ? 'text-destructive' : 'text-foreground'}`}>{country.rows}</td>
                  <td className="px-3 py-2 text-foreground">{country.matches}</td>
                  <td className="px-3 py-2 text-foreground">{country.bestProfit === null ? '-' : `${country.bestProfit.toFixed(2)}%`}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {country.bookmakers.slice(0, 10).map((book) => `${book.name} (${book.count})`).join(', ') || '-'}
                    {country.bookmakers.length > 10 && ` +${country.bookmakers.length - 10} flere`}
                  </td>
                </tr>
              ))}
              {untagged > 0 && (
                <tr className="border-t border-border">
                  <td className="px-3 py-2 font-medium text-destructive">Uden land</td>
                  <td className="px-3 py-2 text-destructive">{untagged}</td>
                  <td colSpan={3} className="px-3 py-2 text-muted-foreground">
                    Disse rækker kommer ikke fra et landefilter og hører ikke hjemme her.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {activeCountry && (
        <section aria-label={`Kampe i ${activeCountry.code.toUpperCase()}`} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-foreground">
            <span className="uppercase">{activeCountry.code}</span>: de {countryRows.length} bedste af {activeCountry.rows} rækker
          </h2>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-muted text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Profit</th>
                  <th className="px-3 py-2">Start</th>
                  <th className="px-3 py-2">Kamp</th>
                  <th className="px-3 py-2">Marked</th>
                  <th className="px-3 py-2">Ben 1</th>
                  <th className="px-3 py-2">Ben 2</th>
                </tr>
              </thead>
              <tbody>
                {countryRows.map((row, index) => (
                  <tr key={row._id ?? index} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-medium text-foreground">{Number(row.profit ?? 0).toFixed(2)}%</td>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatKickoff(row.start)}</td>
                    <td className="px-3 py-2 text-foreground">
                      {row.event}
                      <div className="text-xs text-muted-foreground">{[row.sport, row.league].filter(Boolean).join(' / ')}</div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{row.market_1}</td>
                    <td className="px-3 py-2">
                      <div className="text-foreground">
                        {row.bet_name_short_1 ?? row.bet_name_1} @ {formatOdds(row.adjusted_odds_1 ?? row.odds_1)}
                      </div>
                      <div className="text-xs text-muted-foreground">{bookNames(row.books_1).join(', ')}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-foreground">
                        {row.bet_name_short_2 ?? row.bet_name_2} @ {formatOdds(row.adjusted_odds_2 ?? row.odds_2)}
                      </div>
                      <div className="text-xs text-muted-foreground">{bookNames(row.books_2).join(', ')}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  )
}
