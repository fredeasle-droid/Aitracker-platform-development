import { legsMatchCountry } from "@/lib/bookmaker-countries";

/** Normalised bookmaker key, e.g. "Danske Spil" -> "danskespil". */
export type BookmakerId = string;

export type BookmakerCategory = "local" | "exchange" | "crypto" | "other";

export const bookmakerCategories: { id: BookmakerCategory; name: string; hint: string }[] = [
  { id: "local", name: "Lokale bookmakere", hint: "Dansk licens" },
  { id: "exchange", name: "Spillebørs", hint: "Spil mod andre spillere" },
  { id: "crypto", name: "Crypto bookmakere", hint: "Ind- og udbetaling i krypto" },
  { id: "other", name: "Andre bookmakere", hint: "Udenlandske bookmakere" },
];

export type BookmakerInfo = { id: BookmakerId; name: string; category: BookmakerCategory };

/** One side of a surebet: what to bet, where, and at which odds. */
export type Leg = { bookmaker: BookmakerId; pick: string; odds: number; /** Licence country from the feed, e.g. "es" for "Betano (ES)". */ licence?: string };

/** `short` is used in compact lists such as the live ticker. */
export type Team = { name: string; short?: string; crest: string | null };

/** Another bookmaker that offers the same pick on one side of the surebet, at lower odds than the leg shown. */
export type LegAlternative = { leg: 0 | 1; bookmaker: BookmakerId; odds: number };
export type SurebetVariant = { id: number; profitPct: number; legs: [Leg, Leg] };

export type Surebet = {
  /** Database id of the opportunity. */
  id: number;
  sport: string;
  home: Team;
  away: Team;
  league: string;
  country: string;
  countryCode: string;
  /** Short league code for compact lists, e.g. "PL". */
  leagueShort: string;
  /** How long ago the scanner found it, e.g. "7s" or "21m". */
  foundAgo: string;
  foundAt: number;
  time: string;
  market: string;
  profitPct: number;
  legs: [Leg, Leg];
  alternatives: LegAlternative[];
  variants?: SurebetVariant[];
  accent: "success" | "warning" | "primary" | "violet";
  favorite: boolean;
};

/** Guaranteed profit in percent of the total stake: 1 / Σ(1/odds) − 1. Negative means it is not a surebet. */
export function surebetProfitPct(odds: readonly number[]): number {
  const implied = odds.reduce((sum, o) => sum + 1 / o, 0);
  return (1 / implied - 1) * 100;
}

export const formatPct = (p: number) => `${p.toFixed(1).replace(".", ",")}%`;

export const teamShort = (t: Team) => t.short ?? t.name;

/** Compact "7 sek.", "21 min." or "3 t." label for an age in seconds. */
export function formatAgo(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.floor(seconds))} sek.`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min.`;
  return `${Math.floor(seconds / 3600)} t.`;
}

function accentForProfit(profitPct: number): Surebet['accent'] {
  if (profitPct >= 3) return 'success';
  if (profitPct >= 2) return 'warning';
  if (profitPct >= 1) return 'primary';
  return 'violet';
}

/** Select the best stored bookmaker pair that is actually enabled in the user’s filter. */
export function visibleSurebets(list: readonly Surebet[], selected: readonly BookmakerId[], country?: string): Surebet[] {
  if (selected.length === 0) return [];
  const on = new Set(selected);
  const candidatesOf = (surebet: Surebet) => (surebet.variants?.length ? surebet.variants : [{ id: surebet.id, legs: surebet.legs, profitPct: surebet.profitPct }]);
  const countryOk = new Map<Surebet["legs"], boolean>();
  if (country) {
    const all = list.flatMap((surebet) => candidatesOf(surebet).map((candidate) => candidate.legs));
    const result = legsMatchCountry(all, country);
    all.forEach((legs, index) => countryOk.set(legs, result[index]));
  }
  return list.flatMap((surebet) => {
  const variant = candidatesOf(surebet)
  .filter((candidate) => candidate.legs.every((leg) => on.has(leg.bookmaker)) && (!country || countryOk.get(candidate.legs) !== false))
      .sort((a, b) => b.profitPct - a.profitPct)[0];
    return variant ? [{ ...surebet, id: variant.id, legs: variant.legs, profitPct: variant.profitPct, accent: accentForProfit(variant.profitPct), alternatives: surebet.alternatives.filter((alternative) => on.has(alternative.bookmaker)) }] : [];
  });
}
