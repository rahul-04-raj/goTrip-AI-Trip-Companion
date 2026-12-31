"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, Plus, Search, X } from "lucide-react";
import { makeId } from "@/lib/utils";
import type { PlaceCandidate, TripStop } from "@/types/trip";

interface AddStopModalProps {
  open: boolean;
  nearLat: number;
  nearLng: number;
  defaultStartTime: string;
  onClose: () => void;
  onAdd: (stop: TripStop) => void;
}

export function AddStopModal({
  open,
  nearLat,
  nearLng,
  defaultStartTime,
  onClose,
  onAdd,
}: AddStopModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceCandidate[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/places/search?q=${encodeURIComponent(query.trim())}&lat=${nearLat}&lng=${nearLng}`
        );
        if (res.ok) {
          const data = (await res.json()) as { results?: PlaceCandidate[] };
          setResults(data.results ?? []);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [open, query, nearLat, nearLng]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-[15px] font-semibold text-ink">Add grounded place</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search museum, cafe, viewpoint..."
              className="w-full rounded-[var(--radius-input)] border border-border bg-canvas py-2.5 pl-9 pr-9 text-[14px] text-ink focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
            {loading && (
              <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-ink-muted" />
            )}
          </div>

          <div className="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto calm-scroll">
            {results.length === 0 && query.trim().length >= 2 && !loading && (
              <p className="py-6 text-center text-[13px] text-ink-muted">
                No matching places found nearby.
              </p>
            )}
            {results.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => {
                  onAdd({
                    id: makeId("stp"),
                    placeId: cand.id,
                    verificationStatus: "verified",
                    category: cand.category,
                    name: cand.name,
                    lat: cand.lat,
                    lng: cand.lng,
                    address: cand.address,
                    startTime: defaultStartTime,
                    durationMins: cand.category === "food" ? 75 : 90,
                    estCostLocal: 0,
                    indoor: cand.indoor ?? false,
                    sourceUrl: cand.sourceUrl,
                    notes: "Added manually from OpenStreetMap search.",
                  });
                  setQuery("");
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-input)] border border-border px-3 py-2.5 text-left hover:border-brand/50 hover:bg-brand-soft/40 transition"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-ink">{cand.name}</p>
                    <p className="truncate text-[11.5px] text-ink-muted">
                      {cand.address || `${cand.lat.toFixed(4)}, ${cand.lng.toFixed(4)}`}
                    </p>
                  </div>
                </div>
                <Plus className="h-4 w-4 shrink-0 text-brand" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
