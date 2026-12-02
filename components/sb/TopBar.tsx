"use client";
import { useEffect, useRef, useState } from "react";
import { Search, Bell, ChevronDown } from "lucide-react";
import { AuthActions } from "@/components/site/global-header";
import { useLocale } from "@/components/locale-provider";
import { LOCALES, menuLabel, type Locale } from "@/lib/i18n";
import { FlagImage } from "@/components/flag-image";
import { useSurebets } from "./surebets-context";

const LOCALE_OPTIONS = Object.entries(LOCALES) as [Locale, (typeof LOCALES)[Locale]][];

function LanguageMenu() {
  const { locale, setLocale } = useLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LOCALES[locale];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={menuLabel(locale)}
        className="glass-pill flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold transition hover:brightness-125"
      >
        <FlagImage code={current.countryCode.toLowerCase()} label="" className="size-5" />
        {current.countryCode}
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="listbox" className="absolute right-0 top-full z-50 mt-2 min-w-40 rounded-xl border border-border-glow bg-surface-deep p-1.5 shadow-glow">
          {LOCALE_OPTIONS.map(([code, option]) => (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={code === locale}
              onClick={() => {
                setLocale(code);
                setOpen(false);
              }}
              className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition hover:bg-surface ${code === locale ? "bg-surface font-bold text-foreground" : "text-foreground/85"}`}
            >
              <FlagImage code={option.countryCode.toLowerCase()} label="" className="size-5" />
              {menuLabel(code)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TopBar({ page = "surebets" }: { page?: "surebets" | "beregn" }) {
  const { t } = useLocale();
  const { query, setQuery } = useSurebets();
  return (
    <header className="hidden flex-col gap-3 pb-3.5 pt-3 lg:flex">
      <div className="flex items-center gap-4">
      {page === "surebets" ? (
        <div className="mx-auto flex w-full min-w-0 max-w-[570px] items-center gap-3 rounded-full border border-border-glow bg-surface-deep/70 px-5 py-3 shadow-glow">
          <Search className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("sbSearchPlaceholder")}
            aria-label={t("sbSearchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden"
          />
        </div>
      ) : <div className="flex-1" />}
      <div className="flex shrink-0 items-center gap-3.5">
        <div className="glass-pill hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold text-success sm:flex">
          <span className="glow-dot h-2.5 w-2.5 animate-blink rounded-full bg-success" /> Live
        </div>
        <LanguageMenu />
        <button className="glass-pill relative flex h-10 w-10 items-center justify-center rounded-full transition hover:brightness-125" aria-label={t("sbNotifications")}>
          <Bell className="h-5 w-5 text-foreground/85" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
            3
          </span>
        </button>
        <div className="bt-theme">
          <AuthActions />
        </div>
      </div>
      </div>
    </header>
  );
}
