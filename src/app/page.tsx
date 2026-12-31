import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, MapPin } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { QuickTripBuilder } from "@/components/QuickTripBuilder";
import { RecentTripsStrip } from "@/components/RecentTripsStrip";
import { SAMPLE_TRIPS } from "@/lib/samples";
import { cn, formatCurrency } from "@/lib/utils";

const SAMPLE_STYLES: Record<
  string,
  { band: string; icon: string; hoverBorder: string }
> = {
  "sample-rishikesh": {
    band: "border-b border-adventure/15 bg-adventure-soft text-adventure",
    icon: "text-adventure",
    hoverBorder: "hover:border-adventure/55",
  },
  "sample-shimla": {
    band: "border-b border-forest/15 bg-forest-soft text-forest",
    icon: "text-forest",
    hoverBorder: "hover:border-forest/55",
  },
  "sample-jaipur": {
    band: "border-b border-culture/15 bg-culture-soft text-culture",
    icon: "text-culture",
    hoverBorder: "hover:border-culture/50",
  },
};

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-canvas">
      {/* Grounded top atlas spine bar */}
      <div aria-hidden="true" className="h-[3px] w-full bg-forest" />

      {/* Subtle morning-sun atlas wash confined above the ticket perforation seam */}
      <div
        aria-hidden="true"
        className="atlas-wash pointer-events-none absolute inset-x-0 top-[3px] h-[340px]"
      />

      <header className="sticky top-0 z-30 border-b border-border bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[64px] max-w-[960px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="group rounded-[8px] px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition hover:opacity-95"
          >
            <BrandMark />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-4">
            <a
              href="#samples"
              className="hidden rounded-[6px] px-2 py-1 text-[13.5px] font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition sm:inline-flex"
            >
              Samples
            </a>
            <span aria-hidden="true" className="hidden h-4 w-px bg-border sm:block" />
            <Link
              href="/trips/sample-rishikesh"
              className="group inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3.5 py-1.5 text-[13px] font-semibold text-ink shadow-[0_1px_2px_rgba(20,18,16,0.06)] hover:border-forest/55 hover:bg-forest-soft hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition"
            >
              Open demo
              <ArrowRight className="h-3.5 w-3.5 text-forest transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-[660px] flex-1 flex-col justify-center px-4 py-9 sm:px-5 sm:py-14 animate-sheet-rise">
        <div className="mb-7 text-center">
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-ink [text-wrap:balance]">
            Plan your next <span className="text-forest">India</span> trip.
          </h1>
          <p className="mt-2.5 text-[15.5px] text-ink-secondary">
            Pick your stay area, budget in ₹, and day-by-day plan.
          </p>
        </div>

        <QuickTripBuilder />

        <section id="samples" aria-label="Sample itineraries" className="mt-10 scroll-mt-20">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
              <Compass className="h-4 w-4 text-forest" strokeWidth={2} />
              Sample itineraries
            </h2>
            <span className="rounded-full border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-ink-secondary">
              {SAMPLE_TRIPS.length} ready
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {SAMPLE_TRIPS.map((trip) => {
              const city = trip.destinationName.split(",")[0];
              const stopCount = trip.days.reduce((sum, d) => sum + d.stops.length, 0);
              const style = SAMPLE_STYLES[trip.id] ?? {
                band: "border-b border-border bg-surface-subtle text-ink-secondary",
                icon: "text-ink-muted",
                hoverBorder: "hover:border-ink",
              };
              return (
                <Link
                  key={trip.id}
                  href={`/trips/${trip.id}`}
                  className={cn(
                    "group flex flex-col overflow-hidden rounded-[12px] border border-border-strong/80 bg-surface shadow-[0_6px_18px_-14px_rgba(20,18,16,0.2)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                    style.hoverBorder
                  )}
                >
                  {/* Top regional stub strip */}
                  <div
                    className={cn(
                      "flex items-center justify-between gap-2 px-3.5 py-2",
                      style.band
                    )}
                  >
                    <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.04em]">
                      {trip.tripTag}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums">
                      {trip.daysCount}D
                    </span>
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between gap-2 px-3.5 py-3">
                    <div>
                      <h3 className="font-display text-[18px] font-semibold leading-tight tracking-[-0.015em] text-ink group-hover:text-brand transition-colors">
                        {city}
                      </h3>
                      {trip.stayBase?.name && (
                        <p className="mt-1 flex items-center gap-1 text-[12px] text-ink-secondary">
                          <MapPin className={cn("h-3 w-3 shrink-0", style.icon)} />
                          <span className="truncate">{trip.stayBase.name}</span>
                        </p>
                      )}
                    </div>
                    <p className="font-mono text-[11px] tabular-nums text-ink-muted">
                      {stopCount} stops · {trip.travelers} pax
                    </p>
                  </div>

                  {/* Dashed stub footer */}
                  <div className="flex items-center justify-between border-t border-dashed border-border px-3.5 py-2">
                    <span className="font-mono text-[11.5px] font-semibold tabular-nums text-ink">
                      {formatCurrency(trip.dailyBudgetLocal, trip.localCurrency)}/d
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-ink-secondary group-hover:text-brand transition-colors">
                      Open
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <RecentTripsStrip />
      </main>
    </div>
  );
}
