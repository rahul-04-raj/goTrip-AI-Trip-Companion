"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, RotateCcw, Trash2 } from "lucide-react";
import { deleteLocalTrip, loadLocalTrips, saveLocalTrip } from "@/lib/storage";
import { formatCurrency } from "@/lib/utils";
import type { Trip } from "@/types/trip";

function parseDateParts(isoDate: string): { month: string; day: string } | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  const month = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  })
    .format(dt)
    .toUpperCase();
  return { month, day: String(d).padStart(2, "0") };
}

export function RecentTripsStrip() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [recentlyDeleted, setRecentlyDeleted] = useState<Trip | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTrips(loadLocalTrips());
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  function handleDelete(trip: Trip) {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    deleteLocalTrip(trip.id);
    setTrips(loadLocalTrips());
    setRecentlyDeleted(trip);
    undoTimerRef.current = window.setTimeout(() => {
      setRecentlyDeleted(null);
      undoTimerRef.current = null;
    }, 5000);
  }

  function handleUndo() {
    if (!recentlyDeleted) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    saveLocalTrip(recentlyDeleted);
    setTrips(loadLocalTrips());
    setRecentlyDeleted(null);
  }

  if (trips.length === 0 && !recentlyDeleted) return null;

  return (
    <section id="saved" aria-label="Saved drafts on this device" className="mt-9 scroll-mt-20">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
          <Bookmark className="h-4 w-4 text-saffron-deep" strokeWidth={2} />
          Saved on this device
        </h2>
        <span className="rounded-full border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-ink-secondary">
          {trips.length > 6 ? `Latest 6 of ${trips.length}` : trips.length}
        </span>
      </div>

      {recentlyDeleted && (
        <div
          role="status"
          aria-live="polite"
          className="animate-subtle-pop mb-3 flex items-center justify-between gap-3 rounded-[10px] border border-saffron/40 bg-saffron-soft px-3.5 py-2.5 text-[12.5px] text-saffron-deep"
        >
          <span className="min-w-0 truncate">
            Removed <strong className="font-semibold text-ink">{recentlyDeleted.title}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-saffron/45 bg-surface px-2.5 py-1 text-[12px] font-semibold text-ink hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron/50 transition"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        {trips.slice(0, 6).map((t) => {
          const dateParts = parseDateParts(t.startDate);
          const metaParts = [
            t.stayBase?.name,
            `${t.daysCount}d`,
            `${t.travelers} pax`,
            t.dailyBudgetLocal
              ? `${formatCurrency(t.dailyBudgetLocal, t.localCurrency || "INR")}/d`
              : null,
          ].filter(Boolean);
          return (
            <div
              key={t.id}
              className="flex items-center gap-2 rounded-[12px] border border-border-strong/70 bg-surface p-2.5 shadow-[0_4px_14px_-12px_rgba(20,18,16,0.25)] hover:border-border-strong transition-colors"
            >
              <Link
                href={`/trips/${t.id}`}
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-[8px] pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                {dateParts && (
                  <span className="flex w-[46px] shrink-0 flex-col items-center justify-center rounded-[8px] border border-border bg-surface-subtle/85 py-1.5 font-mono leading-none">
                    <span className="text-[9.5px] font-semibold tracking-[0.06em] text-ink-muted">
                      {dateParts.month}
                    </span>
                    <span className="mt-1 text-[16px] font-semibold tabular-nums text-ink">
                      {dateParts.day}
                    </span>
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[15.5px] font-semibold leading-snug tracking-[-0.01em] text-ink group-hover:text-brand transition-colors">
                    {t.title}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[11.5px] tabular-nums text-ink-muted">
                    {metaParts.join(" · ")}
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
              </Link>
              <span aria-hidden="true" className="h-7 w-px shrink-0 bg-border/80" />
              <button
                type="button"
                onClick={() => handleDelete(t)}
                aria-label={`Delete ${t.title}`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-ink-muted hover:bg-brand-soft hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
