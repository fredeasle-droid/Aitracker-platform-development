import type { Metadata } from 'next'
import Link from 'next/link'
import { getBetHeroMessages, getBetHeroSnapshot } from '@/lib/bethero-ingest'
import { SITE_COUNTRIES, booksForCountry, distinctBetHeroRows, groupByMarket, rowsForCountry, uniqueBetHeroRows, type BetHeroBook as Book } from '@/lib/bethero-rows'
import { AutoRefresh } from './auto-refresh'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Bet Hero live', robots: { index: false, follow: false } }

const bookNames = (books?: Book[]) => [...new Set((books ?? []).map((book) => book.name?.trim()).filter(Boolean))].join(', ')
const formatOdds = (value?: number) => (typeof value === 'number' ? value.toFixed(2) : '-')
const formatKickoff = (start?: number) =>
  start ? new Date(start * 1000).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'

const liveHref = (land?: string, q?: string) => {
  const params = new URLSearchParams()
  if (land) params.set('land', land)
  if (q) params.set('q', q)
  const query = params.toString()
  return query ? `/bethero-live?${query}` : '/bethero-live'
}

export default async function BetHeroLivePage({ searchParams }: { searchParams: Promise<{ q?: string; land?: string }> }) {
  const { q, land } = await searchParams
  const [messages, snapshot] = await Promise.all([getBetHeroMessages(), getBetHeroSnapshot()])

  const stored = uniqueBetHeroRows(messages)
  const all = distinctBetHeroRows(stored)

  const perCountry = SITE_COUNTRIES.map((country) => ({ country, rows: rowsForCountry(stored, country) }))
  const countryCounts = perCountry.map(({ country, rows }) => ({ ...country, count: groupByMarket(rows).length }))
  const activeCountry = countryCounts.find((country) => country.code === land)
  const countryRows = perCountry.find(({ country }) => country.code === land)?.rows ?? all

  const needle = q?.trim().toLowerCase()
  const rows = needle
    ? countryRows.filter((row) =>
        [row.event, row.league, row.sport, row.country_name, row.country, row.market_1, bookNames(row.books_1), bookNames(row.books_2)]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
    : countryRows
  const groups = groupByMarket(rows)

  return (
    <main className="mx-auto flex max-w-[1600px] flex-col gap-4 p-4 md:p-6">
      <AutoRefresh seconds={30} />
      <header className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-balance text-2xl font-semibold text-foreground">Bet Hero live</h1>
          <p className="text-sm text-muted-foreground">
            {activeCountry
              ? `${activeCountry.name}: samme rækker som Bet Heros filter for landet. `
              : 'Alle gemte rækker, uden landefilter og uden sammenlægning. '}
            Viser {groups.length} kampe og markeder ({rows.length} muligheder) af {all.length}.
            {' '}
            <Link href={`/bethero-surebets?land=${activeCountry?.code ?? 'dk'}`} className="text-primary underline underline-offset-2">
              Vis i surebet-visning
            </Link>
            .{snapshot ? ` Sidst opdateret ${snapshot.updatedAt.toLocaleTimeString('da-DK', { timeZone: 'Europe/Copenhagen' })}.` : ' Ingen data gemt endnu.'}
          </p>
        </div>
        <form className="flex gap-2" action="/bethero-live">
          {activeCountry && <input type="hidden" name="land" value={activeCountry.code} />}
          <label className="sr-only" htmlFor="q">
            Søg
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q ?? ''}
            placeholder="Søg hold, liga, marked eller bookmaker"
            className="h-9 w-full min-w-64 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          />
          <button type="submit" className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
            Søg
          </button>
        </form>
      </header>

      <nav aria-label="Land" className="flex flex-wrap gap-2">
        {[{ code: undefined, name: 'Alle', count: groupByMarket(all).length }, ...countryCounts].map((country) => {
          const active = country.code === activeCountry?.code
          return (
            <Link
              key={country.code ?? 'alle'}
              href={liveHref(country.code, q)}
              aria-current={active ? 'page' : undefined}
              className={`rounded-md border px-3 py-1.5 text-sm ${
                active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'
              }`}
            >
              {country.name} ({country.count})
            </Link>
          )
        })}
      </nav>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="bg-muted text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Profit</th>
              <th className="px-3 py-2">Start</th>
              <th className="px-3 py-2">Kamp</th>
              <th className="px-3 py-2">Liga</th>
              <th className="px-3 py-2">Marked</th>
              <th className="px-3 py-2">Ben 1</th>
              <th className="px-3 py-2">Ben 2</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((group) => group.rows.map((row, index) => (
              <tr
                key={`${group.key}-${row._id ?? index}`}
                className={`align-top ${index === 0 ? 'border-t border-border' : 'bg-muted/40'}`}
              >
                <td className="px-3 py-2 font-medium text-foreground">{Number(row.profit ?? 0).toFixed(2)}%</td>
                {index === 0 ? (
                  <>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatKickoff(row.start)}</td>
                    <td className="px-3 py-2 text-foreground">
                      {row.event}
                      {group.rows.length > 1 && (
                        <div className="text-xs text-muted-foreground">{group.rows.length} muligheder på samme marked</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {[row.sport, row.country_name ?? row.country, row.league].filter(Boolean).join(' / ')}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{row.market_1}</td>
                  </>
                ) : (
                  <td colSpan={4} className="px-3 py-2 text-xs text-muted-foreground">
                    Alternativ {index + 1} til samme kamp og marked
                  </td>
                )}
                <td className="px-3 py-2">
                  <div className="text-foreground">
                    {row.bet_name_short_1 ?? row.bet_name_1} @ {formatOdds(row.adjusted_odds_1 ?? row.odds_1)}
                  </div>
                  <div className="text-xs text-muted-foreground">{bookNames(booksForCountry(row.books_1, activeCountry))}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-foreground">
                    {row.bet_name_short_2 ?? row.bet_name_2} @ {formatOdds(row.adjusted_odds_2 ?? row.odds_2)}
                  </div>
                  <div className="text-xs text-muted-foreground">{bookNames(booksForCountry(row.books_2, activeCountry))}</div>
                </td>
              </tr>
            )))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                  Ingen rækker.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  )
}
