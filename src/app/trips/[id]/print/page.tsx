"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { findSampleTrip } from "@/lib/samples";
import { loadLocalTrip } from "@/lib/storage";
import { formatCurrency, formatDuration, formatShortDate } from "@/lib/utils";
import type { Trip } from "@/types/trip";

export default function PrintTripPage() {
  const params = useParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);

  useEffect(() => {
    const id = params?.id ?? "";
    setTrip(loadLocalTrip(id) ?? findSampleTrip(id) ?? null);
  }, [params?.id]);

  if (!trip) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-[14px] text-ink-muted">
        Loading printable itinerary…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-ink">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-border bg-canvas px-6 py-3">
        <Link
          href={`/trips/${trip.id}`}
          className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to workspace
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-brand px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-hover"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
      </div>

      <main className="mx-auto max-w-[780px] px-8 py-12">
        <header className="border-b border-border pb-8">
          <BrandMark />
          <h1 className="mt-6 text-[34px] font-bold leading-tight tracking-[-0.02em]">
            {trip.title}
          </h1>
          <p className="mt-2 font-mono text-[12.5px] text-ink-secondary">
            {trip.destinationName} · {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)} ·{" "}
            {trip.daysCount} days · {trip.travelers} travelers · {trip.localCurrency}
          </p>
          {trip.stayBase && (
            <p className="mt-4 text-[13.5px] text-ink-secondary">
              <strong className="font-semibold text-ink">Recommended stay base:</strong>{" "}
              {trip.stayBase.name} — {trip.stayBase.vibe}
            </p>
          )}
        </header>

        <div className="mt-8 space-y-10">
          {trip.days.map((day, dIdx) => (
            <section
              key={day.id}
              className={dIdx < trip.days.length - 1 ? "print-day-break" : ""}
            >
              <div className="mb-4 flex items-baseline justify-between border-b border-border pb-2">
                <h2 className="text-[20px] font-semibold">
                  Day {day.dayIndex} — {day.themeTitle}
                </h2>
                <span className="font-mono text-[12px] text-ink-muted">
                  {formatShortDate(day.date)}
                  {day.weather ? ` · ${day.weather.label}, ${day.weather.tempMaxC}°C` : ""}
                </span>
              </div>

              <div className="divide-y divide-border/70">
                {day.stops.map((s, idx) => (
                  <div key={s.id} className="print-avoid-break py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-[11.5px] text-ink-muted">
                          {s.startTime} · {formatDuration(s.durationMins)} · {s.category}
                          {s.transitFromPrev
                            ? ` · ${formatDuration(s.transitFromPrev.durationMins)} ${s.transitFromPrev.mode} from prev`
                            : ""}
                        </p>
                        <h3 className="mt-0.5 text-[16px] font-semibold text-ink">
                          {idx + 1}. {s.name}
                        </h3>
                        {s.address && (
                          <p className="mt-0.5 text-[12px] text-ink-muted">{s.address}</p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[12.5px] tabular-nums text-ink">
                        {s.estCostLocal === 0
                          ? "Free"
                          : formatCurrency(s.estCostLocal, trip.localCurrency)}
                      </span>
                    </div>
                    {(s.highlight || s.notes) && (
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
                        {s.highlight || s.notes}
                      </p>
                    )}
                    {s.proTip && (
                      <p className="mt-1 text-[12px] text-amber-800">
                        Guide tip: {s.proTip}
                      </p>
                    )}
                    {s.backupNote && (
                      <p className="mt-1 text-[12px] text-accent">
                        Backup: {s.backupNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
