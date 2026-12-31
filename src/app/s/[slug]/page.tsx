"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TripWorkspace } from "@/components/planner/TripWorkspace";
import { findSampleTrip } from "@/lib/samples";
import { decodeSharePayload } from "@/lib/storage";
import type { Trip } from "@/types/trip";

function SharedTripInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const encoded = searchParams.get("d");
    const decoded = encoded ? decodeSharePayload(encoded) : null;
    const sample = findSampleTrip(params?.slug ?? "");
    setTrip(decoded ?? sample ?? null);
    setReady(true);
  }, [params?.slug, searchParams]);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-[14px] text-ink-muted">
        Loading shared trip…
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <h1 className="text-[22px] font-semibold text-ink">Share link incomplete or expired</h1>
        <Link
          href="/"
          className="rounded-[8px] bg-brand px-4 py-2 text-[13.5px] font-semibold text-white"
        >
          Plan a new trip
        </Link>
      </div>
    );
  }

  return <TripWorkspace initialTrip={trip} readOnly />;
}

export default function SharedTripPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-canvas text-[14px] text-ink-muted">
          Loading shared trip…
        </div>
      }
    >
      <SharedTripInner />
    </Suspense>
  );
}
