"use client";
import { ChevronDown, Globe, LayoutGrid, Search, SlidersHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SoccerBallIcon, BasketballIcon, TennisBallIcon, PuckIcon, GamepadIcon } from "./SportIcons";
import { cn } from "@/lib/utils";
import { BookmakerFilter } from "./BookmakerFilter";
import { useSurebets } from "./surebets-context";
import { useLocale } from "@/components/locale-provider";

const countryLabels: Record<string, string> = {
  da: "Land", en: "Country", sv: "Land", no: "Land", de: "Land", es: "País", br: "País", pt: "País",
  fr: "Pays", it: "Paese", pl: "Kraj", fi: "Maa", nl: "Land", tr: "Ülke", cs: "Země", el: "Χώρα",
  hu: "Ország", hr: "Država", sk: "Krajina", mx: "País", ar: "País", ch: "Land", at: "Land", be: "Land",
};

const chips = [
  { sport: null, label: "sbAll", icon: LayoutGrid },
  { sport: "Fodbold", label: "sbFootball", icon: SoccerBallIcon },
  { sport: "Basketball", label: "sbBasketball", icon: BasketballIcon },
  { sport: "Tennis", label: "sbTennis", icon: TennisBallIcon },
  { sport: "Ishockey", label: "sbIceHockey", icon: PuckIcon },
  { sport: "Esport", label: "sbEsport", icon: GamepadIcon },
] as const;

export function FilterBar() {
  const { t, locale } = useLocale();
  const { sport, setSport, country, setCountry, countries, query, setQuery, sort, setSort, minProfit, setMinProfit } = useSurebets();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="chip-surface flex w-full items-center gap-2 rounded-xl border border-border px-3 py-2.5 lg:hidden">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">{t("sbSearchPlaceholder")}</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("sbSearchPlaceholder")}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden"
        />
      </label>
      <div className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {chips.map(({ sport: value, label, icon: Icon }) => {
          const on = sport === value;
          return (
            <button
              type="button"
              key={label}
              aria-pressed={on}
              onClick={() => setSport(value)}
              className={cn(
                "chip-surface flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-all",
                on
                  ? "bg-gradient-primary border-primary-glow text-primary-foreground shadow-glow"
                  : "border-border text-foreground hover:-translate-y-px hover:border-border-glow hover:brightness-125",
              )}
            >
              <Icon className={cn("h-5 w-5 drop-shadow-[0_1px_2px_var(--surface-deep)]", on && "text-primary-foreground")} />
              {t(label)}
            </button>
          );
        })}
      </div>
      <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
        <BookmakerFilter />
        <label className="chip-surface relative flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border px-3 sm:flex-none">
          <Globe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">{countryLabels[locale]}</span>
          <select
            aria-label={countryLabels[locale]}
            value={country ?? ""}
            onChange={(event) => setCountry(event.target.value || null)}
            className="w-full appearance-none bg-transparent py-2.5 pr-5 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-primary-glow"
          >
            <option value="">{t("sbAll")}</option>
            {countries.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </label>
        <label className="chip-surface relative flex min-w-0 flex-1 items-center rounded-xl border border-border sm:flex-none">
          <span className="sr-only">{t("sorting")}</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as "highest" | "newest")}
            className="w-full appearance-none rounded-xl bg-transparent py-2.5 pl-3 pr-9 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-primary-glow"
          >
            <option value="highest">{t("sbSortHighest")}</option>
            <option value="newest">{t("newest")}</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </label>
        <Popover>
          <PopoverTrigger aria-label={t("sbFilters")} className={cn("chip-surface shrink-0 rounded-xl border p-2.5 hover:border-border-glow", minProfit > 0 ? "border-primary-glow" : "border-border")}>
            <SlidersHorizontal className="h-5 w-5 text-muted-foreground" />
          </PopoverTrigger>
          <PopoverContent align="end" collisionPadding={16} className="flex w-64 flex-col gap-3 border-border-glow bg-surface-deep text-foreground">
            <label htmlFor="sb-min-profit" className="text-sm font-semibold">{t("minMargin")}</label>
            <select
              id="sb-min-profit"
              value={minProfit}
              onChange={(event) => setMinProfit(Number(event.target.value))}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
            >
              <option value={0}>{t("allMargins")}</option>
              {[1, 2, 3, 5, 10].map((value) => (
                <option key={value} value={value}>{t("atLeast")} {value}%</option>
              ))}
            </select>
            <button type="button" onClick={() => setMinProfit(0)} className="self-start text-sm font-semibold text-primary-glow hover:underline">{t("sbReset")}</button>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
