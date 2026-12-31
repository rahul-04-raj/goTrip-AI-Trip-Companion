"use client";

import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BedDouble,
  Car,
  CheckCircle2,
  CloudRain,
  Compass,
  ExternalLink,
  Footprints,
  GripVertical,
  Landmark,
  Lightbulb,
  Mountain,
  Sparkles,
  Train,
  Trash2,
  Utensils,
  Waves,
} from "lucide-react";
import { cn, formatCurrency, formatDuration } from "@/lib/utils";
import type { StopCategory, TripStop } from "@/types/trip";

interface StopCardProps {
  stop: TripStop;
  index: number;
  dayIndex: number;
  totalDays: number;
  localCurrency: string;
  homeCurrency: string;
  fxRateToHome: number;
  showHomeCurrency: boolean;
  dayIsRainy?: boolean;
  isHighlighted?: boolean;
  readOnly?: boolean;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string) => void;
  onDelete?: (id: string) => void;
  onUpdate?: (id: string, patch: Partial<TripStop>) => void;
  onMoveToDay?: (stopId: string, toDayIndex: number) => void;
}

const CATEGORY_META: Record<
  StopCategory,
  { icon: typeof Landmark; label: string; dot: string; badge: string }
> = {
  adventure: {
    icon: Waves,
    label: "Adventure",
    dot: "bg-adventure",
    badge: "bg-adventure-soft text-adventure",
  },
  nature: {
    icon: Mountain,
    label: "Nature",
    dot: "bg-forest",
    badge: "bg-forest-soft text-forest",
  },
  culture: {
    icon: Landmark,
    label: "Heritage",
    dot: "bg-culture",
    badge: "bg-culture-soft text-culture",
  },
  sight: {
    icon: Compass,
    label: "Sightseeing",
    dot: "bg-ink",
    badge: "bg-surface-subtle text-ink",
  },
  activity: {
    icon: Sparkles,
    label: "Experience",
    dot: "bg-saffron-deep",
    badge: "bg-saffron-soft text-saffron-deep",
  },
  food: {
    icon: Utensils,
    label: "Dining",
    dot: "bg-brand",
    badge: "bg-brand-soft text-brand",
  },
  stay: {
    icon: BedDouble,
    label: "Stay",
    dot: "bg-ink",
    badge: "bg-surface-subtle text-ink",
  },
  transit: {
    icon: Train,
    label: "Transit",
    dot: "bg-ink-secondary",
    badge: "bg-surface-subtle text-ink-secondary",
  },
};

export function StopCard({
  stop,
  index,
  dayIndex,
  totalDays,
  localCurrency,
  homeCurrency,
  fxRateToHome,
  showHomeCurrency,
  dayIsRainy,
  isHighlighted,
  readOnly,
  onHover,
  onSelect,
  onDelete,
  onUpdate,
  onMoveToDay,
}: StopCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
    disabled: readOnly,
  });
  const [editing, setEditing] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const cat = CATEGORY_META[stop.category] ?? CATEGORY_META.sight;
  const Icon = cat.icon;
  const displayCost = showHomeCurrency
    ? formatCurrency(stop.estCostLocal * fxRateToHome, homeCurrency)
    : formatCurrency(stop.estCostLocal, localCurrency);

  const rainWarning = dayIsRainy && stop.indoor === false;
  const bodyText = stop.highlight || stop.notes;

  return (
    <div ref={setNodeRef} style={style} className="select-none">
      {/* Connected travel connector */}
      {index > 0 && (stop.transitFromPrev || stop.travelHint) && (
        <div className="flex items-center gap-2.5 py-2 pl-7 text-[12px] text-ink-muted">
          <span className="h-5 w-[2px] rounded-full bg-border-strong" />
          {stop.transitFromPrev?.mode === "walk" ? (
            <Footprints className="h-3.5 w-3.5 text-brand" />
          ) : stop.transitFromPrev?.mode === "transit" ? (
            <Train className="h-3.5 w-3.5 text-brand" />
          ) : (
            <Car className="h-3.5 w-3.5 text-brand" />
          )}
          <span className="font-mono text-[11.5px] tabular-nums text-ink-secondary">
            {stop.travelHint ||
              (stop.transitFromPrev
                ? `${formatDuration(stop.transitFromPrev.durationMins)} ${stop.transitFromPrev.mode} · ${stop.transitFromPrev.distanceKm.toFixed(1)} km`
                : "")}
          </span>
        </div>
      )}

      <div className="flex items-stretch gap-3">
        {/* Creative vertical time rail */}
        <div className="hidden w-[54px] shrink-0 flex-col items-end pt-4 sm:flex">
          <span className="font-mono text-[12.5px] font-bold tabular-nums text-ink">
            {stop.startTime}
          </span>
          <span className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
            {formatDuration(stop.durationMins)}
          </span>
        </div>

        {/* Clean editorial card — full 1px border, zero side stripe */}
        <article
          onMouseEnter={() => onHover?.(stop.id)}
          onMouseLeave={() => onHover?.(null)}
          onClick={() => onSelect?.(stop.id)}
          className={cn(
            "group relative flex-1 rounded-[14px] border bg-surface p-4 sm:p-5 transition",
            isDragging && "z-30 opacity-90 shadow-xl ring-2 ring-brand/25",
            isHighlighted
              ? "border-ink shadow-[0_10px_28px_-14px_rgba(20,18,16,0.2)]"
              : "border-border hover:border-border-strong"
          )}
        >
          <div className="flex items-start gap-3">
            {/* Number badge + drag handle */}
            <div className="flex flex-col items-center gap-1 pt-0.5">
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full font-mono text-[12px] font-bold text-white shadow-sm",
                  cat.dot
                )}
              >
                {index + 1}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  {...attributes}
                  {...listeners}
                  aria-label="Drag to reorder"
                  className="cursor-grab rounded p-0.5 text-ink-muted opacity-50 hover:bg-surface-subtle hover:opacity-100 active:cursor-grabbing transition"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        cat.badge
                      )}
                    >
                      <Icon className="h-3 w-3" />
                      {cat.label}
                    </span>
                    {stop.area && (
                      <span className="text-[11.5px] font-medium text-ink-muted">
                        {stop.area}
                      </span>
                    )}
                    {stop.verificationStatus === "verified" ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-verified-soft px-2 py-0.5 text-[10.5px] font-medium text-verified">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Verified
                      </span>
                    ) : stop.verificationStatus === "guide_pick" ? (
                      <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[10.5px] font-medium text-saffron-deep">
                        Guide pick
                      </span>
                    ) : null}
                  </div>

                  <h4 className="mt-1.5 font-display text-[18.5px] font-semibold leading-snug text-ink">
                    {stop.name}
                  </h4>
                  <p className="mt-0.5 font-mono text-[11.5px] tabular-nums text-ink-muted sm:hidden">
                    {stop.startTime} · {formatDuration(stop.durationMins)}
                  </p>
                </div>

                <span className="shrink-0 rounded-lg bg-surface-subtle px-2.5 py-1 font-mono text-[12.5px] font-bold tabular-nums text-ink">
                  {stop.estCostLocal === 0 ? "Free" : displayCost}
                </span>
              </div>

              {bodyText && !editing && (
                <p className="mt-2 text-[14.5px] leading-[1.6] text-ink-secondary">
                  {bodyText}
                </p>
              )}

              {stop.proTip && !editing && (
                <div className="mt-2.5 flex items-start gap-2 rounded-[10px] bg-saffron-soft/80 px-3 py-2 text-[12.5px] leading-snug text-amber-950">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron-deep" />
                  <span>
                    <strong className="font-semibold">Guide tip:</strong> {stop.proTip}
                  </span>
                </div>
              )}

              {rainWarning && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-[8px] bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent">
                  <CloudRain className="h-3.5 w-3.5 shrink-0" />
                  Rain forecast — consider swapping indoors
                  {stop.backupNote ? ` (${stop.backupNote})` : ""}
                </p>
              )}

              {editing && !readOnly && (
                <div
                  className="mt-3 space-y-2.5 rounded-[10px] border border-border bg-canvas p-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Start
                      <input
                        type="time"
                        value={stop.startTime}
                        onChange={(e) => onUpdate?.(stop.id, { startTime: e.target.value })}
                        className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 font-mono text-[12px] text-ink"
                      />
                    </label>
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Mins
                      <input
                        type="number"
                        min={15}
                        step={15}
                        value={stop.durationMins}
                        onChange={(e) =>
                          onUpdate?.(stop.id, {
                            durationMins: Math.max(15, Number(e.target.value) || 60),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 font-mono text-[12px] text-ink"
                      />
                    </label>
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Cost ({localCurrency})
                      <input
                        type="number"
                        min={0}
                        value={stop.estCostLocal}
                        onChange={(e) =>
                          onUpdate?.(stop.id, {
                            estCostLocal: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 font-mono text-[12px] text-ink"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={stop.highlight ?? stop.notes ?? ""}
                    placeholder="Personal notes..."
                    onChange={(e) =>
                      onUpdate?.(stop.id, { highlight: e.target.value, notes: e.target.value })
                    }
                    className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-[13px] text-ink"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded-md bg-ink px-3 py-1 text-[12px] font-semibold text-white"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {/* Crisp bottom action row */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[12px]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect?.(stop.id);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-brand hover:underline transition"
                  >
                    Photos &amp; Google Map
                  </button>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.name + " " + (stop.area || ""))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink transition"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-2.5">
                    {totalDays > 1 && onMoveToDay && (
                      <select
                        aria-label={`Move ${stop.name} to another day`}
                        value=""
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const target = Number(e.target.value);
                          if (target >= 1 && target !== dayIndex) {
                            onMoveToDay(stop.id, target);
                          }
                        }}
                        className="rounded-md border border-border bg-canvas px-2 py-1 text-[11.5px] font-medium text-ink-secondary hover:border-brand hover:text-brand"
                      >
                        <option value="">Move to day…</option>
                        {Array.from({ length: totalDays }, (_, i) => i + 1)
                          .filter((d) => d !== dayIndex)
                          .map((d) => (
                            <option key={d} value={d}>
                              Day {d}
                            </option>
                          ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing((v) => !v);
                      }}
                      className="font-medium text-ink-secondary hover:text-ink"
                    >
                      {editing ? "Close" : "Edit"}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete?.(stop.id);
                      }}
                      aria-label={`Remove ${stop.name}`}
                      className="rounded p-1 text-ink-muted hover:bg-accent-soft hover:text-accent transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
