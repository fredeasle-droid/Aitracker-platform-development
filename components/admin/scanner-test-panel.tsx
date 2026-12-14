'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Check, CircleHelp, LoaderCircle, MapPin, Play, RotateCw } from 'lucide-react'

type SourceReport = {
  source: string
  ok: boolean
  count: number
  error?: string
  sports: string[]
  leagues: string[]
  markets: string[]
  bookmakers: string[]
  countries: string[]
  legCounts: Record<string, number>
}

type DiagnosticItem = {
  source: string
  homeTeam: string
  awayTeam: string
  league: string
  sport: string
  market: string
  kickoff: string
  country?: string | null
  countryCode?: string | null
  legs: Array<{ label: string; bookmaker: string; odds: number }>
}

type ScanResult = {
  reports: SourceReport[]
  diagnosticItems: DiagnosticItem[]
  cached: boolean
}

const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b))
const labelClass = 'text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground'
const chipClass = 'inline-flex rounded-full border border-border bg-muted px-2.5 py-1 text-xs leading-5 text-foreground'

export function ScannerTestPanel() {
  const [result, setResult] = useState<ScanResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const markets = useMemo(() => unique(result?.reports.flatMap((report) => report.markets) ?? []), [result])
  const sports = useMemo(() => unique(result?.reports.flatMap((report) => report.sports) ?? []), [result])
  const bookmakers = useMemo(() => unique(result?.reports.flatMap((report) => report.bookmakers) ?? []), [result])
  const countries = useMemo(() => unique(result?.reports.flatMap((report) => report.countries) ?? []), [result])
  const filteredItems = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    const items = result?.diagnosticItems ?? []
    if (!needle) return items
    return items.filter((item) => [item.source, item.homeTeam, item.awayTeam, item.league, item.sport, item.market, ...item.legs.map((leg) => leg.bookmaker)].some((value) => value.toLocaleLowerCase().includes(needle)))
  }, [query, result])

  async function runScan() {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/scanner-test', { method: 'POST', cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Testscanningen fejlede.')
      setResult(data as ScanResult)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testscanningen fejlede.')
    } finally {
      setLoading(false)
    }
  }

  const sourcesOk = result?.reports.filter((report) => report.ok).length ?? 0
  const totalRows = result?.reports.reduce((sum, report) => sum + report.count, 0) ?? 0
  const legs = result?.reports.reduce((sum, report) => sum + Object.values(report.legCounts).reduce((a, b) => a + b, 0), 0) ?? 0

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <h2 className="text-lg font-bold text-foreground">Læs markedskilderne direkte</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Kører alle aktive feeds, sammenligner sportsgrene, ligaer, markeder og bookmakere, og viser antal udfald pr. marked. Testen ændrer ikke den gemte scannerdata.
          </p>
        </div>
        <button
          type="button"
          onClick={runScan}
          disabled={loading}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : result ? <RotateCw className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {loading ? 'Scanner feeds…' : result ? 'Kør ny test' : 'Kør testscan'}
        </button>
      </section>

      <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
        {loading ? 'Henter data fra tilsluttede kilder. Det kan tage nogle sekunder.' : result ? `Seneste scan: ${new Date().toLocaleString('da-DK')}${result.cached ? ' · resultat fra cache' : ''}` : 'Ingen test kørt endnu.'}
      </p>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          {error}
        </div>
      )}

      {result && (
        <>
          <section aria-label="Scanoversigt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Kilder aktive', value: `${sourcesOk}/${result.reports.length}` },
              { label: 'Rækker fra feeds', value: totalRows.toLocaleString('da-DK') },
              { label: 'Markeder', value: markets.length.toLocaleString('da-DK') },
              { label: 'Bookmakere', value: bookmakers.length.toLocaleString('da-DK') },
            ].map((metric) => (
              <div key={metric.label} className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-4">
                <span className="text-sm text-muted-foreground">{metric.label}</span>
                <span className="text-2xl font-bold tabular-nums text-foreground">{metric.value}</span>
              </div>
            ))}
          </section>

          <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5" aria-labelledby="country-coverage-heading">
            <div className="flex items-start gap-3">
              {countries.length ? <MapPin className="mt-0.5 size-5 text-primary" aria-hidden="true" /> : <CircleHelp className="mt-0.5 size-5 text-muted-foreground" aria-hidden="true" />}
              <div className="flex flex-col gap-1">
                <h2 id="country-coverage-heading" className="text-lg font-bold text-foreground">Landedækning</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {countries.length
                    ? `${countries.length} lande/regioner rapporteret af feeds. Dette er feed-metadata, ikke en garanti for lokal bookmakeradgang.`
                    : 'Kilderne rapporterer ikke landenavne eller landekoder. Dækning pr. land kan derfor ikke bekræftes uden landedata fra feeds eller en eksplicit landemapping.'}
                </p>
              </div>
            </div>
            {countries.length > 0 && <ChipList values={countries} label="Lande og regioner" />}
          </section>

          <section className="grid gap-4 xl:grid-cols-2" aria-label="Markedsdækning">
            <CoverageCard title="Sportsgrene" values={sports} />
            <CoverageCard title="Markeder fra feeds" values={markets} />
            <CoverageCard title="Bookmakere" values={bookmakers} />
            <CoverageCard title="Ligaer / konkurrencer" values={unique(result.reports.flatMap((report) => report.leagues))} />
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5" aria-labelledby="sources-heading">
            <div className="flex flex-col gap-1">
              <h2 id="sources-heading" className="text-lg font-bold text-foreground">Feed-status</h2>
              <p className="text-sm text-muted-foreground">Udfaldstælling viser, hvor mange selectioner hvert feed leverede pr. række.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Feed</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 pr-4 font-medium">Rækker</th>
                    <th className="py-3 pr-4 font-medium">Markeder</th>
                    <th className="py-3 pr-4 font-medium">Bookmakere</th>
                    <th className="py-3 pr-4 font-medium">Udfald / rækker</th>
                  </tr>
                </thead>
                <tbody>
                  {result.reports.map((report) => (
                    <tr key={report.source} className="border-b border-border/70 align-top last:border-0">
                      <th scope="row" className="py-3 pr-4 font-semibold text-foreground">{report.source}</th>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1.5">
                          {report.ok ? <Check className="size-4 text-primary" aria-hidden="true" /> : <AlertTriangle className="size-4 text-destructive" aria-hidden="true" />}
                          {report.ok ? 'OK' : 'Fejl'}
                        </span>
                        {report.error && <p className="mt-1 max-w-56 text-xs text-destructive">{report.error}</p>}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">{report.count}</td>
                      <td className="py-3 pr-4">{report.markets.length}</td>
                      <td className="py-3 pr-4">{report.bookmakers.length}</td>
                      <td className="py-3 pr-4">
                        {Object.entries(report.legCounts).sort(([a], [b]) => Number(a) - Number(b)).map(([count, rows]) => `${count} udfald: ${rows}`).join(' · ') || '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">I alt {legs.toLocaleString('da-DK')} markedrækker på tværs af kilder før deduplikering.</p>
          </section>

          <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5" aria-labelledby="sample-heading">
            <div className="flex flex-col gap-1">
              <h2 id="sample-heading" className="text-lg font-bold text-foreground">Eksempler fra rå feed-rækker</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">Op til 200 rækker vises. Brug søgning til at finde sport, marked, bookmaker eller liga.</p>
            </div>
            <label className="flex flex-col gap-2 text-sm font-medium text-foreground sm:max-w-sm">
              Søg i testdata
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Fx handicap, tennis eller bookmaker"
                className="min-h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
              />
            </label>
            {filteredItems.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-3 pr-4 font-medium">Kamp / konkurrence</th>
                      <th className="py-3 pr-4 font-medium">Sport / marked</th>
                      <th className="py-3 pr-4 font-medium">Udfald / bookmaker</th>
                      <th className="py-3 pr-4 font-medium">Land</th>
                      <th className="py-3 pr-4 font-medium">Kilde</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.slice(0, 100).map((item, index) => (
                      <tr key={`${item.source}-${item.homeTeam}-${item.awayTeam}-${item.market}-${index}`} className="border-b border-border/70 align-top last:border-0">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-foreground">{item.homeTeam} – {item.awayTeam}</p>
                          <p className="text-xs text-muted-foreground">{item.league}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <p>{item.sport}</p>
                          <p className="text-xs text-muted-foreground">{item.market}</p>
                        </td>
                        <td className="py-3 pr-4">
                          {item.legs.map((leg, legIndex) => <p key={`${leg.bookmaker}-${legIndex}`}>{leg.label} · {leg.bookmaker} · {Number(leg.odds).toFixed(2)}</p>)}
                        </td>
                        <td className="py-3 pr-4">{item.country || item.countryCode || 'Ikke oplyst'}</td>
                        <td className="py-3 pr-4">{item.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredItems.length > 100 && <p className="pt-3 text-sm text-muted-foreground">Viser 100 af {filteredItems.length} matchende rækker.</p>}
              </div>
            ) : <p className="text-sm text-muted-foreground">Ingen rækker matcher søgningen.</p>}
          </section>
        </>
      )}
    </div>
  )
}

function CoverageCard({ title, values }: { title: string; values: string[] }) {
  return (
    <section className="flex min-h-32 flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-foreground">{title}</h2>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs tabular-nums text-muted-foreground">{values.length}</span>
      </div>
      {values.length ? <ChipList values={values} label={title} /> : <p className="text-sm text-muted-foreground">Kør et testscan for at se dækningen.</p>}
    </section>
  )
}

function ChipList({ values, label }: { values: string[]; label: string }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label={label}>
      {values.map((value) => <li key={value} className={chipClass}>{value}</li>)}
    </ul>
  )
}
