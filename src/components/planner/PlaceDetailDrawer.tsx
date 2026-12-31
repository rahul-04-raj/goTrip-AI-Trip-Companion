"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  X,
} from "lucide-react";
import { cn, formatCurrency, formatDuration } from "@/lib/utils";

export interface InspectablePlace {
  name: string;
  subtitle?: string;
  area?: string;
  category?: string;
  lat?: number;
  lng?: number;
  startTime?: string;
  durationMins?: number;
  estCostLocal?: number;
  description?: string;
  proTip?: string;
  mustTry?: string;
  source?: "stop" | "bonus" | "stay";
  bonusPickId?: string;
  alreadyAdded?: boolean;
}

interface PlacePhoto {
  url: string;
  thumbUrl?: string;
  title: string;
  attribution: string;
}

interface PlaceDetailsResponse {
  photos: PlacePhoto[];
  rating?: number;
  reviewCount?: number;
  photoSource?: "google_places" | "web_search" | "wikipedia" | "none";
  description?: string;
  wikipediaUrl?: string;
  googleMapsUrl: string;
  googleEmbedUrl: string;
}

interface PlaceDetailDrawerProps {
  place: InspectablePlace | null;
  destinationName: string;
  localCurrency: string;
  stayBaseName?: string;
  activeDayIndex?: number;
  onClose: () => void;
  onAddBonusToDay?: (pickId: string) => void;
}

export function PlaceDetailDrawer({
  place,
  destinationName,
  localCurrency,
  stayBaseName,
  activeDayIndex,
  onClose,
  onAddBonusToDay,
}: PlaceDetailDrawerProps) {
  const [details, setDetails] = useState<PlaceDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!place) {
      setDetails(null);
      return;
    }
    setLoading(true);
    setPhotoIdx(0);
    setFailedSrcs({});
    const params = new URLSearchParams({
      name: place.name,
      destination: destinationName,
    });
    if (place.area) params.set("area", place.area);
    if (place.lat !== undefined) params.set("lat", String(place.lat));
    if (place.lng !== undefined) params.set("lng", String(place.lng));

    const controller = new AbortController();
    fetch(`/api/place-details?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PlaceDetailsResponse | null) => {
        if (data) setDetails(data);
      })
      .catch(() => {
        // Fallback URLs constructed below
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [place, destinationName]);

  useEffect(() => {
    if (!place) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [place, onClose]);

  if (!place) return null;

  const fullQuery = encodeURIComponent(
    [place.name, place.area, destinationName].filter(Boolean).join(", ")
  );
  const googleMapsUrl =
    details?.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${fullQuery}`;
  const googleEmbedUrl =
    details?.googleEmbedUrl ||
    `https://maps.google.com/maps?q=${fullQuery}&t=&z=14&ie=UTF8&iwloc=&output=embed`;
  const googleDirectionsUrl = stayBaseName
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
        `${stayBaseName}, ${destinationName}`
      )}&destination=${fullQuery}`
    : null;

  const photos = details?.photos ?? [];
  const currentPhoto = photos[photoIdx];
  const resolveSrc = (p: PlacePhoto) =>
    failedSrcs[p.url] && p.thumbUrl ? p.thumbUrl : p.url;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[520px] flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — Crisp carbon masthead */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-ink px-5 py-4 text-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {place.category && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium capitalize text-white/90">
                  {place.category.replace("_", " ")}
                </span>
              )}
              {place.area && (
                <span className="text-[12px] text-white/70">{place.area}</span>
              )}
            </div>
            <h2 className="mt-1 font-display text-[22px] font-semibold leading-snug text-white">
              {place.name}
            </h2>
            {(place.startTime || place.estCostLocal !== undefined || details?.rating) && (
              <p className="mt-0.5 font-mono text-[11.5px] tabular-nums text-white/75">
                {details?.rating
                  ? `★ ${details.rating.toFixed(1)}${details.reviewCount ? ` (${details.reviewCount.toLocaleString("en-IN")})` : ""} · `
                  : ""}
                {place.startTime ? `${place.startTime}` : ""}
                {place.durationMins ? ` · ${formatDuration(place.durationMins)}` : ""}
                {place.estCostLocal !== undefined
                  ? ` · ${
                      place.estCostLocal === 0
                        ? "Free entry"
                        : formatCurrency(place.estCostLocal, localCurrency)
                    }`
                  : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close place details"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 calm-scroll">
          {/* Live Internet Photo Gallery */}
          <div className="overflow-hidden rounded-[14px] border border-border bg-surface-subtle">
            {loading && photos.length === 0 ? (
              <div className="aspect-editorial flex flex-col items-center justify-center gap-2 text-ink-muted">
                <Loader2 className="h-5 w-5 animate-spin text-brand" />
                <span className="text-[12.5px]">Fetching photos from the web…</span>
              </div>
            ) : currentPhoto ? (
              <>
                <div className="aspect-editorial relative overflow-hidden bg-surface-subtle">
                  <img
                    src={resolveSrc(currentPhoto)}
                    alt={currentPhoto.title}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (!failedSrcs[currentPhoto.url] && currentPhoto.thumbUrl) {
                        setFailedSrcs((prev) => ({ ...prev, [currentPhoto.url]: true }));
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)
                        }
                        aria-label="Previous photo"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-ink/60 p-1.5 text-white hover:bg-ink/80 transition"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                        aria-label="Next photo"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-ink/60 p-1.5 text-white hover:bg-ink/80 transition"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-ink/65 px-2 py-0.5 font-mono text-[10.5px] text-white">
                        {photoIdx + 1} / {photos.length}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 bg-surface px-3 py-2 text-[11px] text-ink-muted">
                  <span className="truncate">{currentPhoto.title}</span>
                  <span className="shrink-0">{currentPhoto.attribution}</span>
                </div>
                {photos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto bg-canvas p-2">
                    {photos.map((p, i) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => setPhotoIdx(i)}
                        className={cn(
                          "h-12 w-18 shrink-0 overflow-hidden rounded-[6px] border-2 transition",
                          i === photoIdx ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"
                        )}
                      >
                        <img
                          src={p.thumbUrl || p.url}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                <MapPin className="h-7 w-7 text-ink-muted/70" />
                <div>
                  <p className="text-[14px] font-semibold text-ink">
                    No verified photos available
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-ink-muted">
                    We hide uncertain images instead of showing the wrong place.
                  </p>
                </div>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-brand px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-brand-hover transition"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  See real photos on Google Maps
                </a>
              </div>
            )}
          </div>

          {/* Primary Google Maps CTAs */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-brand px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-brand-hover transition"
            >
              <ExternalLink className="h-4 w-4" />
              Open in Google Maps
            </a>
            {googleDirectionsUrl && place.source !== "stay" && (
              <a
                href={googleDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-border-strong bg-surface px-4 py-2.5 text-[13.5px] font-semibold text-ink hover:border-brand hover:text-brand transition"
              >
                <Navigation className="h-4 w-4" />
                Directions from stay
              </a>
            )}
          </div>

          {/* Place details / tips */}
          {(place.description || place.proTip || place.mustTry) && (
            <div className="space-y-2.5 rounded-[14px] border border-border bg-canvas p-4">
              {place.description && (
                <p className="text-[14px] leading-relaxed text-ink">{place.description}</p>
              )}
              {place.mustTry && (
                <p className="rounded-[8px] bg-accent-soft px-3 py-2 text-[13px] text-accent">
                  <strong className="font-semibold">Must try:</strong> {place.mustTry}
                </p>
              )}
              {place.proTip && (
                <p className="flex items-start gap-2 rounded-[8px] bg-saffron-soft px-3 py-2 text-[13px] text-amber-950">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-saffron-deep" />
                  <span>
                    <strong className="font-semibold">Guide tip:</strong> {place.proTip}
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Embedded Live Google Map */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-semibold text-ink">
                Google Maps Location
              </p>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] font-medium text-brand hover:underline"
              >
                Photos &amp; reviews on Google ↗
              </a>
            </div>
            <div className="overflow-hidden rounded-[14px] border border-border bg-surface-subtle">
              <iframe
                title={`Google Map for ${place.name}`}
                src={googleEmbedUrl}
                className="h-[260px] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>

          {/* Wikipedia background snippet */}
          {details?.description && (
            <div className="border-t border-border pt-4 text-[13.5px] leading-relaxed text-ink-secondary">
              <p className="mb-1 text-[12px] font-semibold text-ink">
                About this place
              </p>
              <p>{details.description}</p>
              {details.wikipediaUrl && (
                <a
                  href={details.wikipediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline"
                >
                  Read more on Wikipedia
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Optional footer action for bonus picks */}
        {place.source === "bonus" && place.bonusPickId && onAddBonusToDay && activeDayIndex && (
          <div className="shrink-0 border-t border-border bg-surface px-5 py-3.5">
            <button
              type="button"
              disabled={place.alreadyAdded}
              onClick={() => {
                onAddBonusToDay(place.bonusPickId!);
                onClose();
              }}
              className={cn(
                "flex w-full items-center justify-center gap-2 rounded-[10px] py-2.5 text-[14px] font-semibold transition",
                place.alreadyAdded
                  ? "border border-border bg-surface-subtle text-ink-muted"
                  : "bg-brand text-white hover:bg-brand-hover"
              )}
            >
              <Plus className="h-4 w-4" />
              {place.alreadyAdded
                ? "Already in your itinerary"
                : `Add to Day ${activeDayIndex}`}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
