"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Calendar, Check, Loader2, MapPin, Users, Wallet } from "lucide-react";
import {
  addDays,
  cn,
  deriveBudgetFromTotal,
  formatCurrency,
  formatShortDate,
  guessCurrencyFromCountry,
} from "@/lib/utils";
import type { GeocodeResult, Pace } from "@/types/trip";

const QUICK_PLACES = ["Rishikesh", "Shimla", "Jaipur", "Goa", "Manali", "Udaipur"];
const BUDGET_PRESETS = [5000, 10000, 18000, 30000];
const MAX_INTERESTS = 5;

const INTEREST_OPTIONS = [
  "Adventure",
  "Sightseeing",
  "Mountains",
  "Heritage",
  "Waterfalls & Nature",
  "Nightlife & Markets",
  "Spiritual",
  "Beaches",
];

const TIER_META = {
  backpacker: {
    label: "Backpacker",
    barClass: "border-forest/25 bg-forest-soft/80 text-forest",
    badgeClass: "border-forest/30 bg-surface text-forest",
    separatorClass: "text-forest/40",
  },
  midrange: {
    label: "Midrange",
    barClass: "border-saffron/35 bg-saffron-soft/85 text-saffron-deep",
    badgeClass: "border-saffron/40 bg-surface text-saffron-deep",
    separatorClass: "text-saffron-deep/40",
  },
  comfort: {
    label: "Comfort",
    barClass: "border-culture/25 bg-culture-soft/85 text-culture",
    badgeClass: "border-culture/30 bg-surface text-culture",
    separatorClass: "text-culture/35",
  },
} as const;

function defaultStartDate(): string {
  return new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
}

function formatCompactDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

export function QuickTripBuilder() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GeocodeResult | null>(null);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [openSuggestions, setOpenSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searching, setSearching] = useState(false);

  const [startDate, setStartDate] = useState(defaultStartDate);
  const [daysCount, setDaysCount] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [totalBudget, setTotalBudget] = useState(10000);
  const [pace, setPace] = useState<Pace>("balanced");
  const [interests, setInterests] = useState<string[]>(["Adventure", "Sightseeing"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stampNonce, setStampNonce] = useState(0);
  const [stampedCity, setStampedCity] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const liveBudget = useMemo(
    () => deriveBudgetFromTotal(Math.max(1500, totalBudget || 0), daysCount),
    [totalBudget, daysCount]
  );

  const dateRangeLabel = useMemo(() => {
    if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "";
    const start = formatCompactDate(startDate);
    if (daysCount <= 1) return start;
    const end = formatCompactDate(addDays(startDate, daysCount - 1));
    return `${start} – ${end}`;
  }, [startDate, daysCount]);

  const endDateTooltip = useMemo(() => {
    if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "";
    return formatShortDate(addDays(startDate, Math.max(0, daysCount - 1)));
  }, [startDate, daysCount]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenSuggestions(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const selectedLabel = selected
      ? selected.country
        ? `${selected.name}, ${selected.country}`
        : selected.name
      : null;
    if (selectedLabel && (query === selectedLabel || query === selected?.name)) return;
    if (stampedCity && query.trim().toLowerCase() === stampedCity.toLowerCase()) return;
    if (query.trim().length < 2) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }
    let controller: AbortController | null = null;
    const timer = window.setTimeout(async () => {
      controller = new AbortController();
      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: GeocodeResult[] };
          const next = data.results ?? [];
          setSuggestions(next);
          setActiveIndex(-1);
          setOpenSuggestions(next.length > 0);
        } else {
          setSuggestions([]);
          setOpenSuggestions(false);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSuggestions([]);
        setOpenSuggestions(false);
      } finally {
        if (!controller?.signal.aborted) {
          setSearching(false);
        }
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [query, selected, stampedCity]);

  function applyQuickPlace(city: string) {
    setError(null);
    setSelected(null);
    setQuery(city);
    setSuggestions([]);
    setOpenSuggestions(false);
    setActiveIndex(-1);
    setStampedCity(city);
    setStampNonce((n) => n + 1);
  }

  function applySuggestion(item: GeocodeResult) {
    setError(null);
    setSelected(item);
    setQuery(item.country ? `${item.name}, ${item.country}` : item.name);
    setOpenSuggestions(false);
    setActiveIndex(-1);
    setStampedCity(item.name);
    setStampNonce((n) => n + 1);
  }

  function handleDestinationKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!openSuggestions || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      applySuggestion(suggestions[activeIndex]);
    } else if (e.key === "Escape") {
      setOpenSuggestions(false);
      setActiveIndex(-1);
    }
  }

  function toggleInterest(item: string) {
    setInterests((prev) =>
      prev.includes(item)
        ? prev.filter((x) => x !== item)
        : prev.length < MAX_INTERESTS
        ? [...prev, item]
        : prev
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (query.trim().length < 2) {
      setError("Enter a destination like Rishikesh, Shimla, or Jaipur to begin.");
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      let target = selected;
      if (!target) {
        const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
        if (geoRes.status === 429) {
          setError("Too many searches right now. Please wait a moment and try again.");
          setSubmitting(false);
          return;
        }
        if (!geoRes.ok) {
          setError("Destination lookup is temporarily unavailable. Please try again.");
          setSubmitting(false);
          return;
        }
        const geoData = (await geoRes.json()) as { results?: GeocodeResult[] };
        target = geoData.results?.[0] ?? null;
      }
      if (!target) {
        setError("We could not locate that place. Try a city name like Shimla or Manali.");
        inputRef.current?.focus();
        setSubmitting(false);
        return;
      }

      const localCurrency = guessCurrencyFromCountry(target.countryCode);
      const safeTotal = Math.max(1500, Math.round(Number(totalBudget) || 10000));
      const derived = deriveBudgetFromTotal(safeTotal, daysCount);
      const brief = {
        destinationName: target.country ? `${target.name}, ${target.country}` : target.name,
        lat: target.lat,
        lng: target.lng,
        countryCode: target.countryCode,
        startDate,
        daysCount,
        travelers,
        budgetTier: derived.budgetTier,
        totalBudgetPerPerson: safeTotal,
        dailyBudgetLocal: derived.dailyBudgetLocal,
        homeCurrency: "INR",
        localCurrency,
        pace,
        interests: interests.length ? interests : ["Adventure", "Sightseeing"],
      };

      window.sessionStorage.setItem("gotrip:pending-brief:v1", JSON.stringify(brief));
      router.push("/plan");
    } catch {
      setError("Network issue while looking up your destination. Please try again.");
      setSubmitting(false);
    }
  }

  const tierInfo = TIER_META[liveBudget.budgetTier];
  const displayDest = stampedCity || (selected ? selected.name : "");
  const isAtInterestLimit = interests.length >= MAX_INTERESTS;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[16px] border border-border-strong bg-surface shadow-[0_24px_56px_-28px_rgba(27,94,75,0.22),0_10px_24px_-18px_rgba(20,18,16,0.18)]"
    >
      {/* Ticket stub header strip — deep Atlas Forest band */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-[15px] bg-forest px-5 py-3 text-forest-soft sm:px-7">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full transition-colors duration-200",
              displayDest ? "bg-[#f4b34a]" : "bg-forest-soft/55"
            )}
            aria-hidden="true"
          />
          {displayDest ? (
            <span
              key={stampNonce}
              className="animate-ink-stamp inline-flex items-center gap-1 rounded-[4px] border border-brand/35 bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-brand-hover"
            >
              <Check className="h-3 w-3 stroke-[2.5]" />
              {displayDest}
            </span>
          ) : (
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-forest-soft">
              Trip slip
            </span>
          )}
        </div>
        <span
          className="font-mono text-[11.5px] font-medium tabular-nums text-forest-soft"
          title={endDateTooltip ? `Ends ${endDateTooltip}` : undefined}
        >
          {dateRangeLabel && <>{dateRangeLabel} · </>}
          {daysCount === 1 ? "day trip" : `${daysCount}d / ${liveBudget.nights}n`} · {travelers} pax
        </span>
      </div>

      {/* Top ticket section — Destination */}
      <div className="space-y-5 p-5 sm:p-7">
        <div ref={dropdownRef} className="relative">
          <label
            htmlFor="destination-input"
            className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"
          >
            <MapPin className="h-3.5 w-3.5 text-brand" strokeWidth={2} />
            Where are you going?
          </label>
          <div className="relative">
            <input
              ref={inputRef}
              id="destination-input"
              type="text"
              role="combobox"
              aria-expanded={openSuggestions && suggestions.length > 0}
              aria-controls="destination-suggestions"
              aria-autocomplete="list"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "destination-error" : undefined}
              aria-activedescendant={
                activeIndex >= 0 && suggestions[activeIndex]
                  ? `suggestion-${suggestions[activeIndex].id}`
                  : undefined
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(null);
                setStampedCity(null);
                if (error) setError(null);
              }}
              onKeyDown={handleDestinationKeyDown}
              onFocus={() => suggestions.length > 0 && setOpenSuggestions(true)}
              placeholder="Rishikesh, Shimla, Jaipur, Goa..."
              className="w-full rounded-[8px] border border-border-strong bg-canvas px-4 py-3 text-[15.5px] font-medium text-ink placeholder:font-normal placeholder:text-ink-muted focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
              autoComplete="off"
            />
            {searching && (
              <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center">
                <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-hidden="true" />
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {QUICK_PLACES.map((city) => {
              const isSelected =
                query.trim().toLowerCase() === city.toLowerCase() ||
                stampedCity?.toLowerCase() === city.toLowerCase();
              return (
                <button
                  key={city}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => applyQuickPlace(city)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 focus-visible:ring-offset-1",
                    isSelected
                      ? "border-forest bg-forest text-white"
                      : "border-border bg-canvas text-ink-secondary hover:border-forest/55 hover:bg-forest-soft/65 hover:text-forest"
                  )}
                >
                  {city}
                </button>
              );
            })}
          </div>

          {openSuggestions && suggestions.length > 0 && (
            <ul
              id="destination-suggestions"
              role="listbox"
              className="animate-subtle-pop absolute z-30 mt-2 w-full overflow-hidden rounded-[10px] border border-border-strong bg-surface shadow-[0_14px_30px_-10px_rgba(20,18,16,0.18)]"
            >
              {suggestions.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={item.id}
                    id={`suggestion-${item.id}`}
                    role="option"
                    aria-selected={isActive}
                  >
                    <button
                      type="button"
                      onClick={() => applySuggestion(item)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={cn(
                        "flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition",
                        isActive ? "bg-surface-subtle" : "hover:bg-surface-subtle"
                      )}
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink">
                          {item.name}
                        </span>
                        <span className="block truncate text-[12px] text-ink-muted">
                          {item.displayName}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Dates, Days, Travelers */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="start-date"
              className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary"
            >
              <Calendar className="h-3.5 w-3.5 text-saffron-deep" />
              Start date
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-[8px] border border-border bg-canvas px-3 py-2.5 font-mono text-[13px] tabular-nums text-ink focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
            />
          </div>
          <div>
            <label
              htmlFor="days-count"
              className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
            >
              Duration
            </label>
            <select
              id="days-count"
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="w-full rounded-[8px] border border-border bg-canvas px-3 py-2.5 font-mono text-[13px] tabular-nums text-ink focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>
                  {d} {d === 1 ? "day" : "days"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="travelers"
              className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary"
            >
              <Users className="h-3.5 w-3.5 text-adventure" />
              Travelers
            </label>
            <select
              id="travelers"
              value={travelers}
              onChange={(e) => setTravelers(Number(e.target.value))}
              className="w-full rounded-[8px] border border-border bg-canvas px-3 py-2.5 font-mono text-[13px] tabular-nums text-ink focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "person" : "people"}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Ticket perforation seam with punch notches */}
      <div className="ticket-perforation" aria-hidden="true">
        <div className="ticket-rule w-full" />
      </div>

      {/* Bottom ticket section — Budget, Pace, Focus, Action */}
      <div className="space-y-5 p-5 sm:p-7">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.2fr_1fr]">
          <div>
            <label
              htmlFor="total-budget"
              className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary"
            >
              <Wallet className="h-3.5 w-3.5 text-forest" />
              Total budget per person
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-[14px] font-semibold text-ink-muted">
                ₹
              </span>
              <input
                id="total-budget"
                type="number"
                min={1500}
                step={500}
                value={totalBudget || ""}
                onChange={(e) => setTotalBudget(Math.max(0, Number(e.target.value) || 0))}
                onBlur={() => {
                  if (totalBudget < 1500) setTotalBudget(1500);
                }}
                className="w-full rounded-[8px] border border-border bg-canvas py-2.5 pl-7 pr-3 font-mono text-[14px] font-semibold tabular-nums text-ink focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {BUDGET_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  aria-pressed={totalBudget === amt}
                  onClick={() => setTotalBudget(amt)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron/45 focus-visible:ring-offset-1",
                    totalBudget === amt
                      ? "border-saffron/55 bg-saffron-soft font-semibold text-saffron-deep"
                      : "border-border bg-canvas text-ink-muted hover:border-saffron/50 hover:bg-saffron-soft/60 hover:text-saffron-deep"
                  )}
                >
                  ₹{amt / 1000}k
                </button>
              ))}
              <span className="text-[11px] text-ink-muted">excl. travel to city</span>
            </div>
            {totalBudget > 0 && totalBudget < 1500 && (
              <p className="mt-1.5 font-mono text-[11px] text-saffron-deep">
                Minimum ₹1,500 per person
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-ink-secondary">
              Daily pace
            </span>
            <div className="grid grid-cols-3 rounded-[8px] border border-border bg-surface-subtle p-1">
              {(["relaxed", "balanced", "packed"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={pace === p}
                  onClick={() => setPace(p)}
                  className={cn(
                    "rounded-[6px] py-2 text-[12.5px] font-medium capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30",
                    pace === p
                      ? "bg-surface font-semibold text-ink shadow-sm"
                      : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live honest budget receipt readout — tinted by active tier */}
        <div
          aria-live="polite"
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3.5 py-2 text-[12px] transition-colors duration-200",
            tierInfo.barClass
          )}
        >
          <span className="font-mono font-medium tabular-nums">
            ~{formatCurrency(liveBudget.dailyBudgetLocal, "INR")}/day
            <span className={cn("mx-1.5", tierInfo.separatorClass)}>·</span>
            {daysCount === 1 ? (
              "Day trip"
            ) : (
              <>
                Est. stay {formatCurrency(liveBudget.nightlyStayMin, "INR")}–
                {formatCurrency(liveBudget.nightlyStayMax, "INR")}/nt
              </>
            )}
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors duration-200",
              tierInfo.badgeClass
            )}
          >
            {tierInfo.label}
          </span>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[12px] font-medium text-ink-secondary">
              What matters most
            </span>
            <span
              className={cn(
                "font-mono text-[11px] tabular-nums transition-colors",
                isAtInterestLimit ? "font-semibold text-saffron-deep" : "text-ink-muted"
              )}
            >
              {interests.length} / {MAX_INTERESTS}
              {isAtInterestLimit ? " max" : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.map((item) => {
              const active = interests.includes(item);
              const disabled = !active && isAtInterestLimit;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => toggleInterest(item)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[12.5px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 focus-visible:ring-offset-1",
                    active
                      ? "border-ink bg-ink text-white"
                      : disabled
                      ? "cursor-not-allowed border-border/80 bg-surface-subtle/50 text-ink-muted/75"
                      : "border-border bg-surface text-ink-secondary hover:border-ink/60 hover:bg-surface-subtle/60 hover:text-ink"
                  )}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p
            id="destination-error"
            role="alert"
            className="animate-subtle-pop rounded-[8px] border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-[13px] font-medium text-brand-hover"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="group flex w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-5 py-3.5 text-[15px] font-semibold text-white hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75 transition active:scale-[0.99]"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Finding stay areas…</span>
            </>
          ) : (
            <>
              <span>Compare areas to stay</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
