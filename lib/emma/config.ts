export type EmmaCountry = {
  code: string
  currency: string
  stake: number
  /** Stakes are rounded to a multiple of this amount, as a person would place them. */
  roundTo: number
  locale: string
  timeZone: string
}

export const EMMA_COUNTRIES: EmmaCountry[] = [
  { code: 'dk', currency: 'DKK', stake: 1000, roundTo: 10, locale: 'da-DK', timeZone: 'Europe/Copenhagen' },
  { code: 'gb', currency: 'GBP', stake: 200, roundTo: 1, locale: 'en-GB', timeZone: 'Europe/London' },
  { code: 'se', currency: 'SEK', stake: 2000, roundTo: 10, locale: 'sv-SE', timeZone: 'Europe/Stockholm' },
  { code: 'no', currency: 'NOK', stake: 2000, roundTo: 10, locale: 'nb-NO', timeZone: 'Europe/Oslo' },
  { code: 'de', currency: 'EUR', stake: 200, roundTo: 1, locale: 'de-DE', timeZone: 'Europe/Berlin' },
  { code: 'es', currency: 'EUR', stake: 200, roundTo: 1, locale: 'es-ES', timeZone: 'Europe/Madrid' },
  { code: 'br', currency: 'BRL', stake: 1000, roundTo: 5, locale: 'pt-BR', timeZone: 'America/Sao_Paulo' },
  { code: 'pt', currency: 'EUR', stake: 200, roundTo: 1, locale: 'pt-PT', timeZone: 'Europe/Lisbon' },
  { code: 'fr', currency: 'EUR', stake: 200, roundTo: 1, locale: 'fr-FR', timeZone: 'Europe/Paris' },
  { code: 'it', currency: 'EUR', stake: 200, roundTo: 1, locale: 'it-IT', timeZone: 'Europe/Rome' },
  { code: 'pl', currency: 'PLN', stake: 600, roundTo: 5, locale: 'pl-PL', timeZone: 'Europe/Warsaw' },
  { code: 'fi', currency: 'EUR', stake: 200, roundTo: 1, locale: 'fi-FI', timeZone: 'Europe/Helsinki' },
  { code: 'nl', currency: 'EUR', stake: 200, roundTo: 1, locale: 'nl-NL', timeZone: 'Europe/Amsterdam' },
  { code: 'tr', currency: 'TRY', stake: 5000, roundTo: 50, locale: 'tr-TR', timeZone: 'Europe/Istanbul' },
  { code: 'cz', currency: 'CZK', stake: 3500, roundTo: 50, locale: 'cs-CZ', timeZone: 'Europe/Prague' },
  { code: 'gr', currency: 'EUR', stake: 200, roundTo: 1, locale: 'el-GR', timeZone: 'Europe/Athens' },
  { code: 'hu', currency: 'HUF', stake: 50000, roundTo: 500, locale: 'hu-HU', timeZone: 'Europe/Budapest' },
  { code: 'hr', currency: 'EUR', stake: 200, roundTo: 1, locale: 'hr-HR', timeZone: 'Europe/Zagreb' },
  { code: 'sk', currency: 'EUR', stake: 200, roundTo: 1, locale: 'sk-SK', timeZone: 'Europe/Bratislava' },
  { code: 'mx', currency: 'MXN', stake: 2500, roundTo: 10, locale: 'es-MX', timeZone: 'America/Mexico_City' },
  { code: 'ar', currency: 'ARS', stake: 200000, roundTo: 1000, locale: 'es-AR', timeZone: 'America/Argentina/Buenos_Aires' },
  { code: 'ch', currency: 'CHF', stake: 200, roundTo: 1, locale: 'de-CH', timeZone: 'Europe/Zurich' },
  { code: 'at', currency: 'EUR', stake: 200, roundTo: 1, locale: 'de-AT', timeZone: 'Europe/Vienna' },
  { code: 'be', currency: 'EUR', stake: 200, roundTo: 1, locale: 'nl-BE', timeZone: 'Europe/Brussels' },
]

export const EMMA_DEFAULTS = {
  minProfitPct: 15,
  /** Returns above this are flagged for review instead of being published automatically. */
  reviewAboveProfitPct: 30,
  maxOddsAgeSec: 300,
  postsPerCountryPerDay: 3,
  publishHoursLocal: [9, 14, 19],
}

export const findEmmaCountry = (code: string | null | undefined) =>
  EMMA_COUNTRIES.find((country) => country.code === (code ?? '').toLowerCase())

/** Default stake per country, optionally overridden by EMMA_STAKES_JSON, e.g. {"dk":1500,"se":2500}. */
export function stakeFor(country: EmmaCountry): number {
  try {
    const overrides = JSON.parse(process.env.EMMA_STAKES_JSON ?? '{}') as Record<string, unknown>
    const value = Number(overrides[country.code])
    if (value > 0) return value
  } catch {
    // Malformed override JSON falls back to the built-in stake.
  }
  return country.stake
}

/** Countries Emma may publish in; defaults to Denmark only while she is being tested. */
export function enabledChannels(): string[] {
  const raw = process.env.EMMA_ENABLED_COUNTRIES ?? 'dk'
  return raw.split(',').map((code) => code.trim().toLowerCase()).filter(Boolean)
}

export const autoPublishEnabled = () => process.env.EMMA_AUTO_PUBLISH === 'true'
