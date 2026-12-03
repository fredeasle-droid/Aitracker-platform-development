'use client'

import { useState } from 'react'
import Link from '@/components/localized-link'
import { ArrowLeft, ArrowRight, Check, CreditCard, Crown, LockKeyhole, ShieldCheck, Sparkles, UserRound, X } from 'lucide-react'
import { LoginStep } from './login-step'
import { authClient } from '@/lib/auth-client'
import { DesktopFlow } from '@/components/konto/desktop-flow'
import { StripeCheckout } from '@/components/konto/stripe-checkout'
import { OnboardingStep } from '@/components/konto/onboarding-step'
import { plans, type Plan } from './plans'
import { useLocale } from '@/components/locale-provider'
import { localizedInternalHref } from '@/lib/localized-href'


export function AccountFlow({ startInLogin = false, allowTestAccess = false, returnTo }: { startInLogin?: boolean; allowTestAccess?: boolean; returnTo?: string }) {
  const { t, locale } = useLocale()
  const [step, setStep] = useState(1)
  const [plan, setPlan] = useState<Plan>('premium')
  const [submitted, setSubmitted] = useState(false)
  const [loginMode, setLoginMode] = useState(startInLogin)

  return (
    <>
    <div className="hidden min-h-[calc(100dvh-70px)] w-full gap-4 px-4 text-[#f3f6fc] lg:flex lg:items-start lg:pb-6 lg:pt-4">
      <div className="min-w-0 flex-1 pt-4">
        <DesktopFlow
          step={step}
          setStep={setStep}
          plan={plan}
          setPlan={setPlan}
          submitted={submitted}
          onSubmitted={() => setSubmitted(true)}
          loginMode={loginMode}
          setLoginMode={setLoginMode}
          allowTestAccess={allowTestAccess}
          returnTo={returnTo}
        />
      </div>
    </div>
    <main className="min-h-dvh px-3 pb-8 pt-2 text-[#f3f6fc] sm:px-5 lg:hidden">
      <div className="mx-auto w-full max-w-[390px]">
        <header className="flex h-14 items-center justify-between">
          <Link href="/" aria-label={t('backToApp')} className="flex size-11 items-center justify-center rounded-full hover:bg-white/5">
            <ArrowLeft className="size-5" />
          </Link>
          <span className="text-[21px] font-black tracking-tight"><span className="text-white">Bet</span><span className="text-[#1593ff]">Tracker</span></span>
          <Link href="/" aria-label={t('close')} className="flex size-11 items-center justify-center rounded-full hover:bg-white/5"><X className="size-5" /></Link>
        </header>

        <div className="mb-7 flex items-center justify-center gap-0 px-5" aria-label={t('stepOf', { n: step })}>
          {[1, 2, 3].map((number) => (
            <div key={number} className="flex flex-1 items-center last:flex-none">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${step >= number ? 'border-[#159cff] bg-[#159cff] text-[#03101e]' : 'border-[#52617a] bg-[#071321] text-[#d0d8e7]'}`}>{step > number ? <Check className="size-4" /> : number}</span>
              {number < 3 && <span className={`h-px w-full ${step > number ? 'bg-[#159cff]' : 'bg-[#34445e]'}`} />}
            </div>
          ))}
        </div>

        {submitted ? <OnboardingStep /> : step === 1 ? (loginMode ? <LoginStep onBack={() => setLoginMode(false)} onNext={() => window.location.assign(localizedInternalHref(locale, returnTo ?? '/konto'))} /> : <SignupStep onNext={() => setStep(2)} onLogin={() => setLoginMode(true)} />) : step === 2 ? <PlanStep plan={plan} setPlan={setPlan} onBack={() => setStep(1)} onNext={() => setStep(3)} allowTestAccess={allowTestAccess} onTestAccess={() => setSubmitted(true)} /> : <PaymentStep plan={plans[plan]} planId={plan} onBack={() => setStep(2)} onSubmit={() => setSubmitted(true)} />}
      </div>
    </main>
    </>
  )
}

function SignupStep({ onNext, onLogin }: { onNext: () => void; onLogin: () => void }) {
  const { t } = useLocale()
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    const data = new FormData(event.currentTarget)
    try {
      const result = await authClient.signUp.email({ name: String(data.get('name')), email: String(data.get('email')), password: String(data.get('password')) })
      if (result.error) { setError(result.error.message ?? t('signupFailed')); return }
      onNext()
    } catch {
      setError(t('connError'))
    } finally {
      setIsSubmitting(false)
    }
  }
  return <form onSubmit={submit}><section>
    <h1 className="text-[27px] font-extrabold leading-tight">{t('createFreeAccount')}</h1>
    <p className="mt-2 text-[16px] leading-6 text-[#e2e7f1]">{t('signupIntro')}</p>
    <div className="mt-7 space-y-3">
<Field name="name" icon={<UserRound />} label={t('username')} />
  <Field name="email" icon={<span className="text-[22px]">@</span>} label={t('email')} type="email" />
  <Field name="password" icon={<LockKeyhole />} label={t('password')} type="password" />
    </div>
    <label className="mt-5 flex items-start gap-2 text-[13px] leading-5 text-[#d6deeb]"><input type="checkbox" name="terms" required className="mt-1 size-4 accent-[#159cff]" /> <span>{t('ageAccept')} <Link href="/vilkaar" className="text-[#51b5ff] underline">{t('terms')}</Link> {t('and')} <Link href="/privatlivspolitik" className="text-[#51b5ff] underline">{t('privacy')}</Link>.</span></label>
    {error && <p className="mt-3 text-sm text-[#ff8290]" role="alert">{error}</p>}
  <button type="submit" disabled={isSubmitting} className="mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#138cff] text-[17px] font-bold shadow-[0_8px_22px_-10px_#138cff] disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? t('creating') : t('createAccount')} {!isSubmitting && <ArrowRight className="size-5" />}</button>
    
    <div className="mt-6 flex items-center gap-3 rounded-xl border border-[#123b61] bg-[#071a2b] p-3"><ShieldCheck className="size-9 shrink-0 text-[#159cff]" /><p className="text-[12px] text-[#cbd6e7]"><b className="text-[#159cff]">{t('secure100')}</b><br />{t('dataProtected')}</p></div>
    <button type="button" onClick={onLogin} className="mt-5 min-h-11 w-full text-sm text-[#8cb3d9]">{t('haveAccount')} <span className="text-[#42aeff] underline">{t('loginTitle')}</span></button>
  </section></form>
}

function Field({ name, icon, label, type = 'text' }: { name: string; icon: React.ReactNode; label: string; type?: string }) { return <label className="flex h-12 items-center gap-3 rounded-xl border border-[#38506b] bg-[#081725] px-3 focus-within:border-[#159cff]"><span aria-hidden="true" className="text-[#e3ebf8]">{icon}</span><span className="sr-only">{label}</span><input name={name} required type={type} placeholder={label} className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-[#e1e5ee]" /></label> }

function PlanStep({ plan, setPlan, onBack, onNext, allowTestAccess, onTestAccess }: { plan: Plan; setPlan: (plan: Plan) => void; onBack: () => void; onNext: () => void; allowTestAccess: boolean; onTestAccess: () => void }) {
  const { t } = useLocale()
  return <section className="pb-4">
    <div className="mb-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#4db5ff]"><Sparkles className="size-4" /> {t('membership')}</div>
    <h1 className="text-[30px] font-black leading-[1.08] tracking-[-0.03em]">{t('choosePlanBefore')}{t('choosePlanAccent')}</h1>
    <p className="mt-3 text-[17px] leading-6 text-[#cbd7e8]">{t('trial7')}</p>
    <div className="mt-7 space-y-3">
      <PlanCard id="premium" selected={plan === 'premium'} onClick={() => setPlan('premium')} popular />
      <PlanCard id="basis" selected={plan === 'basis'} onClick={() => setPlan('basis')} />
    </div>
    <div className="mt-5 grid grid-cols-3 divide-x divide-[#233e5d] rounded-2xl border border-[#183754] bg-[#071725] py-3 text-center text-[11px] text-[#cbd9e9]"><Mini icon="⌁" label={t('noCommitment')} detail={t('cancelAnytime')} /><Mini icon="✓" label={t('sevenDays')} detail={t('freeTrial')} /><Mini icon="▣" label={t('securePayment')} detail={t('viaStripe')} /></div>
    <button type="button" onClick={onNext} className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(100deg,#168dff,#126be9)] text-[17px] font-bold shadow-[0_12px_28px_-12px_#159cff]">{t('continueWith', { plan: plans[plan].name })} <ArrowRight className="size-5" /></button>
    {allowTestAccess && <button type="button" onClick={onTestAccess} className="mt-3 min-h-12 w-full rounded-xl border border-[#344861] bg-[#0a1725] px-4 text-sm font-semibold text-[#e6ecf7] hover:bg-[#102744]">Test uden kort — kun Preview</button>}
    <button type="button" onClick={onBack} className="mt-1 min-h-10 w-full text-sm text-[#8cb3d9]">{t('back')}</button>
  </section>
}

function PlanCard({ id, selected, onClick, popular = false }: { id: Plan; selected: boolean; onClick: () => void; popular?: boolean }) {
  const { t } = useLocale()
  const p = plans[id]
  const features = [id === 'premium' ? t('featAllSms') : t('featUpTo5'), t('liveOdds'), t('benCalc'), t('featFavorites'), t('featStats')]
  return <button type="button" onClick={onClick} className={`relative w-full rounded-2xl border p-4 text-left transition-colors ${selected ? 'border-[#159cff] bg-[linear-gradient(145deg,#0b2945,#071b30)] shadow-[0_0_28px_-12px_#159cff]' : 'border-[#263f5a] bg-[#071522]'}`}>
    {popular && <span className="absolute -top-3 right-4 rounded-full bg-[#118cff] px-3 py-1.5 text-[11px] font-bold shadow-[0_5px_15px_-5px_#159cff]">{t('popular')}</span>}
    <div className="flex items-center gap-3"><span className={`flex size-11 items-center justify-center rounded-xl ${id === 'premium' ? 'bg-[#123d62] text-[#ffd532]' : 'bg-[#10263a] text-[#86a0ba]'}`}>{id === 'premium' ? <Crown className="size-6" /> : <span className="text-2xl">◇</span>}</span><span className="flex-1"><span className="block text-[15px] font-black uppercase tracking-wide">{p.name}</span><span className="mt-0.5 block text-[13px] text-[#a8c0d8]">{id === 'premium' ? t('maxValue') : t('simpleChoice')}</span></span><span className="text-right"><span className="block text-[25px] font-black leading-none">{p.price}<small className="ml-1 text-[12px] font-medium text-[#b5c6d9]">{t('perMonth')}</small></span><span className="mt-1 block text-[12px] font-bold text-[#ffd32a]">{t('sevenFree')}</span></span></div>
    <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/10 pt-3 text-[12px] text-[#dce7f4]">{features.map((feature) => <li key={feature} className="flex items-center gap-1.5"><Check className="size-4 shrink-0 text-[#35adff]" />{feature}</li>)}</ul>
  </button>
}
function Mini({ icon, label, detail }: { icon: string; label: string; detail: string }) { return <div><div className="mx-auto mb-2 flex size-9 items-center justify-center rounded-full border border-[#145e91] text-lg text-[#36aaff]">{icon}</div><b>{label}</b><br />{detail}</div> }

function PaymentStep({ plan, planId, onBack, onSubmit }: { plan: typeof plans[Plan]; planId: Plan; onBack: () => void; onSubmit: () => void }) {
  const { t } = useLocale()
  return (
    <section>
      <h1 className="text-[27px] font-extrabold leading-tight">{t('paymentDetails')}</h1>
      <p className="mt-2 text-[16px] leading-6 text-[#e2e7f1]">{t('paymentIntroMobile', { price: plan.price })}</p>
      <div className="mt-6"><StripeCheckout plan={planId} onComplete={onSubmit} /></div>
      <button type="button" onClick={onBack} className="mt-3 min-h-11 w-full text-sm text-[#8cb3d9]">{t('back')}</button>
      <p className="mt-4 text-center text-[12px] leading-5 text-[#c3cede]">{t('notChargedToday')}<br />{t('autoStart')}</p>
    </section>
  )
}

