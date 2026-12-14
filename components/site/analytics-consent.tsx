'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useLocale } from '@/components/locale-provider'
import { localePath, type Locale } from '@/lib/i18n'

const MEASUREMENT_ID = 'G-C8H7Q2SVK1'
const CONSENT_COOKIE = 'bt_analytics_consent'
type Consent = 'granted' | 'denied' | null

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    __bettrackerGaConfigured?: string
  }
}

const copy: Partial<Record<Locale, { title: string; body: string; accept: string; reject: string; settings: string; privacy: string }>> = {
  da: { title: 'Hjælp os med at forbedre BetTracker', body: 'Hvis du accepterer statistikcookies, bruger vi Google Analytics til at måle besøg, trafikkilder og brugen af siderne. Du kan altid ændre dit valg.', accept: 'Acceptér statistik', reject: 'Afvis statistik', settings: 'Cookieindstillinger', privacy: 'Læs privatlivspolitikken' },
  en: { title: 'Help us improve BetTracker', body: 'If you accept analytics cookies, we use Google Analytics to measure visits, traffic sources and page usage. You can change your choice at any time.', accept: 'Accept analytics', reject: 'Reject analytics', settings: 'Cookie settings', privacy: 'Read the privacy policy' },
  sv: { title: 'Hjälp oss att förbättra BetTracker', body: 'Om du godkänner analyscookies använder vi Google Analytics för att mäta besök, trafikkällor och sid användning. Du kan ändra ditt val när som helst.', accept: 'Acceptera analys', reject: 'Avvisa analys', settings: 'Cookieinställningar', privacy: 'Läs integritetspolicyn' },
  no: { title: 'Hjelp oss med å forbedre BetTracker', body: 'Hvis du godtar analysecookies, bruker vi Google Analytics til å måle besøk, trafikkilder og sidebruk. Du kan endre valget ditt når som helst.', accept: 'Godta analyse', reject: 'Avvis analyse', settings: 'Cookieinnstillinger', privacy: 'Les personvernerklæringen' },
  de: { title: 'Hilf uns, BetTracker zu verbessern', body: 'Wenn du Analyse-Cookies akzeptierst, verwenden wir Google Analytics, um Besuche, Zugriffsquellen und die Seitennutzung zu messen. Du kannst deine Auswahl jederzeit ändern.', accept: 'Analyse akzeptieren', reject: 'Analyse ablehnen', settings: 'Cookie-Einstellungen', privacy: 'Datenschutzerklärung lesen' },
  fr: { title: 'Aidez-nous à améliorer BetTracker', body: 'Si vous acceptez les cookies analytiques, nous utilisons Google Analytics pour mesurer les visites, les sources de trafic et l’utilisation des pages. Vous pouvez modifier votre choix à tout moment.', accept: 'Accepter les statistiques', reject: 'Refuser les statistiques', settings: 'Paramètres des cookies', privacy: 'Lire la politique de confidentialité' },
  es: { title: 'Ayúdanos a mejorar BetTracker', body: 'Si aceptas las cookies analíticas, usamos Google Analytics para medir visitas, fuentes de tráfico y uso de las páginas. Puedes cambiar tu elección cuando quieras.', accept: 'Aceptar analítica', reject: 'Rechazar analítica', settings: 'Configuración de cookies', privacy: 'Leer la política de privacidad' },
  pt: { title: 'Ajude-nos a melhorar o BetTracker', body: 'Se aceitar cookies analíticos, usamos o Google Analytics para medir visitas, origens do tráfego e utilização das páginas. Pode alterar a sua escolha a qualquer momento.', accept: 'Aceitar análise', reject: 'Rejeitar análise', settings: 'Definições de cookies', privacy: 'Ler a política de privacidade' },
  nl: { title: 'Help BetTracker te verbeteren', body: 'Als je analytische cookies accepteert, gebruiken we Google Analytics om bezoeken, verkeersbronnen en paginagebruik te meten. Je kunt je keuze op elk moment wijzigen.', accept: 'Analytics accepteren', reject: 'Analytics weigeren', settings: 'Cookie-instellingen', privacy: 'Privacybeleid lezen' },
  it: { title: 'Aiutaci a migliorare BetTracker', body: 'Se accetti i cookie analitici, usiamo Google Analytics per misurare visite, fonti di traffico e utilizzo delle pagine. Puoi modificare la tua scelta in qualsiasi momento.', accept: 'Accetta statistiche', reject: 'Rifiuta statistiche', settings: 'Impostazioni cookie', privacy: 'Leggi l’informativa sulla privacy' },
  pl: { title: 'Pomóż nam ulepszać BetTracker', body: 'Jeśli zaakceptujesz pliki cookie analityczne, użyjemy Google Analytics do pomiaru wizyt, źródeł ruchu i korzystania ze stron. Możesz zmienić decyzję w dowolnym momencie.', accept: 'Akceptuję analitykę', reject: 'Odrzucam analitykę', settings: 'Ustawienia plików cookie', privacy: 'Przeczytaj politykę prywatności' },
  fi: { title: 'Auta meitä kehittämään BetTrackeria', body: 'Jos hyväksyt analytiikkaevästeet, käytämme Google Analyticsia käyntien, liikenteen lähteiden ja sivujen käytön mittaamiseen. Voit muuttaa valintaasi milloin tahansa.', accept: 'Hyväksy analytiikka', reject: 'Hylkää analytiikka', settings: 'Evästeasetukset', privacy: 'Lue tietosuojakäytäntö' },
}

function readConsent(): Consent {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=(granted|denied)(?:;|$)`))
  return match?.[1] === 'granted' || match?.[1] === 'denied' ? match[1] : null
}

function GoogleAnalytics({ consent, pathname, query }: { consent: Consent; pathname: string; query: string }) {
  const lastPage = useRef<string | null>(null)

  useEffect(() => {
    if (consent !== 'granted') {
      lastPage.current = null
      return
    }

    window.dataLayer ??= []
    window.gtag ??= (...args: unknown[]) => window.dataLayer?.push(args)

    if (window.__bettrackerGaConfigured !== MEASUREMENT_ID) {
      window.gtag('js', new Date())
      window.gtag('config', MEASUREMENT_ID, { send_page_view: false })
      window.__bettrackerGaConfigured = MEASUREMENT_ID

      if (!document.querySelector(`script[data-bettracker-ga="${MEASUREMENT_ID}"]`)) {
        const script = document.createElement('script')
        script.async = true
        script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
        script.dataset.bettrackerGa = MEASUREMENT_ID
        document.head.appendChild(script)
      }
    }

    const page = `${pathname}${query ? `?${query}` : ''}`
    if (lastPage.current === page) return
    lastPage.current = page
    window.gtag('event', 'page_view', {
      page_path: page,
      page_title: document.title,
      page_location: window.location.href,
    })
  }, [consent, pathname, query])

  return null
}

export function AnalyticsConsent() {
  const { locale } = useLocale()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [consent, setConsent] = useState<Consent>(null)
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const text = copy[locale] ?? copy.en!
  const query = searchParams.toString()

  useEffect(() => {
    const stored = readConsent()
    setConsent(stored)
    setOpen(stored === null)
    setReady(true)
  }, [])

  function choose(value: Exclude<Consent, null>) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${CONSENT_COOKIE}=${value}; path=/; max-age=15552000; samesite=lax${secure}`
    setConsent(value)
    setOpen(false)
  }

  return (
    <>
      <GoogleAnalytics consent={consent} pathname={pathname} query={query} />
      {ready && open ? (
        <section className="fixed inset-x-3 bottom-3 z-[100] mx-auto flex max-w-5xl flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:inset-x-6 sm:bottom-6 sm:flex-row sm:items-center sm:justify-between sm:p-6" aria-label={text.title}>
          <div className="flex max-w-2xl flex-col gap-2">
            <h2 className="text-base font-bold">{text.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{text.body}</p>
            <Link href={localePath(locale, '/privatlivspolitik')} className="w-fit text-sm font-semibold text-primary underline underline-offset-4">{text.privacy}</Link>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:w-48">
            <button type="button" onClick={() => choose('granted')} className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">{text.accept}</button>
            <button type="button" onClick={() => choose('denied')} className="min-h-11 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground">{text.reject}</button>
          </div>
        </section>
      ) : ready ? (
        <button type="button" onClick={() => setOpen(true)} className="fixed bottom-3 left-3 z-[90] min-h-10 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-lg sm:bottom-5 sm:left-5">{text.settings}</button>
      ) : null}
    </>
  )
}
