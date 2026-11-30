'use client'

import useSWR from 'swr'
import { Activity, Eye, RefreshCw, Users, Waves, type LucideIcon } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Card } from '@/components/konto/min-side/ui'

type AnalyticsData = {
  activeUsers: number
  today: { activeUsers: number; sessions: number; pageViews: number }
  series: { date: string; label: string; activeUsers: number; sessions: number; pageViews: number }[]
  minuteSeries: { minute: number; label: string; activeUsers: number }[]
  updatedAt: string
  serviceAccountEmail: string
}

type AnalyticsError = { error: string; setupHint?: string; serviceAccountEmail?: string | null }

const chartConfig = {
  sessions: { label: 'Besøg', color: 'var(--chart-1)' },
  activeUsers: { label: 'Aktive brukere', color: 'var(--chart-2)' },
} satisfies ChartConfig

async function fetchAnalytics(url: string) {
  const response = await fetch(url, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'Kunne ikke hente GA4-data.'), { info: result as AnalyticsError })
  return result as AnalyticsData
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value))
}

function Stat({ label, value, icon: Icon, note }: { label: string; value: number; icon: LucideIcon; note?: string }) {
  return (
    <div className="flex min-h-24 flex-col justify-between rounded-xl border border-[#183754] bg-[#0a1725] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#a8c0d8] sm:text-[13px]">{label}</span>
        <Icon className="size-4 shrink-0 text-[#4db5ff]" aria-hidden="true" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold tabular-nums text-[#f3f6fc]">{value.toLocaleString('da-DK')}</span>
        {note && <span className="text-xs text-[#7f95b0]">{note}</span>}
      </div>
    </div>
  )
}

export function AdminAnalyticsDashboard() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<AnalyticsData, Error>('/api/admin/analytics', fetchAnalytics, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    keepPreviousData: true,
  })
  const detail = (error as (Error & { info?: AnalyticsError }) | undefined)?.info
  const latestActive = data?.minuteSeries.at(-1)?.activeUsers ?? 0

  return (
    <Card title="Live besøgsdashboard" icon={<Activity />}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <p className="text-[13px] leading-relaxed text-[#a8c0d8]">
            Aktive brugere er GA4s rullende 30-minutters tal. Data opdateres automatisk hvert 30. sekund.
          </p>
          <button
            type="button"
            onClick={() => void mutate()}
            disabled={isValidating}
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-[#344861] bg-[#0a1725] px-3 text-sm font-semibold text-[#e6ecf7] hover:bg-[#102744] disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className={`size-4 ${isValidating ? 'animate-spin' : ''}`} aria-hidden="true" />
            Opdater
          </button>
        </div>

        {error ? (
          <div role="alert" className="flex flex-col gap-2 rounded-xl border border-[#6b2a35] bg-[#1c0b11] p-4 text-sm text-[#ffb1b9]">
            <p className="font-semibold">GA4-data kunne ikke hentes</p>
            <p>{detail?.setupHint ?? error.message}</p>
            {detail?.serviceAccountEmail && <p className="break-all text-xs text-[#d4a0a5]">Servicekonto: {detail.serviceAccountEmail}</p>}
          </div>
        ) : isLoading ? (
          <div className="flex min-h-36 items-center justify-center rounded-xl border border-[#183754] bg-[#0a1725] text-sm text-[#a8c0d8]" role="status">
            Henter GA4-statistik…
          </div>
        ) : data ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              <Stat label="Aktive siste 30 min" value={data.activeUsers} icon={Users} />
              <Stat label="Brukere i dag" value={data.today.activeUsers} icon={Activity} />
              <Stat label="Besøk i dag" value={data.today.sessions} icon={Waves} />
              <Stat label="Sidevisninger i dag" value={data.today.pageViews} icon={Eye} />
            </div>

            <section className="flex flex-col gap-3 rounded-xl border border-[#183754] bg-[#0a1725] p-3 sm:p-4" aria-labelledby="analytics-trend-title">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 id="analytics-trend-title" className="text-sm font-semibold text-[#e6ecf7]">Besøk og aktive brukere</h3>
                  <p className="text-xs text-[#7f95b0]">Seneste 7 dage</p>
                </div>
                <p className="text-xs text-[#7f95b0]">Opdateret {formatTime(data.updatedAt)}</p>
              </div>
              <ChartContainer config={chartConfig} className="h-52 w-full aspect-auto sm:h-64">
                <AreaChart data={data.series} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={18} />
                  <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltipContent />} />
                  <Area type="monotone" dataKey="sessions" stroke="var(--color-sessions)" fill="var(--color-sessions)" fillOpacity={0.12} strokeWidth={2} />
                  <Area type="monotone" dataKey="activeUsers" stroke="var(--color-activeUsers)" fill="var(--color-activeUsers)" fillOpacity={0.08} strokeWidth={2} />
                </AreaChart>
              </ChartContainer>
            </section>

            <section className="flex flex-col gap-2 rounded-xl border border-[#183754] bg-[#0a1725] p-3 sm:p-4" aria-labelledby="analytics-minute-title">
              <div className="flex items-center justify-between gap-2">
                <h3 id="analytics-minute-title" className="text-sm font-semibold text-[#e6ecf7]">Aktivitet per minut</h3>
                <span className="text-xs text-[#7f95b0]">Siste 30 min</span>
              </div>
              <div className="flex h-14 items-end gap-1" role="img" aria-label={`Aktivitet per minutt de siste 30 minuttene. ${latestActive} aktive brukere siste minutt.`}>
                {data.minuteSeries.map((point) => {
                  const peak = Math.max(...data.minuteSeries.map((item) => item.activeUsers), 1)
                  const height = Math.max((point.activeUsers / peak) * 100, 4)
                  return (
                    <div
                      key={point.minute}
                      title={`${point.label}: ${point.activeUsers} aktive brukere`}
                      className="min-w-0 flex-1 rounded-t-sm bg-[#4db5ff]"
                      style={{ height: `${height}%`, opacity: point.minute === 0 ? 1 : 0.55 }}
                    />
                  )
                })}
              </div>
              <p className="text-xs text-[#7f95b0]">Siste GA4-minut: {latestActive.toLocaleString('da-DK')} aktive brukere</p>
            </section>

            <p className="text-xs leading-relaxed text-[#7f95b0]">
              GA4 måler kun besøk fra personer som har godtatt statistikcookies. Tallene kan derfor være lavere enn det samlede antallet besøk.
            </p>
          </>
        ) : null}
      </div>
    </Card>
  )
}
