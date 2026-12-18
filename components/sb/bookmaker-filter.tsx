"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BookmakerId } from "./data";
import { useSurebets } from "./surebets-context";
import { BOOKMAKER_COUNTRY_SETS } from "@/lib/bookmaker-countries";

const STORAGE_KEY = "bt-bookmakers-off-v3";

type Ctx = {
  selected: BookmakerId[];
  isOn: (id: BookmakerId) => boolean;
  toggle: (id: BookmakerId) => void;
  toggleMany: (ids: readonly BookmakerId[]) => void;
  /** Switch on exactly these bookmakers and switch everything else off. */
  setOnly: (ids: readonly BookmakerId[]) => void;
  selectAll: () => void;
  clear: () => void;
  allOn: boolean;
  /** Code of the country whose bookmaker list is exactly the current selection, if any. */
  country: string | undefined;
};

const BookmakerFilterContext = createContext<Ctx | null>(null);

/**
 * Shared bookmaker selection for the filter bar, side menu and surebet list; remembered in the browser.
 * Only the bookmakers switched off are stored, so new bookmakers from the scanner start out selected.
 */
export function BookmakerFilterProvider({ children }: { children: ReactNode }) {
  const { bookmakers } = useSurebets();
  const all = useMemo(() => bookmakers.map((b) => b.id), [bookmakers]);
  const [off, setOff] = useState<BookmakerId[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setOff((JSON.parse(raw) as unknown[]).filter((id): id is string => typeof id === "string"));
    } catch {
      /* ignore broken storage */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(off));
  }, [off, loaded]);

  const toggle = useCallback((id: BookmakerId) => setOff((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])), []);

  const value = useMemo<Ctx>(() => {
    const selected = all.filter((id) => !off.includes(id));
    const known = new Set(all);
    const country = BOOKMAKER_COUNTRY_SETS.find((set) => {
      const ids = set.ids.filter((id) => known.has(id));
      return ids.length > 0 && selected.length === ids.length && ids.every((id) => selected.includes(id));
    })?.code;
    return {
      country,
      selected,
      isOn: (id) => !off.includes(id),
      toggle,
      toggleMany: (ids) =>
        setOff((cur) => {
          const groupAllOn = ids.every((id) => !cur.includes(id));
          return groupAllOn ? [...new Set([...cur, ...ids])] : cur.filter((id) => !ids.includes(id));
        }),
      setOnly: (ids) => setOff(all.filter((id) => !ids.includes(id))),
      selectAll: () => setOff([]),
      clear: () => setOff(all),
      allOn: selected.length === all.length,
    };
  }, [all, off, toggle]);
  return <BookmakerFilterContext.Provider value={value}>{children}</BookmakerFilterContext.Provider>;
}

export function useBookmakerFilter() {
  const ctx = useContext(BookmakerFilterContext);
  if (!ctx) throw new Error("useBookmakerFilter must be used inside BookmakerFilterProvider");
  return ctx;
}
