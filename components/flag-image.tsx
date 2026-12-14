'use client'

import { cn } from '@/lib/utils'
import { Flag } from '@/components/flag'

export function FlagImage({ code, label, className }: { code: string; label: string; className?: string }) {
  const rawCode = code.trim().toLowerCase()
  const normalized = ({
    'gb-eng': 'gb',
    'gb-sct': 'gb',
    'gb-wls': 'gb',
    'gb-nir': 'gb',
    per: 'pe',
    dza: 'dz',
  } as Record<string, string>)[rawCode] ?? rawCode

  if (!/^[a-z]{2}$/.test(normalized)) return <Flag code={rawCode} label={label} className={className} />

  const flag = String.fromCodePoint(
    ...Array.from(normalized.toUpperCase(), (letter) => 0x1f1e6 + letter.charCodeAt(0) - 65),
  )

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={cn('inline-flex size-5 shrink-0 items-center justify-center text-[18px] leading-none', className)}
    >
      {flag}
    </span>
  )
}
