"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { type BookmakerId, type BookmakerInfo, type Surebet } from "./data";

export type SbSport = { label: string; count: number };

export type SurebetsData = {
  surebets: Surebet[];
  bookmakers: BookmakerInfo[];
  sports: SbSport[];
  lastScanSec: number | null;
  trend: number[];
};

type Ctx = SurebetsData & {
  hasOddsAccess: boolean;
  /** Surebets matching the chosen sport (all when none is chosen). */
  inSport: Surebet[];
  sport: string | null;
  setSport: (sport: string | null) => void;
  query: string;
  setQuery: (query: string) => void;
  minProfit: number;
  setMinProfit: (value: number) => void;
  sort: "highest" | "newest";
  setSort: (sort: "highest" | "newest") => void;
  nameOf: (id: BookmakerId) => string;
  /** Best surebet by profit, if any exist. */
  top: { b: Surebet; pct: number } | null;
};

const SurebetsContext = createContext<Ctx | null>(null);

/** Live surebets from the server, shared by every part of the page. */
export function SurebetsProvider({ data, children, hasOddsAccess = true }: { data: SurebetsData; children: ReactNode; hasOddsAccess?: boolean }) {
  const [sport, setSport] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [minProfit, setMinProfit] = useState(0);
  const [sort, setSort] = useState<"highest" | "newest">("highest");
  const value = useMemo<Ctx>(() => {
    const names = new Map(data.bookmakers.map((b) => [b.id, b.name]));
    const ranked = data.surebets
      .map((b) => ({ b, pct: b.profitPct }))
      .sort((x, y) => y.pct - x.pct);
    return {
      ...data,
      hasOddsAccess,
      inSport: sport ? data.surebets.filter((b) => b.sport === sport) : data.surebets,
      sport,
      setSport,
      query,
      setQuery,
      minProfit,
      setMinProfit,
      sort,
      setSort,
      nameOf: (id) => names.get(id) ?? id,
      top: ranked[0] ?? null,
    };
  }, [data, hasOddsAccess, sport, query, minProfit, sort]);
  return <SurebetsContext.Provider value={value}>{children}</SurebetsContext.Provider>;
}

export function useSurebets() {
  const ctx = useContext(SurebetsContext);
  if (!ctx) throw new Error("useSurebets must be used inside SurebetsProvider");
  return ctx;
}
