'use client'

import { Headphones, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SupportChat, useSupportChat } from '@/components/home/SupportChat'
import { CallButton, CallPanel, useSupportCall } from '@/components/home/VoiceCall'
import { useLocale } from '@/components/locale-provider'

export function FloatingSupport() {
  const { t, tx } = useLocale()
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const chat = useSupportChat()
  const call = useSupportCall()

  function close() {
    call.close()
    setOpen(false)
    launcher.current?.focus()
  }

  useEffect(() => {
    const openSupport = () => setOpen(true)
    window.addEventListener('open-support-chat', openSupport)
    return () => window.removeEventListener('open-support-chat', openSupport)
  }, [])

  useEffect(() => {
    if (open) closeButton.current?.focus()
  }, [open])

  return (
    <div className="bt-theme font-sans">
      <button
        ref={launcher}
        type="button"
        onClick={() => open ? close() : setOpen(true)}
        aria-label={open ? t('supportClose') : t('supportOpen')}
        aria-expanded={open}
        aria-controls={open ? 'floating-support-panel' : undefined}
        className="btn-glow fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-50 flex size-14 items-center justify-center rounded-full shadow-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring lg:bottom-6 lg:right-6"
      >
        {open ? <X className="size-6" aria-hidden="true" /> : <Headphones className="size-6" aria-hidden="true" />}
      </button>

      {open && (
        <section
          id="floating-support-panel"
          role="dialog"
          aria-label={t('supportDialog')}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.nativeEvent.isComposing && event.keyCode !== 229) close()
          }}
          className="fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] right-4 z-50 flex h-[min(32rem,calc(100dvh-12rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl lg:bottom-24 lg:right-6 lg:h-[min(32rem,calc(100dvh-8rem))]"
        >
          <header className="flex items-center gap-3 border-b border-border px-4 py-3">
            <span className="btn-glow flex size-10 shrink-0 items-center justify-center rounded-full">
              <Headphones className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold">{tx('BetTrackerAI Support')}</h2>
              <p className="text-xs text-muted-foreground">{tx('· skriv eller ring op').replace(/^·\s*/, '')}</p>
            </div>
            <CallButton call={call} phone />
            <button ref={closeButton} type="button" onClick={close} aria-label={t('supportClose')} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          {call.open ? <CallPanel call={call} phone /> : <SupportChat chat={chat} phone suggestions />}
        </section>
      )}
    </div>
  )
}
