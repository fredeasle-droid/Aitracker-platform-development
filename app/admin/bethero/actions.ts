'use server'

import { revalidatePath } from 'next/cache'
import { getOwnerState } from '@/lib/admin'
import { syncBetHero } from '@/lib/bethero-sync'

export type SyncOutcome = { ok: boolean; message: string }

export async function syncBetHeroNow(): Promise<SyncOutcome> {
  if ((await getOwnerState()) !== 'owner') return { ok: false, message: 'Kun ejere kan hente data.' }
  const result = await syncBetHero({ authorized: true })
  revalidatePath('/admin/bethero')
  if (!result.ok) return { ok: false, message: result.error }
  if (result.skipped) return { ok: true, message: 'Sprang over, fordi nye data allerede er hentet.' }
  return { ok: true, message: result.summary }
}
