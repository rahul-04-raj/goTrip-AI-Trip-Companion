import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { QuickTripBuilder } from "@/components/QuickTripBuilder";
import { RecentTripsStrip } from "@/components/RecentTripsStrip";
import { SAMPLE_TRIPS } from "@/lib/samples";
import { formatCurrency } from "@/lib/utils";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-border bg-canvas">
        <div className="mx-auto flex h-[60px] max-w-[960px] items-center justify-between px-5">
          <Link
            href="/"
            className="group rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition hover:opacity-90"
          >
            <BrandMark />
          </Link>
          <Link
            href="/trips/sample-rishikesh"
            className="group inline-flex items-center gap-1.5 rounded-[6px] px-1 py-0.5 text-[13.5px] font-medium text-ink-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition"
          >
            Open demo
            <ArrowRight className="h-3.5 w-3.5 text-brand transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[620px] flex-1 flex-col justify-center px-5 py-12 sm:py-16 animate-sheet-rise">
        <div className="mb-7 text-center">
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.2rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-ink [text-wrap:balance]">
            Plan your next India trip.
          </h1>
          <p className="mt-2.5 text-[15.5px] text-ink-secondary">
            Pick your stay area, budget in ₹, and day-by-day plan.
          </p>
        </div>

        <QuickTripBuilder />

        <section aria-label="Sample itineraries" className="mt-8">
          <div className="mb-2 flex items-baseline justify-between border-b border-border pb-2">
            <h2 className="text-[13px] font-semibold text-ink-secondary">
              Explore a sample itinerary
            </h2>
            <span className="font-mono text-[11.5px] tabular-nums text-ink-muted">
              {SAMPLE_TRIPS.length} ready
            </span>
          </div>
          <ul className="divide-y divide-border/80">
            {SAMPLE_TRIPS.map((trip) => {
              const city = trip.destinationName.split(",")[0];
              return (
                <li key={trip.id}>
                  <Link
                    href={`/trips/${trip.id}`}
                    className="group flex items-center justify-between gap-4 rounded-[6px] py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas transition"
                  >
                    <span className="flex min-w-0 items-baseline gap-2.5">
                      <span className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-ink group-hover:text-brand transition-colors">
                        {city}
                      </span>
                      <span className="truncate text-[12.5px] text-ink-muted">
                        {trip.tripTag}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[12px] tabular-nums text-ink-secondary">
                        {trip.daysCount}d · {formatCurrency(trip.dailyBudgetLocal, trip.localCurrency)}/d
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="mt-8">
          <RecentTripsStrip />
        </div>
      </main>
    </div>
  );
}
