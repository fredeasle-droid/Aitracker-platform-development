'use client'

import { useState } from 'react'
import Link from '@/components/localized-link'
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Calendar,
  Check,
  CircleHelp,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Minus,
  Smartphone,
  Star,
  Trophy,
  UserRound,
  Zap,
} from 'lucide-react'
import { BarsIcon } from '@/components/icons'
import { Flag } from '@/components/flag'
import { authClient } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { plans, type Plan } from '@/app/konto/plans'
import { StripeCheckout } from '@/components/konto/stripe-checkout'
import { LoginStep } from '@/app/konto/login-step'
import { OnboardingStep } from '@/components/konto/onboarding-step'
import { useLocale } from '@/components/locale-provider'
import { LOCALES, PHONE_DIALING_CODES } from '@/lib/i18n'
import { localizedInternalHref } from '@/lib/localized-href'

const STEPS = ['Dine oplysninger', 'Vælg abonnement', 'Betalingsoplysninger'] as const

const panel = 'rounded-2xl border border-[#183252] bg-[linear-gradient(135deg,#071426_0%,#06101e_60%,#071a2a_100%)]'
const shell = 'flex h-14 items-center gap-3 rounded-xl border border-[#1d3a5f] bg-[#071428] px-4 text-[#c3cde2] transition-colors focus-within:border-primary'
const input = 'min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-[#8fa3c4]'
const primaryButton =
  'flex h-16 items-center justify-center gap-3 rounded-2xl bg-[linear-gradient(100deg,#1682ff_0%,#1a63f0_55%,#5a3ff0_100%)] text-[19px] font-bold text-white shadow-[0_14px_34px_-14px_#1682ff] transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60'

type Props = {
  step: number
  setStep: (step: number) => void
  plan: Plan
  setPlan: (plan: Plan) => void
  submitted: boolean
  onSubmitted: () => void
  loginMode: boolean
  setLoginMode: (value: boolean) => void
  allowTestAccess: boolean
  returnTo?: string
}

export function DesktopFlow({ step, setStep, plan, setPlan, submitted, onSubmitted, loginMode, setLoginMode, allowTestAccess, returnTo }: Props) {
  const { locale } = useLocale()
  if (loginMode) {
    return (
      <div className="mx-auto w-full max-w-[520px] pt-6">
        <div className={cn(panel, 'p-8')}>
          <LoginStep onBack={() => setLoginMode(false)} onNext={() => window.location.assign(localizedInternalHref(locale, returnTo ?? '/'))} />
        </div>
      </div>
    )
  }

  if (submitted) return <OnboardingStep />

  return (
    <div className="mx-auto w-full max-w-[930px]">
      <Stepper step={step} />
      {step === 1 && <DetailsStep onNext={() => setStep(2)} onLogin={() => setLoginMode(true)} />}
      {step === 2 && <PlanStep plan={plan} setPlan={setPlan} onBack={() => setStep(1)} onNext={() => setStep(3)} allowTestAccess={allowTestAccess} onTestAccess={onSubmitted} />}
      {step === 3 && <PaymentStep plan={plan} onBack={() => setStep(2)} onChangePlan={() => setStep(2)} onSubmit={onSubmitted} />}
    </div>
  )
}

function Stepper({ step }: { step: number }) {
  const { tx } = useLocale();
  return (
    <ol className="mx-auto mb-10 mt-2 flex w-full max-w-[740px]" aria-label={`Trin ${step} af 3`}>
      {STEPS.map((label, index) => {
        const number = index + 1
        const done = step > number
        const current = step === number
        return (
          <li key={label} className="relative flex flex-1 flex-col items-center gap-3" aria-current={current ? 'step' : undefined}>
            {number < STEPS.length && (
              <span aria-hidden="true" className={cn('absolute left-1/2 top-6 h-0.5 w-full', done ? 'bg-primary' : 'bg-[#1d3a5f]')} />
            )}
            <span
              className={cn(
                'relative z-10 flex size-12 items-center justify-center rounded-full border-2 text-[18px] font-semibold',
                current && 'border-primary bg-primary text-primary-foreground shadow-[0_0_28px_-4px_var(--primary)]',
                done && 'border-primary bg-[#071a33] text-primary',
                !current && !done && 'border-[#2a4a76] bg-[#071428] text-[#d5ddef]',
              )}
            >
              {done ? <Check className="size-6" aria-hidden="true" /> : number}
            </span>
            <span className={cn('text-[15px]', current ? 'font-bold text-white' : 'text-[#c3cde2]', done && 'text-[#e6ecf7]')}>{tx(label)}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Title({ before, accent }: { before?: string; accent: string }) {
  const { tx } = useLocale();
  return (
    <h1 className="text-balance text-center text-[54px] font-extrabold leading-[1.05] tracking-tight">
      {tx(before)}
      <span className="bg-[linear-gradient(90deg,#1593ff_0%,#4a7bff_55%,#7a45f0_100%)] bg-clip-text text-transparent">{tx(accent)}</span>
    </h1>
  )
}

function Field({ id, label, icon, children, className }: { id: string; label: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  const { tx } = useLocale();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-[15px] font-semibold text-white">
        {tx(label)}
      </label>
      <div className={shell}>
        <span className="shrink-0 [&_svg]:size-6" aria-hidden="true">
          {tx(icon)}
        </span>
        {tx(children)}
      </div>
    </div>
  )
}

function BackButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const { tx } = useLocale();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex items-center justify-center gap-3 text-[18px] text-[#e6ecf7] transition-colors hover:text-white', className)}
    >
      <ArrowLeft className="size-6 text-primary" aria-hidden="true" />
      {tx("Tilbage")}</button>
  )
}

const BENEFITS = [
  { icon: Zap, title: 'Live scanning', text: 'Vi scanner 24/7 hos 2.000+ bookmakere.' },
  { icon: BarsIcon, title: 'Oddsberegner', text: 'Beregn din sikre indsatsfordeling.' },
  { icon: Trophy, title: 'Statistik', text: 'Se resultater og afkast.' },
  { icon: Star, title: 'Favoritter', text: 'Gem dine favoritkampe.' },
] as const

function DetailsStep({ onNext, onLogin }: { onNext: () => void; onLogin: () => void }) {
  const { t, tx, locale } = useLocale();
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const phoneCountry = new Intl.DisplayNames([LOCALES[locale].tag], { type: 'region' }).of(LOCALES[locale].countryCode) ?? LOCALES[locale].label

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const data = new FormData(event.currentTarget)
    const phone = String(data.get('phone') ?? '').trim()
    try {
      const result = await authClient.signUp.email({
        name: String(data.get('name')).trim(),
        username: String(data.get('username')).trim(),
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
        ...(phone ? { phone: `+${PHONE_DIALING_CODES[locale]} ${phone}` } : {}),
      })
      if (result.error) {
        setError(t('signupFailedDesk'))
        return
      }
      onNext()
    } catch {
      setError('Der opstod en forbindelsesfejl. Kontrollér din internetforbindelse og prøv igen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <Title before="Dine " accent={tx("oplysninger")} />
      <p className="mx-auto mt-4 max-w-[640px] text-center text-[19px] leading-snug text-[#e6ecf7]">
        {tx("Opret din konto og få 7 dages gratis adgang til alle funktioner.")}</p>
      <p className="mt-1 text-center text-[16px] text-[#c3cde2]">{tx("Ingen binding. Ingen betalingsoplysninger nu.")}</p>

      <div className={cn(panel, 'mt-8 grid grid-cols-2 gap-x-8 gap-y-5 p-6')}>
        <Field id="signup-name" label={tx("Fulde navn")} icon={<UserRound />}>
          <input id="signup-name" name="name" required autoComplete="name" placeholder={tx("Fx. Fredreik Aslerin")} className={input} />
        </Field>
        <Field id="signup-username" label={tx("Brugernavn")} icon={<AtSign />}>
          <input
            id="signup-username"
            name="username"
            required
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_.\-]+"
            title={tx("3-24 tegn: bogstaver, tal, punktum, bindestreg eller understreg")}
            autoComplete="username"
            placeholder={tx("Vælg et unikt brugernavn")}
            className={input}
          />
        </Field>
        <Field id="signup-email" label={tx("E-mail")} icon={<Mail />}>
          <input id="signup-email" name="email" type="email" required autoComplete="email" placeholder={tx("din@email.com")} className={input} />
        </Field>
        <Field id="signup-phone" label={tx("Telefonnummer (valgfrit)")} icon={<Smartphone />}>
          <Flag code={LOCALES[locale].countryCode.toLowerCase()} label={phoneCountry} className="size-6" />
          <span className="text-[16px] text-white">+{PHONE_DIALING_CODES[locale]}</span>
          <input id="signup-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="12 34 56 78" className={input} />
        </Field>
        <Field id="signup-password" label={tx("Adgangskode")} icon={<LockKeyhole />} className="col-span-2">
          <input
            id="signup-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            autoComplete="new-password"
            placeholder={tx("Mindst 6 tegn")}
            className={input}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? tx('Skjul adgangskode') : tx('Vis adgangskode')}
            aria-pressed={showPassword}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[#c3cde2] hover:bg-[#102744]"
          >
            {showPassword ? <EyeOff className="size-6" /> : <Eye className="size-6" />}
          </button>
        </Field>
      </div>

      <ul className={cn(panel, 'mt-5 grid grid-cols-4 gap-4 p-6')}>
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full border border-[#1b4a86] bg-[#081c38] text-primary">
              <Icon className="size-7" fill={Icon === BarsIcon ? 'currentColor' : 'none'} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[16px] font-semibold">{tx(title)}</span>
              <span className="mt-1 block text-[14px] leading-snug text-[#c3cde2]">{tx(text)}</span>
            </span>
          </li>
        ))}
      </ul>

      <label className="mt-6 flex items-center gap-3 text-[16px] text-[#e6ecf7]">
        <input type="checkbox" name="terms" required defaultChecked className="size-6 shrink-0 rounded-md accent-[#1682ff]" />
        <span>
          {tx("Jeg er mindst 18 år, og jeg accepterer")}{' '}
          <Link href="/" className="text-[#42aeff] underline">
            {tx("vilkår")}</Link>{' '}
          {tx("og")}{' '}
          <Link href="/" className="text-[#42aeff] underline">
            {tx("privatlivspolitikt")}</Link>
          .
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-[#5a2530] bg-[#2a1018] px-4 py-3 text-[15px] text-[#ff9aa6]">
          {tx(error)}
        </p>
      )}

      <div className="mt-6 flex gap-5">
        <Link
          href="/"
          className="flex h-16 w-[183px] shrink-0 items-center justify-center gap-3 rounded-2xl border border-[#1d4c91] bg-[#071428] text-[18px] text-white transition-colors hover:bg-[#0b1d39]"
        >
          <ArrowLeft className="size-6 text-primary" aria-hidden="true" />
          {tx("Tilbage")}</Link>
        <button type="submit" disabled={busy} className={cn(primaryButton, 'flex-1')}>
          {busy ? tx('Opretter konto…') : tx('Videre')}
          {!busy && <ArrowRight className="size-6" aria-hidden="true" />}
        </button>
      </div>

      <p className="mt-6 text-center text-[16px] text-[#c3cde2]">
        {tx("Har du allerede en konto?")}{' '}
        <button type="button" onClick={onLogin} className="text-[#42aeff] underline">
          {tx("Log ind")}</button>
      </p>
    </form>
  )
}

function PlanStep({ plan, setPlan, onBack, onNext, allowTestAccess, onTestAccess }: { plan: Plan; setPlan: (plan: Plan) => void; onBack: () => void; onNext: () => void; allowTestAccess: boolean; onTestAccess: () => void }) {
  const { tx } = useLocale();
  return (
    <section>
      <Title before="Vælg dit " accent={tx("abonnement")} />
      <p className="mt-4 text-center text-[20px] text-[#e6ecf7]">{tx("Få 7 dage gratis. Opsig når som helst.")}</p>

      <div className="mt-10 grid grid-cols-2 gap-5">
        <PlanCard id="premium" selected={plan === 'premium'} onSelect={() => setPlan('premium')} popular />
        <PlanCard id="basis" selected={plan === 'basis'} onSelect={() => setPlan('basis')} />
      </div>

      <ul className={cn(panel, 'mt-5 grid grid-cols-3 divide-x divide-[#183252] py-4')}>
        <Assurance icon={<Minus className="size-7" />} title={tx("Ingen binding")} text={tx("Opsig når som helst")} />
        <Assurance icon={<Check className="size-7" />} title={tx("7 dage gratis prøve")} text={tx("Fuld adgang til alle funktioner")} />
        <Assurance icon={<CreditCard className="size-7" />} title={tx("Sikker betaling via Stripe")} text={tx("Dine data er beskyttet")} />
      </ul>

      <button type="button" onClick={onNext} className={cn(primaryButton, 'mt-5 w-full')}>
        {tx("Fortsæt med")}{" "}{tx(plans[plan].name)}
        <ArrowRight className="size-6" aria-hidden="true" />
      </button>
      {allowTestAccess && <button type="button" onClick={onTestAccess} className="mt-3 min-h-12 w-full rounded-xl border border-[#344861] bg-[#0a1725] px-4 text-sm font-semibold text-[#e6ecf7] hover:bg-[#102744]">{tx("Test uden kort — kun Preview")}</button>}
      <BackButton onClick={onBack} className="mx-auto mt-6" />
    </section>
  )
}

const FEATURES = {
  premium: ['Alle SikkerBets + SMS-alerts', 'Oddsberegner', 'Statistik', 'Live odds', 'Favoritter'],
  basis: ['SikkerBets op til 5% margin', 'Oddsberegner', 'Statistik', 'Live odds', 'Favoritter'],
} as const

function PlanCard({ id, selected, onSelect, popular = false }: { id: Plan; selected: boolean; onSelect: () => void; popular?: boolean }) {
  const { tx } = useLocale();
  const plan = plans[id]
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'relative rounded-2xl border-2 p-6 text-left transition-[border-color,box-shadow]',
        selected
          ? 'border-primary bg-[linear-gradient(145deg,#0a2547,#06142a)] shadow-[0_0_36px_-12px_var(--primary)]'
          : 'border-[#183252] bg-[#06101e] hover:border-[#2a4a76]',
      )}
    >
      {popular && (
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-[linear-gradient(100deg,#1682ff,#1a63f0)] px-5 py-1.5 text-[15px] font-bold text-white shadow-[0_6px_18px_-6px_var(--primary)]">
          {tx("Mest populær")}</span>
      )}
      <span
        className={cn(
          'absolute right-4 top-4 flex size-7 items-center justify-center rounded-full border-2',
          selected ? 'border-primary bg-primary text-primary-foreground' : 'border-[#2a4a76]',
        )}
        aria-hidden="true"
      >
        {selected && <Check className="size-4" strokeWidth={3} />}
      </span>

      <span className="flex items-center gap-4">
        <span className={cn('flex size-16 shrink-0 items-center justify-center rounded-full bg-[#0b2342]', id === 'premium' ? 'text-[#f5c84b]' : 'text-[#c3cde2]')}>
          {id === 'premium' ? <Crown className="size-8 fill-current" aria-hidden="true" /> : <span className="size-6 rotate-45 rounded-[4px] border-2 border-current" aria-hidden="true" />}
        </span>
        <span className="flex-1">
          <span className="block text-[22px] font-extrabold uppercase tracking-wide">{tx(plan.name)}</span>
          <span className="mt-1 block text-[16px] text-[#c3cde2]">{id === 'premium' ? tx('Maksimal værdi') : tx('Det enkle valg')}</span>
        </span>
        <span className="mt-8 text-right">
          <span className="block text-[38px] font-extrabold leading-none tabular-nums">
            {tx(plan.price)}
            <span className="ml-1.5 text-[16px] font-medium text-[#c3cde2]">{tx("kr./md.")}</span>
          </span>
          <span className="mt-2 block text-[17px] font-bold text-[#ffd32a]">{tx("7 dage gratis")}</span>
        </span>
      </span>

      <ul className="mt-6 grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-4 gap-y-4 border-t border-[#183252] pt-6 text-[17px]">
        {FEATURES[id].map((feature) => (
          <li key={feature} className="flex items-center gap-3">
            <Check className="size-6 shrink-0 text-[#2fb8ff]" aria-hidden="true" />
            {tx(feature)}
          </li>
        ))}
      </ul>
    </button>
  )
}

function Assurance({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  const { tx } = useLocale();
  return (
    <li className="flex items-center gap-4 px-6">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-[#1b6fd1] bg-[#081c38] text-primary" aria-hidden="true">
        {tx(icon)}
      </span>
      <span>
        <span className="block text-[17px] font-bold">{tx(title)}</span>
        <span className="mt-0.5 block text-[15px] text-[#c3cde2]">{tx(text)}</span>
      </span>
    </li>
  )
}

function CardBrands() {
  const { tx } = useLocale();
  return (
    <span className="flex items-center gap-4" aria-hidden="true">
      <span className="text-[22px] font-black italic tracking-tight text-white">{tx("VISA")}</span>
      <span className="relative flex h-7 w-11 items-center">
        <span className="absolute left-0 size-7 rounded-full bg-[#eb001b]" />
        <span className="absolute right-0 size-7 rounded-full bg-[#f79e1b] mix-blend-screen" />
      </span>
      <span className="flex h-8 w-9 items-center justify-center rounded bg-[#1f8bd6] text-[9px] font-black text-white">{tx("AMEX")}</span>
    </span>
  )
}

function PaymentStep({
  plan,
  onBack,
  onChangePlan,
  onSubmit,
}: {
  plan: Plan
  onBack: () => void
  onChangePlan: () => void
  onSubmit: () => void
}) {
  const { tx } = useLocale();
  const selected = plans[plan]

  return (
    <section>
      <Title before="Betalings" accent={tx("oplysninger")} />
      <p className="mx-auto mt-4 max-w-[640px] text-balance text-center text-[19px] leading-snug text-[#e6ecf7]">
        {tx("Du betaler ikke i dag. Din 7 dages gratis prøve starter nu, og herefter")}{" "}{tx(selected.price)} {" "}{tx("kr./md. for")}{" "}{tx(selected.name)}.
      </p>

      <div className={cn(panel, 'mt-8 flex items-center py-5 pl-6 pr-8')}>
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#0b2342] text-[#f5c84b]">
          <Crown className="size-8 fill-current" aria-hidden="true" />
        </span>
        <div className="ml-5 flex-1">
          <p className="text-[15px] text-[#c3cde2]">{tx("Valgt abonnement")}</p>
          <p className="mt-0.5 flex items-center gap-4 text-[26px] font-extrabold">
            {tx(selected.name)}
            <span className="rounded-lg bg-[#0d3a36] px-3 py-1 text-[15px] font-semibold text-success">{tx("7 dage gratis")}</span>
          </p>
        </div>
        <div className="flex items-center gap-8 border-l border-[#183252] pl-8">
          <p className="text-[38px] font-extrabold tabular-nums">
            {tx(selected.price)} <span className="text-[20px] font-medium text-[#e6ecf7]">{tx("kr./md.")}</span>
          </p>
          <button type="button" onClick={onChangePlan} className="text-[16px] text-[#42aeff] underline">
            {tx("Skift abonnement")}</button>
        </div>
      </div>

      <div className="mt-6">
        <StripeCheckout plan={plan} onComplete={onSubmit} />
      </div>
      <BackButton onClick={onBack} className="mx-auto mt-5" />
      <p className="mt-5 text-center text-[14px] text-[#c3cde2]">
        {tx("Du betaler ikke i dag. Abonnementet starter automatisk efter 7 dage. Du kan opsige når som helst.")}</p>
    </section>
  )
}

