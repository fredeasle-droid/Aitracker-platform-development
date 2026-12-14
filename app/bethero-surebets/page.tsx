import type { Metadata } from 'next'
import { getHasOddsAccess } from '@/app/access-actions'
import { Sidebar } from '@/components/sb/Sidebar'
import { TopBar } from '@/components/sb/TopBar'
import { FilterBar } from '@/components/sb/FilterBar'
import { SurebetTable } from '@/components/sb/SurebetTable'
import { RightPanel } from '@/components/sb/RightPanel'
import { BookmakerFilterProvider } from '@/components/sb/bookmaker-filter'
import { SurebetsProvider } from '@/components/sb/surebets-context'
import { GlobalHeader } from '@/components/site/global-header'
import { getAlertPanelData } from '@/lib/alert-panel-data'
import { getBetHeroCountrySbData } from '@/lib/bethero-sb-data'
import { AutoRefresh } from '@/app/bethero-live/auto-refresh'
import { CountryTabs } from './country-tabs'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Bet Hero surebets', robots: { index: false, follow: false } }

export default async function BetHeroSurebetsPage({ searchParams }: { searchParams: Promise<{ land?: string }> }) {
  const { land } = await searchParams
  const [hasOddsAccess, alerts] = await Promise.all([getHasOddsAccess(), getAlertPanelData()])
  const data = await getBetHeroCountrySbData(land?.toLowerCase() || 'dk', hasOddsAccess)
  const countryName = data.selected === 'alle' ? 'alle lande' : (data.countries[0]?.name ?? 'Danmark')

  return (
    <SurebetsProvider data={data} hasOddsAccess={hasOddsAccess}>
      <BookmakerFilterProvider>
        <AutoRefresh seconds={30} />
        <GlobalHeader className="max-lg:absolute max-lg:inset-x-0 lg:hidden" />
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="relative min-w-0 flex-1 px-4 pb-8 max-lg:pt-16 sm:px-6">
            <div className="relative lg:pl-5">
              <TopBar />
            </div>
            <div className="relative grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-4">
                <CountryTabs counts={data.counts} selected={data.selected} />
                <p className="text-pretty text-sm text-muted-foreground lg:ml-1">
                  {data.selected === 'alle'
                    ? `Bet Hero, alle lande: ${data.total} surebets. Hver surebet vises under hvert land, hvor begge ben er hos licenserede bookmakere. Ingen grænse.`
                    : `Bet Hero, ${countryName}: ${data.total} surebets hvor begge ben er hos bookmakere med licens i ${countryName}. Alle vises, ingen grænse.`}
                </p>
                <div className="lg:ml-0.5">
                  <FilterBar />
                </div>
                <div className="lg:-ml-1">
                  <SurebetTable />
                </div>
              </div>
              <div className="lg:ml-5 xl:ml-0">
                <RightPanel alerts={alerts} />
              </div>
            </div>
          </main>
        </div>
      </BookmakerFilterProvider>
    </SurebetsProvider>
  )
}
