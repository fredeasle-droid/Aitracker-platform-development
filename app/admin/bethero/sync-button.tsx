'use client'

import { useState, useTransition } from 'react'
import { syncBetHeroNow, type SyncOutcome } from './actions'

export function SyncButton() {
  const [pending, startTransition] = useTransition()
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null)

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => setOutcome(await syncBetHeroNow()))}
        className="h-10 w-fit rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? 'Henter fra Bet Hero (kan tage op til et minut)…' : 'Hent data fra Bet Hero nu'}
      </button>
      {outcome && (
        <p role="status" className={`text-sm ${outcome.ok ? 'text-foreground' : 'text-destructive'}`}>
          {outcome.ok ? 'Færdig: ' : 'Fejl: '}
          {outcome.message}
        </p>
      )}
    </div>
  )
}
