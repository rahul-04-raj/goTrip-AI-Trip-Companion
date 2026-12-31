"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coffee,
  Loader2,
  MapPin,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
  Train,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { PlaceDetailDrawer, type InspectablePlace } from "@/components/planner/PlaceDetailDrawer";
import { saveLocalTrip } from "@/lib/storage";
import { cn, formatCurrency, formatShortDate } from "@/lib/utils";
import type { GenerateTripInput, StayBase, Trip } from "@/types/trip";

const StayPickerMap = dynamic(
  () => import("@/components/map/StayPickerMap").then((m) => m.StayPickerMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-surface-subtle text-[13px] text-ink-muted">
        Loading neighborhood map…
      </div>
    ),
  }
);

const BRIEF_KEY = "gotrip:pending-brief:v1";

function costWord(value: number): string {
  if (value <= 1) return "Low";
  if (value === 2) return "Fair";
  if (value === 3) return "Mid";
  if (value === 4) return "High";
  return "Pricey";
}

function ScoreBar({
  label,
  value,
  colorClass,
  textLabel,
}: {
  label: string;
  value: number;
  colorClass: string;
  textLabel?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] text-ink-muted">
        <span>{label}</span>
        <span className="font-mono font-semibold text-ink">{textLabel ?? `${value}/5`}</span>
      </div>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((dot) => (
          <span
            key={dot}
            className={cn(
              "h-1.5 flex-1 rounded-full transition",
              dot <= value ? colorClass : "bg-surface-subtle"
            )}
          />
        ))}
      </div>
    </div>
  );
}

export default function PlanStayPickerPage() {
  const router = useRouter();
  const [brief, setBrief] = useState<GenerateTripInput | null>(null);
  const [areas, setAreas] = useState<StayBase[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [customArea, setCustomArea] = useState("");
  const [loadingAreas, setLoadingAreas] = useState(true);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectedHotel, setInspectedHotel] = useState<InspectablePlace | null>(null);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(BRIEF_KEY);
      if (!raw) {
        setLoadingAreas(false);
        return;
      }
      const parsed = JSON.parse(raw) as GenerateTripInput;
      setBrief(parsed);
      void loadAreas(parsed);
    } catch {
      setLoadingAreas(false);
    }
  }, []);

  async function loadAreas(b: GenerateTripInput) {
    setLoadingAreas(true);
    setError(null);
    try {
      const res = await fetch("/api/stays/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationName: b.destinationName,
          lat: b.lat,
          lng: b.lng,
          countryCode: b.countryCode,
          daysCount: b.daysCount,
          travelers: b.travelers,
          budgetTier: b.budgetTier,
          totalBudgetPerPerson: b.totalBudgetPerPerson,
          dailyBudgetLocal: b.dailyBudgetLocal,
          localCurrency: b.localCurrency,
          interests: b.interests,
        }),
      });
      const data = (await res.json()) as { areas?: StayBase[]; error?: string };
      if (!res.ok || !data.areas?.length) {
        setError(data.error || "Could not load stay areas.");
      } else {
        setAreas(data.areas);
        setSelectedIdx(0);
      }
    } catch {
      setError("Network error while loading neighborhoods.");
    } finally {
      setLoadingAreas(false);
    }
  }

  async function handleConfirmStay() {
    if (!brief) return;
    setBuilding(true);
    setError(null);

    const chosen: StayBase =
      customArea.trim().length >= 2
        ? {
            name: customArea.trim(),
            vibe: "Custom base area chosen by traveler",
            pros: ["Anchored directly to your booked hotel/neighborhood"],
            cons: [],
            safetyNote: "Verify street access and late-night transport for your hotel.",
            transitNote: "Morning departure times anchored from here; full region covered.",
            priceBand: areas[selectedIdx]?.priceBand ?? `${brief.localCurrency || "INR"} custom`,
            lat: areas[selectedIdx]?.lat ?? brief.lat,
            lng: areas[selectedIdx]?.lng ?? brief.lng,
            highlights: ["Custom anchor"],
            nearbyHotels: [],
            nearbyCafes: [],
          }
        : areas[selectedIdx];

    try {
      const res = await fetch("/api/trips/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...brief,
          chosenStayBase: chosen,
          stayOptions: areas,
        }),
      });
      const data = (await res.json()) as { trip?: Trip; error?: string };
      if (!res.ok || !data.trip) {
        setError(data.error || "Could not generate itinerary.");
        setBuilding(false);
        return;
      }
      saveLocalTrip(data.trip);
      window.sessionStorage.removeItem(BRIEF_KEY);
      router.push(`/trips/${data.trip.id}`);
    } catch {
      setError("Network error while generating your itinerary.");
      setBuilding(false);
    }
  }

  if (!loadingAreas && !brief) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <BrandMark />
        <h1 className="mt-2 font-display text-[26px] font-semibold text-ink">
          Start with your destination
        </h1>
        <p className="max-w-[44ch] text-[14.5px] text-ink-secondary">
          Enter your destination, days, and budget first so we can compare neighborhoods and hotel
          price bands.
        </p>
        <Link
          href="/"
          className="mt-2 rounded-[10px] bg-brand px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-brand-hover"
        >
          Go to trip brief
        </Link>
      </div>
    );
  }

  const activeArea = areas[selectedIdx];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      {/* Clean Editorial Stepper Header */}
      <header className="flex h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden font-display text-[19px] font-semibold text-ink sm:inline">
              goTrip
            </span>
          </Link>
          <span className="h-5 w-px bg-border" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[19px] font-semibold leading-tight text-ink">
              Choose your stay base — {brief?.destinationName.split(",")[0]}
            </h1>
            {brief && (
              <p className="truncate font-mono text-[11px] tabular-nums text-ink-muted">
                {formatShortDate(brief.startDate)} · {brief.daysCount}d ·{" "}
                {brief.totalBudgetPerPerson
                  ? `Total ${formatCurrency(brief.totalBudgetPerPerson, brief.localCurrency || "INR")}/person`
                  : brief.budgetTier}{" "}
                · {brief.pace}
              </p>
            )}
          </div>
        </div>

        <div className="hidden items-center gap-2 text-[12px] font-medium md:flex">
          <span className="text-ink-muted">Brief</span>
          <span className="h-px w-4 bg-border-strong" />
          <span className="font-semibold text-brand">Base Area</span>
          <span className="h-px w-4 bg-border-strong" />
          <span className="text-ink-muted">Guide</span>
        </div>
      </header>

      {/* Balanced split: 58% spacious cards : 42% live zone map */}
      <div className="planner-split min-h-0 flex-1 overflow-hidden">
        <section className="flex min-h-0 flex-col border-r border-border bg-canvas">
          <div className="shrink-0 border-b border-border bg-surface px-6 py-3.5">
            <p className="text-[13.5px] leading-relaxed text-ink-secondary">
              Your stay area controls{" "}
              <strong className="font-semibold text-ink">price, sleep quality &amp; evening vibe</strong>
              . Your itinerary will still explore the{" "}
              <strong className="font-semibold text-brand">entire region</strong> — never just the
              street outside your hotel.
            </p>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6 calm-scroll">
            {loadingAreas && (
              <div className="flex flex-col items-center justify-center gap-3 py-20 text-ink-muted">
                <Loader2 className="h-6 w-6 animate-spin text-brand" />
                <p className="text-[14.5px] font-medium text-ink">
                  Analyzing neighborhoods, hotel bands &amp; trade-offs…
                </p>
              </div>
            )}

            {error && (
              <p className="rounded-[10px] border border-accent/25 bg-accent-soft px-4 py-3 text-[13.5px] text-accent">
                {error}
              </p>
            )}

            {!loadingAreas &&
              areas.map((area, idx) => {
                const selected = idx === selectedIdx && customArea.trim().length < 2;
                const scores = area.scores ?? { walkability: 3, buzz: 3, calm: 3, value: 3 };
                return (
                  <article
                    key={area.id || area.name}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => {
                      setCustomArea("");
                      setSelectedIdx(idx);
                    }}
                    className={cn(
                      "cursor-pointer rounded-[14px] border bg-surface p-5 transition",
                      selected
                        ? "border-ink shadow-[0_12px_32px_-16px_rgba(20,18,16,0.22)] ring-1 ring-ink"
                        : "border-border hover:border-border-strong"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-[13px] font-bold",
                            selected
                              ? "bg-brand text-white"
                              : "bg-surface-subtle text-ink-secondary"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-[21px] font-semibold leading-snug text-ink">
                              {area.name}
                            </h2>
                            {area.tagline && (
                              <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                                {area.tagline}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[14px] text-ink-secondary">{area.vibe}</p>
                        </div>
                      </div>
                      {selected && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <span className="rounded-full bg-saffron-soft px-3 py-1 font-mono text-[12.5px] font-bold tabular-nums text-accent">
                        Hotel only: {area.priceBand}
                      </span>
                      {area.bestFor && (
                        <span className="text-[12.5px] text-ink-muted">
                          Best for: <strong className="font-medium text-ink">{area.bestFor}</strong>
                        </span>
                      )}
                    </div>

                    {/* Visual 5-segment comparison scores */}
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-[12px] bg-canvas p-3.5 sm:grid-cols-4">
                      <ScoreBar label="Walkable" value={scores.walkability} colorClass="bg-brand" />
                      <ScoreBar label="Evening buzz" value={scores.buzz} colorClass="bg-saffron-deep" />
                      <ScoreBar label="Calm & views" value={scores.calm} colorClass="bg-nature" />
                      <ScoreBar
                        label="Cost"
                        value={scores.value}
                        textLabel={costWord(scores.value)}
                        colorClass={scores.value >= 4 ? "bg-accent" : scores.value === 3 ? "bg-saffron-deep" : "bg-nature"}
                      />
                    </div>

                    {/* Pros & Cons */}
                    {(area.pros.length > 0 || area.cons.length > 0) && (
                      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border/80 pt-3.5 text-[13px] sm:grid-cols-2">
                        {area.pros.length > 0 && (
                          <ul className="space-y-1.5 text-ink-secondary">
                            {area.pros.map((p) => (
                              <li key={p} className="flex items-start gap-2">
                                <PlusCircle className="mt-0.5 h-4 w-4 shrink-0 text-nature" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {area.cons.length > 0 && (
                          <ul className="space-y-1.5 text-ink-secondary">
                            {area.cons.map((c) => (
                              <li key={c} className="flex items-start gap-2">
                                <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* Transit / Safety / Bonus cafes */}
                    <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-3 text-[12px] text-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Train className="h-3.5 w-3.5 text-ink-secondary" />
                        {area.transitNote}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-ink-secondary" />
                        {area.safetyNote}
                      </span>
                    </div>

                    {area.nearbyCafes.length > 0 && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-ink-secondary">
                        <Coffee className="h-3.5 w-3.5 text-saffron-deep" />
                        <span>
                          <strong className="font-medium text-ink">Bonus cafes nearby:</strong>{" "}
                          {area.nearbyCafes.join(" · ")}
                        </span>
                      </p>
                    )}

                    {area.nearbyHotels.length > 0 && (
                      <div className="mt-3.5 space-y-2 border-t border-border/70 pt-3">
                        <p className="text-[12px] font-semibold text-ink">
                          Stays in your budget (click for photos &amp; Google Map)
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {area.nearbyHotels.map((h, hIdx) => (
                            <button
                              key={`${h.id}-${hIdx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedHotel({
                                  name: h.name,
                                  area: area.name,
                                  category: h.kind || "hotel",
                                  lat: h.lat,
                                  lng: h.lng,
                                  description: [
                                    h.pricePerNight ? `Approx. room price: ${h.pricePerNight}` : "",
                                    h.note || "",
                                  ]
                                    .filter(Boolean)
                                    .join(" — "),
                                  source: "stay",
                                });
                              }}
                              className="flex flex-col items-start rounded-[10px] border border-border bg-canvas px-3 py-2 text-left hover:border-brand hover:bg-brand-soft/40 transition"
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span className="truncate text-[13px] font-semibold text-ink">
                                  {h.name}
                                </span>
                                {h.kind && (
                                  <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-ink-muted">
                                    {h.kind}
                                  </span>
                                )}
                              </div>
                              {h.pricePerNight && (
                                <span className="mt-0.5 font-mono text-[11px] font-semibold text-brand">
                                  {h.pricePerNight}
                                </span>
                              )}
                              {h.note && (
                                <span className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
                                  {h.note}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

            {!loadingAreas && (
              <div className="rounded-[16px] border border-dashed border-border-strong bg-surface p-4">
                <label className="block text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Already booked somewhere else?
                </label>
                <input
                  type="text"
                  value={customArea}
                  onChange={(e) => setCustomArea(e.target.value)}
                  placeholder="Type your hotel or area name to anchor departures there"
                  className="mt-2 w-full rounded-[10px] border border-border bg-canvas px-3.5 py-2.5 text-[14px] text-ink focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/15"
                />
              </div>
            )}
          </div>

          {/* Sticky bottom action bar */}
          <div className="shrink-0 border-t border-border bg-surface px-5 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={building || loadingAreas || (!activeArea && customArea.trim().length < 2)}
              onClick={handleConfirmStay}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-brand px-5 py-3.5 text-[15px] font-semibold text-white shadow-sm hover:bg-brand-hover disabled:opacity-60 transition"
            >
              {building ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Building full regional guide from {customArea.trim() || activeArea?.name}…</span>
                </>
              ) : (
                <>
                  <span>
                    Build complete {brief?.daysCount}-day guide from{" "}
                    {customArea.trim() || activeArea?.name || "this area"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </section>

        <section className="relative hidden min-h-0 lg:block">
          {brief && (
            <StayPickerMap
              centerLat={brief.lat}
              centerLng={brief.lng}
              areas={areas}
              selectedAreaIndex={selectedIdx}
              hoveredAreaIndex={hoveredIdx}
              onSelectArea={(i) => {
                setCustomArea("");
                setSelectedIdx(i);
              }}
            />
          )}
        </section>
      </div>

      <PlaceDetailDrawer
        place={inspectedHotel}
        destinationName={brief?.destinationName || ""}
        localCurrency={brief?.localCurrency || "INR"}
        onClose={() => setInspectedHotel(null)}
      />
    </div>
  );
}
