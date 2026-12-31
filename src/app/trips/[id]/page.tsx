"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TripWorkspace } from "@/components/planner/TripWorkspace";
import { findSampleTrip } from "@/lib/samples";
import { loadLocalTrip } from "@/lib/storage";
import type { Trip } from "@/types/trip";

export default function TripPage() {
  const params = useParams<{ id: string }>();
  const tripId = params?.id ?? "";
  const [trip, setTrip] = useState<Trip | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const local = loadLocalTrip(tripId);
    const sample = findSampleTrip(tripId);
    setTrip(local ?? sample ?? null);
    setReady(true);
  }, [tripId]);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-[14px] text-ink-muted">
        Loading workspace…
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <h1 className="text-[22px] font-semibold text-ink">Trip not found on this device</h1>
        <p className="max-w-[44ch] text-[14px] text-ink-secondary">
          Drafts are stored locally in your browser. Start a new itinerary or open one of the sample
          trips.
        </p>
        <Link
          href="/"
          className="mt-2 rounded-[8px] bg-brand px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-brand-hover"
        >
          Back to goTrip
        </Link>
      </div>
    );
  }

  return <TripWorkspace initialTrip={trip} />;
}
