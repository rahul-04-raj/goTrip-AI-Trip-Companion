"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RotateCcw, Trash2 } from "lucide-react";
import { deleteLocalTrip, loadLocalTrips, saveLocalTrip } from "@/lib/storage";
import { formatShortDate } from "@/lib/utils";
import type { Trip } from "@/types/trip";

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
    <section aria-label="Saved drafts on this device" className="mt-8">
      <div className="mb-2 flex items-baseline justify-between border-b border-border pb-2">
        <h2 className="text-[13px] font-semibold text-ink-secondary">Saved drafts on this device</h2>
        <span className="font-mono text-[11.5px] tabular-nums text-ink-muted">
          {trips.length > 6 ? `Latest 6 of ${trips.length}` : trips.length}
        </span>
      </div>

      {recentlyDeleted && (
        <div
          role="status"
          aria-live="polite"
          className="animate-subtle-pop mb-2 flex items-center justify-between gap-3 rounded-[8px] border border-border-strong bg-surface-subtle px-3.5 py-2 text-[12.5px] text-ink-secondary"
        >
          <span className="min-w-0 truncate">
            Removed <strong className="font-semibold text-ink">{recentlyDeleted.title}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-border-strong bg-surface px-2.5 py-1 text-[12px] font-semibold text-ink hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 transition"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        </div>
      )}

      <div className="divide-y divide-border/80">
        {trips.slice(0, 6).map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between gap-2 py-2"
          >
            <Link
              href={`/trips/${t.id}`}
              className="group flex min-w-0 flex-1 items-baseline justify-between gap-4 rounded-[6px] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[14.5px] font-semibold text-ink group-hover:text-brand transition-colors">
                  {t.title}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
              </span>
              <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink-muted">
                {formatShortDate(t.startDate)} · {t.daysCount}d
              </span>
            </Link>
            <button
              type="button"
              onClick={() => handleDelete(t)}
              aria-label={`Delete ${t.title}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-brand-soft hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
