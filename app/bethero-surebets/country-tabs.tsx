import Link from 'next/link'
import { FlagImage } from '@/components/flag-image'
import type { BetHeroCountryCount } from '@/lib/bethero-sb-data'

export function CountryTabs({ counts, selected }: { counts: BetHeroCountryCount[]; selected: string }) {
  const total = counts.reduce((sum, c) => sum + c.count, 0)
  const tabs = [{ code: 'alle', name: 'Alle lande', count: total }, ...counts]

  return (
    <nav aria-label="Vælg land" className="flex flex-wrap gap-2 lg:ml-1">
      {tabs.map((tab) => {
        const active = tab.code === selected
        return (
          <Link
            key={tab.code}
            href={`/bethero-surebets?land=${tab.code}`}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm transition ${
              active
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border-glow bg-surface-deep/70 text-foreground/85 hover:bg-surface'
            }`}
          >
            {tab.code !== 'alle' && <FlagImage code={tab.code} label="" className="size-4" />}
            <span className="font-semibold">{tab.name}</span>
            <span className={active ? 'text-primary-foreground/80' : 'text-muted-foreground'}>{tab.count}</span>
          </Link>
        )
      })}
    </nav>
  )
}
