"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  CloudRain,
  Coffee,
  Copy,
  Download,
  FileText,
  Flame,
  Home,
  MapPin,
  Plus,
  Printer,
  Share2,
  SlidersHorizontal,
  Square,
  Sun,
  Undo2,
  Utensils,
  Wallet,
} from "lucide-react";
import { CopilotDrawer } from "@/components/copilot/CopilotDrawer";
import { AddStopModal } from "@/components/planner/AddStopModal";
import { PlaceDetailDrawer, type InspectablePlace } from "@/components/planner/PlaceDetailDrawer";
import { StopCard } from "@/components/planner/StopCard";
import { buildTripIcs } from "@/lib/ics";
import { applyCompanionActions } from "@/lib/planning/actions";
import { encodeSharePayload, saveLocalTrip } from "@/lib/storage";
import { addMinutesToHHMM, cn, formatCurrency, formatDuration, formatShortDate } from "@/lib/utils";
import type { BonusPick, CopilotEditProposal, StayBase, Trip, TripStop } from "@/types/trip";

interface TripWorkspaceProps {
  initialTrip: Trip;
  readOnly?: boolean;
}

type RailTab = "summary" | "timeline" | "bonus" | "budget" | "prep";

const ENERGY_BADGE = {
  active: "bg-accent-soft text-accent",
  moderate: "bg-saffron-soft text-saffron-deep",
  easy: "bg-nature-soft text-nature",
} as const;

export function TripWorkspace({ initialTrip, readOnly = false }: TripWorkspaceProps) {
  const [trip, setTrip] = useState<Trip>({
    ...initialTrip,
    bonusPicks: initialTrip.bonusPicks ?? [],
  });
  const [undoStack, setUndoStack] = useState<Trip[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [activeDayIndex, setActiveDayIndex] = useState<number>(initialTrip.days[0]?.dayIndex ?? 1);
  const [railTab, setRailTab] = useState<RailTab>("summary");
  const [copiedText, setCopiedText] = useState(false);
  const [showHomeCurrency, setShowHomeCurrency] = useState(false);
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [inspectedPlace, setInspectedPlace] = useState<InspectablePlace | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const activeDay = useMemo(
    () => trip.days.find((d) => d.dayIndex === activeDayIndex) ?? trip.days[0],
    [trip.days, activeDayIndex]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const persist = useCallback(
    (next: Trip, pushUndo = false) => {
      setTrip((current) => {
        if (pushUndo && !readOnly) {
          setUndoStack((stack) => [...stack.slice(-9), current]);
        }
        return next;
      });
      if (!readOnly) saveLocalTrip(next);
    },
    [readOnly]
  );

  function handleUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setTrip(prev);
    if (!readOnly) saveLocalTrip(prev);
    showToast("Reverted last change");
  }

  const refreshDayLegs = useCallback(
    async (dayIdx: number, stops: TripStop[], baseTrip: Trip) => {
      const updatedStops = stops.map((s) => ({ ...s }));
      let stayAnchorLeg = baseTrip.days.find((d) => d.dayIndex === dayIdx)?.stayAnchorLeg;

      if (updatedStops.length > 0 && baseTrip.stayBase) {
        try {
          const res = await fetch("/api/route-leg", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lat1: baseTrip.stayBase.lat,
              lng1: baseTrip.stayBase.lng,
              lat2: updatedStops[0].lat,
              lng2: updatedStops[0].lng,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { leg?: TripStop["transitFromPrev"] };
            if (data.leg) stayAnchorLeg = data.leg;
          }
        } catch {
          // Keep existing anchor
        }
      }

      if (updatedStops.length >= 2) {
        updatedStops[0].transitFromPrev = undefined;
        await Promise.all(
          updatedStops.slice(1).map(async (s, i) => {
            const prev = updatedStops[i];
            try {
              const res = await fetch("/api/route-leg", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  lat1: prev.lat,
                  lng1: prev.lng,
                  lat2: s.lat,
                  lng2: s.lng,
                }),
              });
              if (res.ok) {
                const data = (await res.json()) as { leg?: TripStop["transitFromPrev"] };
                if (data.leg) {
                  updatedStops[i + 1] = { ...updatedStops[i + 1], transitFromPrev: data.leg };
                }
              }
            } catch {
              // Keep existing leg
            }
          })
        );
      }

      persist(
        {
          ...baseTrip,
          days: baseTrip.days.map((d) =>
            d.dayIndex === dayIdx ? { ...d, stayAnchorLeg, stops: updatedStops } : d
          ),
        },
        false
      );
    },
    [persist]
  );

  function handleDragEnd(event: DragEndEvent) {
    if (readOnly || !activeDay) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIdx = activeDay.stops.findIndex((s) => s.id === active.id);
    const newIdx = activeDay.stops.findIndex((s) => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;

    const reordered = arrayMove(activeDay.stops, oldIdx, newIdx);
    const nextTrip: Trip = {
      ...trip,
      days: trip.days.map((d) =>
        d.dayIndex === activeDay.dayIndex ? { ...d, stops: reordered } : d
      ),
    };
    persist(nextTrip, true);
    void refreshDayLegs(activeDay.dayIndex, reordered, nextTrip);
  }

  function handleDeleteStop(stopId: string) {
    if (!activeDay) return;
    const filtered = activeDay.stops.filter((s) => s.id !== stopId);
    const nextTrip: Trip = {
      ...trip,
      days: trip.days.map((d) =>
        d.dayIndex === activeDay.dayIndex ? { ...d, stops: filtered } : d
      ),
    };
    persist(nextTrip, true);
    showToast("Removed stop");
    void refreshDayLegs(activeDay.dayIndex, filtered, nextTrip);
  }

  function handleMoveStopToDay(stopId: string, toDayIndex: number) {
    if (!activeDay) return;
    const stop = activeDay.stops.find((s) => s.id === stopId);
    const applied = applyCompanionActions(trip, [
      {
        type: "move_stop",
        stopId,
        fromDay: activeDay.dayIndex,
        toDay: toDayIndex,
        insertPosition: "afternoon",
      },
    ]);
    persist(applied.nextTrip, true);
    showToast(`Moved "${stop?.name ?? "stop"}" to Day ${toDayIndex}`);
    const toDay = applied.nextTrip.days.find((d) => d.dayIndex === toDayIndex);
    if (toDay) void refreshDayLegs(toDayIndex, toDay.stops, applied.nextTrip);
  }

  function handleUpdateStop(stopId: string, patch: Partial<TripStop>) {
    if (!activeDay) return;
    persist(
      {
        ...trip,
        days: trip.days.map((d) =>
          d.dayIndex === activeDay.dayIndex
            ? {
                ...d,
                stops: d.stops.map((s) => (s.id === stopId ? { ...s, ...patch } : s)),
              }
            : d
        ),
      },
      false
    );
  }

  function handleAddStop(stop: TripStop) {
    if (!activeDay) return;
    const nextStops = [...activeDay.stops, stop];
    const nextTrip: Trip = {
      ...trip,
      days: trip.days.map((d) =>
        d.dayIndex === activeDay.dayIndex ? { ...d, stops: nextStops } : d
      ),
    };
    persist(nextTrip, true);
    showToast(`Added "${stop.name}"`);
    void refreshDayLegs(activeDay.dayIndex, nextStops, nextTrip);
  }

  function handleAddBonusPick(pick: BonusPick) {
    if (!activeDay) return;
    const applied = applyCompanionActions(trip, [
      { type: "add_bonus_pick", pickId: pick.id, dayIndex: activeDay.dayIndex },
    ]);
    persist(applied.nextTrip, true);
    showToast(`Added "${pick.name}" to Day ${activeDay.dayIndex}`);
    const updatedDay = applied.nextTrip.days.find((d) => d.dayIndex === activeDay.dayIndex);
    if (updatedDay) void refreshDayLegs(activeDay.dayIndex, updatedDay.stops, applied.nextTrip);
  }

  function handleApplyCopilot(proposal: CopilotEditProposal) {
    const diffMap = new Map(proposal.diffs.map((d) => [d.dayIndex, d.afterStops]));
    const nextTrip: Trip = {
      ...trip,
      dailyBudgetLocal: proposal.updatedDailyBudget ?? trip.dailyBudgetLocal,
      days: trip.days.map((d) =>
        diffMap.has(d.dayIndex) ? { ...d, stops: diffMap.get(d.dayIndex)! } : d
      ),
    };
    persist(nextTrip, true);
    showToast(proposal.summary);
    for (const diff of proposal.diffs) {
      void refreshDayLegs(diff.dayIndex, diff.afterStops, nextTrip);
    }
  }

  function handleSwitchStayBase(newBase: StayBase) {
    const nextTrip: Trip = { ...trip, stayBase: newBase };
    persist(nextTrip, true);
    showToast(`Re-anchored departure base to ${newBase.name}`);
    if (activeDay) void refreshDayLegs(activeDay.dayIndex, activeDay.stops, nextTrip);
  }

  function handleToggleCheck(itemId: string) {
    persist(
      {
        ...trip,
        checklist: trip.checklist.map((c) =>
          c.id === itemId ? { ...c, checked: !c.checked } : c
        ),
      },
      false
    );
  }

  function handleDownloadIcs() {
    const ics = buildTripIcs(trip);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${trip.slug || "gotrip"}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function buildReadableSummaryText(): string {
    const nights = Math.max(1, trip.daysCount - 1);
    const lines: string[] = [
      `*${trip.title.toUpperCase()} — ${trip.daysCount} DAYS / ${nights} NIGHTS*`,
      "",
    ];
    for (const d of trip.days) {
      lines.push(`*Day ${d.dayIndex} – ${d.themeTitle}*`);
      for (const s of d.stops) {
        lines.push(`- ${s.name}`);
      }
      lines.push("");
    }
    if (trip.budgetSheet) {
      lines.push("*ESTIMATED BUDGET PER PERSON*");
      lines.push("");
      for (const item of trip.budgetSheet.items) {
        lines.push(
          `- ${item.label}: ${formatCurrency(item.min, trip.localCurrency)}–${formatCurrency(item.max, trip.localCurrency)}`
        );
      }
      lines.push("");
      lines.push(
        `*Total: ${formatCurrency(trip.budgetSheet.totalMin, trip.localCurrency)}–${formatCurrency(trip.budgetSheet.totalMax, trip.localCurrency)} per person*`
      );
      lines.push("");
      if (trip.budgetSheet.staySummary) {
        lines.push(`*Stay:* ${trip.budgetSheet.staySummary}`);
        lines.push("");
      }
      if (trip.budgetSheet.notes.length > 0) {
        lines.push("*Note:*");
        for (const n of trip.budgetSheet.notes) lines.push(`- ${n}`);
      }
    }
    return lines.join("\n").trim();
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(buildReadableSummaryText());
      setCopiedText(true);
      showToast("Copied WhatsApp-ready itinerary");
      window.setTimeout(() => setCopiedText(false), 2200);
    } catch {
      // Ignore
    }
  }

  function inspectStop(stop: TripStop) {
    setSelectedStopId(stop.id);
    setInspectedPlace({
      name: stop.name,
      area: stop.area,
      category: stop.category,
      lat: stop.lat,
      lng: stop.lng,
      startTime: stop.startTime,
      durationMins: stop.durationMins,
      estCostLocal: stop.estCostLocal,
      description: stop.highlight || stop.notes,
      proTip: stop.proTip,
      source: "stop",
    });
  }

  function inspectBonus(pick: BonusPick) {
    setInspectedPlace({
      name: pick.name,
      area: pick.area,
      category: pick.kind,
      lat: pick.lat,
      lng: pick.lng,
      estCostLocal: pick.estCostLocal,
      description: pick.description,
      mustTry: pick.mustTry,
      source: "bonus",
      bonusPickId: pick.id,
      alreadyAdded: usedNames.has(pick.name.toLowerCase()),
    });
  }

  function inspectStay(stay: StayBase) {
    setInspectedPlace({
      name: stay.name,
      category: "stay",
      lat: stay.lat,
      lng: stay.lng,
      description: stay.vibe,
      proTip: `${stay.transitNote} ${stay.safetyNote}`.trim(),
      source: "stay",
    });
  }

  function buildDayGoogleRouteUrl(dayStops: TripStop[]): string {
    const dest = trip.destinationName;
    const pts = [
      ...(trip.stayBase ? [`${trip.stayBase.name}, ${dest}`] : []),
      ...dayStops.map((s) => `${s.name}, ${dest}`),
    ];
    if (pts.length === 0) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`;
    if (pts.length === 1) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pts[0])}`;
    const origin = encodeURIComponent(pts[0]);
    const destination = encodeURIComponent(pts[pts.length - 1]);
    const waypoints = pts.slice(1, -1).map(encodeURIComponent).join("|");
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${waypoints ? `&waypoints=${waypoints}` : ""}`;
  }

  async function handleShare() {
    try {
      const encoded = encodeSharePayload(trip);
      const url = `${window.location.origin}/s/${trip.slug}?d=${encoded}`;
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      // Ignore
    }
  }

  // Budget & Experience Mix rollups
  const totalBudgetLocal = trip.dailyBudgetLocal * trip.daysCount;
  const totalPlannedLocal = trip.days.reduce(
    (sum, d) => sum + d.stops.reduce((ds, s) => ds + s.estCostLocal, 0),
    0
  );
  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of trip.days) {
      for (const s of d.stops) {
        map[s.category] = (map[s.category] ?? 0) + s.estCostLocal;
      }
    }
    return map;
  }, [trip.days]);

  const mixCounts = useMemo(() => {
    const all = trip.days.flatMap((d) => d.stops);
    const total = Math.max(1, all.length);
    const adv = all.filter((s) => s.category === "adventure").length;
    const nat = all.filter((s) => s.category === "nature").length;
    const cul = all.filter((s) => s.category === "culture" || s.category === "sight").length;
    const food = all.filter((s) => s.category === "food").length;
    return [
      { label: "Adventure", pct: Math.round((adv / total) * 100), color: "bg-adventure" },
      { label: "Nature", pct: Math.round((nat / total) * 100), color: "bg-nature" },
      { label: "Heritage & Sights", pct: Math.round((cul / total) * 100), color: "bg-culture" },
      { label: "Food", pct: Math.round((food / total) * 100), color: "bg-accent" },
    ].filter((x) => x.pct > 0);
  }, [trip.days]);

  const fmt = (amountLocal: number) =>
    showHomeCurrency
      ? formatCurrency(amountLocal * trip.fxRateToHome, trip.homeCurrency)
      : formatCurrency(amountLocal, trip.localCurrency);

  const rainyOutdoorCount = activeDay?.weather?.isRainy
    ? activeDay.stops.filter((s) => s.indoor === false).length
    : 0;

  const defaultNextTime = activeDay?.stops.length
    ? addMinutesToHHMM(
        activeDay.stops[activeDay.stops.length - 1].startTime,
        activeDay.stops[activeDay.stops.length - 1].durationMins + 25
      )
    : "10:00";

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCopilotOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly]);

  const budgetPct = Math.min(100, Math.round((totalPlannedLocal / Math.max(1, totalBudgetLocal)) * 100));
  const usedNames = useMemo(
    () => new Set(trip.days.flatMap((d) => d.stops.map((s) => s.name.toLowerCase()))),
    [trip.days]
  );

  const activeDaySpend = activeDay
    ? activeDay.stops.reduce((sum, s) => sum + s.estCostLocal, 0)
    : 0;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      {/* Clean Carbon Workspace Masthead */}
      <header className="flex h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink transition"
            title="Back to home"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden font-display text-[19px] font-semibold text-ink sm:inline">
              goTrip
            </span>
          </Link>
          <span className="h-5 w-px bg-border" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[18px] font-semibold leading-tight text-ink sm:text-[20px]">
              {trip.title}
            </h1>
            <p className="truncate text-[12px] text-ink-muted">
              {trip.destinationName} · {formatShortDate(trip.startDate)} · {trip.daysCount} days
              {trip.stayBase ? ` · Base: ${trip.stayBase.name}` : ""}
              {readOnly ? " · Shared view" : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!readOnly && undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-[8px] border border-border bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:border-ink hover:text-ink transition"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-ink transition"
          >
            {copiedShare ? (
              <>
                <Check className="h-3.5 w-3.5 text-forest" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-ink-secondary" />
                <span className="hidden sm:inline">Share</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadIcs}
            title="Export Calendar (.ics)"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-ink transition"
          >
            <Download className="h-3.5 w-3.5 text-ink-secondary" />
            <span className="hidden md:inline">.ics</span>
          </button>
          <Link
            href={`/trips/${trip.id}/print`}
            title="Print / Save PDF"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-ink transition"
          >
            <Printer className="h-3.5 w-3.5 text-ink-secondary" />
            <span className="hidden md:inline">PDF</span>
          </Link>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-brand px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-brand-hover transition"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Companion</span>
            </button>
          )}
        </div>
      </header>

      {/* Spacious centered workspace — map & photos open on click! */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <section className="mx-auto flex h-full max-w-[960px] flex-col bg-canvas">
          {/* Section tabs */}
          <div className="flex shrink-0 items-center justify-between border-b border-border bg-surface px-5">
            <div className="flex gap-5 overflow-x-auto calm-scroll">
              {(
                [
                  { id: "summary", label: "Summary", icon: FileText },
                  { id: "timeline", label: "Timeline", icon: CalendarIcon },
                  {
                    id: "bonus",
                    label: `Bonus (${trip.bonusPicks.length})`,
                    icon: Coffee,
                  },
                  { id: "budget", label: "Budget", icon: Wallet },
                  { id: "prep", label: "Stay & Prep", icon: CheckSquare },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = railTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRailTab(tab.id)}
                    className={cn(
                      "relative inline-flex shrink-0 items-center gap-1.5 py-3.5 text-[13px] font-semibold transition",
                      active ? "text-brand" : "text-ink-muted hover:text-ink"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                    {active && <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-brand" />}
                  </button>
                );
              })}
            </div>
            <span className="hidden rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[10.5px] font-medium text-ink-muted sm:inline">
              {trip.plannerSource === "sample"
                ? "Curated"
                : trip.plannerSource === "grounded_heuristic"
                ? "OSM"
                : `AI: ${trip.plannerSource}`}
            </span>
          </div>

          {/* Clean Readable Summary + Budget Sheet (WhatsApp-ready) */}
          {railTab === "summary" && (
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-8 calm-scroll animate-sheet-rise">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                <div className="min-w-0">
                  <h2 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.02em] text-ink">
                    {trip.title}
                  </h2>
                  {trip.summary && (
                    <p className="mt-1.5 max-w-[62ch] text-[15px] leading-relaxed text-ink-secondary">
                      {trip.summary}
                    </p>
                  )}
                  <p className="mt-2 font-mono text-[12px] tabular-nums text-ink-muted">
                    {trip.daysCount} days / {Math.max(1, trip.daysCount - 1)} nights ·{" "}
                    {trip.travelers} {trip.travelers === 1 ? "traveler" : "travelers"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-ink px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand transition"
                >
                  {copiedText ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedText ? "Copied!" : "Copy for WhatsApp"}
                </button>
              </div>

              {/* Clean Day-by-Day Bullets */}
              <div className="space-y-4">
                {trip.days.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-[16px] border border-border bg-surface p-5"
                  >
                    <div className="flex items-baseline justify-between gap-2 border-b border-border/70 pb-2.5">
                      <h3 className="font-display text-[19px] font-semibold text-ink">
                        Day {d.dayIndex} – {d.themeTitle}
                      </h3>
                      <span className="shrink-0 font-mono text-[11.5px] text-ink-muted">
                        {formatShortDate(d.date)}
                        {d.weather ? ` · ${d.weather.tempMaxC}°C` : ""}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-2 text-[14.5px] leading-relaxed text-ink">
                      {d.stops.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => inspectStop(s)}
                            className="group flex w-full items-start justify-between gap-3 rounded-[10px] px-2 py-1.5 text-left hover:bg-brand-soft/60 transition"
                          >
                            <span className="flex items-start gap-2.5">
                              <span
                                className={cn(
                                  "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                                  s.category === "adventure"
                                    ? "bg-adventure"
                                    : s.category === "nature"
                                    ? "bg-nature"
                                    : s.category === "food"
                                    ? "bg-accent"
                                    : "bg-brand"
                                )}
                              />
                              <span>
                                <span className="font-medium group-hover:text-brand transition">
                                  {s.name}
                                </span>
                                {s.travelHint ? (
                                  <span className="text-[12.5px] text-ink-muted">
                                    {" "}— {s.travelHint}
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11.5px] font-medium text-brand opacity-70 group-hover:opacity-100">
                              <MapPin className="h-3 w-3" />
                              <span className="hidden sm:inline">Photos &amp; Map</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex justify-end border-t border-border/60 pt-2.5">
                      <a
                        href={buildDayGoogleRouteUrl(d.stops)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Open Day {d.dayIndex} route on Google Maps ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>

              {/* Estimated Budget Per Person Sheet */}
              {trip.budgetSheet && (
                <div className="rounded-[14px] border border-border-strong bg-surface p-6">
                  <h3 className="font-display text-[20px] font-semibold text-ink">
                    Estimated budget per person
                  </h3>
                  <div className="mt-3 divide-y divide-border/70">
                    {trip.budgetSheet.items.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-baseline justify-between gap-3 py-2 text-[14px]"
                      >
                        <div>
                          <span className="font-medium text-ink">{item.label}</span>
                          {item.detail && (
                            <span className="ml-1.5 text-[12px] text-ink-muted">
                              ({item.detail})
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono font-semibold tabular-nums text-ink">
                          {formatCurrency(item.min, trip.localCurrency)}–
                          {formatCurrency(item.max, trip.localCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t-2 border-ink/15 pt-3">
                    <span className="text-[14.5px] font-bold text-ink">Total per person</span>
                    <span className="font-mono text-[18px] font-bold tabular-nums text-brand">
                      {formatCurrency(trip.budgetSheet.totalMin, trip.localCurrency)}–
                      {formatCurrency(trip.budgetSheet.totalMax, trip.localCurrency)}
                    </span>
                  </div>
                  {(trip.budgetSheet.staySummary || trip.stayBase) && (
                    <p className="mt-3 text-[13.5px] text-ink-secondary">
                      <strong className="font-semibold text-ink">Stay:</strong>{" "}
                      {trip.budgetSheet.staySummary ||
                        `${trip.stayBase?.name} (${trip.stayBase?.priceBand})`}
                    </p>
                  )}
                  {trip.budgetSheet.notes.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-border/70 pt-3 text-[12.5px] text-ink-secondary">
                      {trip.budgetSheet.notes.map((n) => (
                        <li key={n}>• {n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Live DuckDuckGo sources */}
              {trip.webSources && trip.webSources.length > 0 && (
                <div className="rounded-[14px] border border-border bg-surface px-4 py-3 text-[12px] text-ink-muted">
                  <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider">
                    Researched via DuckDuckGo web search
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {trip.webSources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate max-w-[260px] text-brand underline underline-offset-2 hover:opacity-80"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {railTab === "timeline" && activeDay && (
            <>
              {/* Colorful Day Strip */}
              <div className="flex shrink-0 gap-2.5 overflow-x-auto border-b border-border bg-surface/80 px-5 py-3 calm-scroll">
                {trip.days.map((d) => {
                  const active = d.dayIndex === activeDay.dayIndex;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setActiveDayIndex(d.dayIndex);
                        setSelectedStopId(null);
                      }}
                      className={cn(
                        "flex min-w-[110px] shrink-0 flex-col rounded-[12px] border-2 px-3.5 py-2 text-left transition",
                        active
                          ? "border-brand bg-brand text-white shadow-sm"
                          : "border-border bg-surface text-ink hover:border-border-strong"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11.5px] font-bold">
                          Day {d.dayIndex}
                        </span>
                        {d.weather && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] opacity-90">
                            {d.weather.isRainy ? (
                              <CloudRain className="h-3 w-3" />
                            ) : (
                              <Sun className="h-3 w-3 text-amber-300" />
                            )}
                            {d.weather.tempMaxC}°
                          </span>
                        )}
                      </div>
                      <span
                        className={cn(
                          "mt-0.5 truncate text-[11.5px]",
                          active ? "text-white/80" : "text-ink-muted"
                        )}
                      >
                        {formatShortDate(d.date).split(",")[0]} · {d.stops.length} stops
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Creative Timeline */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 calm-scroll">
                {/* Day Header Banner Card */}
                <div className="mb-5 rounded-[18px] border border-border bg-surface p-5 shadow-[0_4px_18px_-10px_rgba(23,20,18,0.08)]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-brand">
                          Day {activeDay.dayIndex} · {formatShortDate(activeDay.date)}
                        </span>
                        {activeDay.energyLevel && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize",
                              ENERGY_BADGE[activeDay.energyLevel]
                            )}
                          >
                            <Flame className="h-2.5 w-2.5" />
                            {activeDay.energyLevel} day
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-[24px] font-semibold leading-tight text-ink">
                        {activeDay.themeTitle}
                      </h2>
                      {activeDay.dayVibe && (
                        <p className="mt-1 text-[13.5px] text-ink-secondary">{activeDay.dayVibe}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="rounded-lg bg-brand-soft px-2.5 py-1 font-mono text-[12px] font-bold tabular-nums text-brand">
                        Day est. {fmt(activeDaySpend)}
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => setAddOpen(true)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-border bg-canvas px-2.5 py-1 text-[12px] font-medium text-ink hover:border-brand hover:text-brand transition"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add stop
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Experience mix bar */}
                  {mixCounts.length > 0 && (
                    <div className="mt-4 space-y-1.5 border-t border-border/70 pt-3">
                      <div className="flex h-2 overflow-hidden rounded-full bg-surface-subtle">
                        {mixCounts.map((m) => (
                          <div
                            key={m.label}
                            className={m.color}
                            style={{ width: `${m.pct}%` }}
                            title={`${m.label}: ${m.pct}%`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-ink-muted">
                        {mixCounts.map((m) => (
                          <span key={m.label} className="inline-flex items-center gap-1.5">
                            <span className={cn("h-2 w-2 rounded-full", m.color)} />
                            {m.label} {m.pct}%
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {trip.stayBase && activeDay.stayAnchorLeg && activeDay.stops.length > 0 && (
                    <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-canvas px-3 py-2 text-[12px] text-ink-secondary">
                      <Home className="h-3.5 w-3.5 shrink-0 text-ink" />
                      <span className="truncate">
                        Depart from <strong className="font-semibold text-ink">{trip.stayBase.name}</strong>
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-ink-muted">
                        {formatDuration(activeDay.stayAnchorLeg.durationMins)}{" "}
                        {activeDay.stayAnchorLeg.mode} to Stop 1
                      </span>
                    </div>
                  )}
                </div>

                {/* Weather alert */}
                {rainyOutdoorCount > 0 && !readOnly && (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border border-accent/25 bg-accent-soft px-4 py-3 text-[13px] text-accent">
                    <span className="inline-flex items-center gap-2">
                      <CloudRain className="h-4 w-4 shrink-0" />
                      <span>
                        {activeDay.weather?.precipitationProb}% rain forecast ·{" "}
                        {rainyOutdoorCount} outdoor {rainyOutdoorCount === 1 ? "stop" : "stops"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCopilotOpen(true)}
                      className="shrink-0 font-bold underline underline-offset-2"
                    >
                      Swap indoors
                    </button>
                  </div>
                )}

                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={activeDay.stops.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-1">
                      {activeDay.stops.map((stop, idx) => (
                        <StopCard
                          key={stop.id}
                          stop={stop}
                          index={idx}
                          dayIndex={activeDay.dayIndex}
                          totalDays={trip.daysCount}
                          localCurrency={trip.localCurrency}
                          homeCurrency={trip.homeCurrency}
                          fxRateToHome={trip.fxRateToHome}
                          showHomeCurrency={showHomeCurrency}
                          dayIsRainy={activeDay.weather?.isRainy}
                          isHighlighted={hoveredStopId === stop.id || selectedStopId === stop.id}
                          readOnly={readOnly}
                          onHover={setHoveredStopId}
                          onSelect={(id) => {
                            const found = activeDay.stops.find((s) => s.id === id);
                            if (found) inspectStop(found);
                          }}
                          onDelete={handleDeleteStop}
                          onUpdate={handleUpdateStop}
                          onMoveToDay={handleMoveStopToDay}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>

                {/* Bottom quick companion strip */}
                {!readOnly && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-brand/25 bg-brand-soft p-4">
                    <div>
                      <p className="text-[13.5px] font-semibold text-ink">
                        Want to shift Day {activeDay.dayIndex}?
                      </p>
                      <p className="text-[12px] text-ink-secondary">
                        Move any stop to tomorrow, push timings later, or swap for indoor sights.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {trip.bonusPicks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRailTab("bonus")}
                          className="inline-flex items-center gap-1.5 rounded-[9px] border border-saffron/40 bg-saffron-soft px-3 py-2 text-[12.5px] font-semibold text-amber-950 hover:bg-amber-100 transition"
                        >
                          <Coffee className="h-3.5 w-3.5 text-saffron-deep" />
                          Cafes ({trip.bonusPicks.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCopilotOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-[9px] bg-brand px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-brand-hover transition"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Ask Companion
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Dedicated Bonus Cafes & Food Tab — secondary, vibrant, never clutters main plan! */}
          {railTab === "bonus" && (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 calm-scroll animate-sheet-rise">
              <div className="mb-6 border-b border-border pb-4">
                <h2 className="font-display text-[28px] font-semibold text-ink">
                  Famous cafes, dishes &amp; hidden gems
                </h2>
                <p className="mt-1 text-[13.5px] text-ink-secondary">
                  Kept separate so your main itinerary stays focused on real sights and adventures.
                  Tap <strong>+ Day {activeDay?.dayIndex ?? 1}</strong> to slot one in anytime.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {trip.bonusPicks.map((pick) => {
                  const alreadyAdded = usedNames.has(pick.name.toLowerCase());
                  const kindStyle =
                    pick.kind === "cafe"
                      ? "bg-saffron-soft text-saffron-deep"
                      : pick.kind === "dish"
                      ? "bg-accent-soft text-accent"
                      : "bg-nature-soft text-nature";
                  return (
                    <article
                      key={pick.id}
                      onClick={() => inspectBonus(pick)}
                      className="cursor-pointer flex flex-col justify-between rounded-[16px] border border-border bg-surface p-4 shadow-[0_2px_10px_-6px_rgba(23,20,18,0.1)] hover:border-brand/60 hover:shadow-[0_10px_24px_-12px_rgba(23,20,18,0.16)] transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                              kindStyle
                            )}
                          >
                            {pick.kind === "cafe" ? (
                              <Coffee className="h-3 w-3" />
                            ) : (
                              <Utensils className="h-3 w-3" />
                            )}
                            {pick.kind.replace("_", " ")}
                          </span>
                          <span className="font-mono text-[12px] font-semibold tabular-nums text-ink">
                            {pick.estCostLocal === 0 ? "Free" : fmt(pick.estCostLocal)}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-[17.5px] font-semibold text-ink">
                          {pick.name}
                        </h3>
                        {pick.area && (
                          <p className="text-[11.5px] text-ink-muted">{pick.area}</p>
                        )}
                        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
                          {pick.description}
                        </p>
                        {pick.mustTry && (
                          <p className="mt-2 rounded-[8px] bg-canvas px-2.5 py-1.5 text-[12px] text-ink">
                            <strong className="font-semibold text-accent">Must try:</strong>{" "}
                            {pick.mustTry}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            inspectBonus(pick);
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-[9px] border border-border bg-canvas px-3 py-2 text-[12px] font-semibold text-ink-secondary hover:border-brand hover:text-brand transition"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Photos &amp; Map
                        </button>
                        {!readOnly && activeDay && (
                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddBonusPick(pick);
                            }}
                            className={cn(
                              "flex-1 rounded-[9px] py-2 text-[12.5px] font-semibold transition",
                              alreadyAdded
                                ? "border border-border bg-surface-subtle text-ink-muted"
                                : "bg-brand text-white hover:bg-brand-hover"
                            )}
                          >
                            {alreadyAdded
                              ? "Added"
                              : `+ Day ${activeDay.dayIndex}`}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {railTab === "budget" && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6 calm-scroll">
              {trip.budgetSheet && (
                <div className="rounded-[14px] border border-border-strong bg-surface p-6">
                  <p className="text-[13px] font-medium text-ink-secondary">
                    Total estimated budget per person
                  </p>
                  <p className="mt-1 font-mono text-[30px] font-bold tabular-nums text-ink">
                    {formatCurrency(trip.budgetSheet.totalMin, trip.localCurrency)} –{" "}
                    {formatCurrency(trip.budgetSheet.totalMax, trip.localCurrency)}
                  </p>
                  <div className="mt-4 divide-y divide-border/70">
                    {trip.budgetSheet.items.map((item) => (
                      <div key={item.label} className="flex items-baseline justify-between py-2 text-[13.5px]">
                        <span className="text-ink-secondary">{item.label}</span>
                        <span className="font-mono font-semibold tabular-nums text-ink">
                          {formatCurrency(item.min, trip.localCurrency)}–
                          {formatCurrency(item.max, trip.localCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {trip.budgetSheet.notes.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-border/70 pt-3 text-[12px] text-ink-secondary">
                      {trip.budgetSheet.notes.map((n) => (
                        <li key={n}>• {n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="rounded-[18px] border border-border bg-surface p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">
                      Activities &amp; entry estimate
                    </p>
                    <p className="mt-1 font-mono text-[32px] font-bold tabular-nums text-ink">
                      {fmt(totalPlannedLocal)}
                    </p>
                  </div>
                  <span className="rounded-full bg-brand-soft px-3 py-1 font-mono text-[12px] font-semibold tabular-nums text-brand">
                    Target {fmt(totalBudgetLocal)}
                  </span>
                </div>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      totalPlannedLocal > totalBudgetLocal ? "bg-accent" : "bg-brand"
                    )}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                <p className="mt-2.5 text-[12.5px] text-ink-muted">
                  Per-person estimate excluding hotel room &amp; long-distance flights/trains.
                </p>
              </div>

              <div className="rounded-[18px] border border-border bg-surface p-6">
                <h3 className="mb-3 text-[14px] font-semibold text-ink">Spend by category</h3>
                <div className="divide-y divide-border/70">
                  {Object.entries(categoryTotals)
                    .filter(([, amt]) => amt > 0)
                    .map(([cat, amt]) => (
                      <div key={cat} className="flex items-center justify-between py-2.5 text-[14px]">
                        <span className="capitalize text-ink-secondary">{cat}</span>
                        <span className="font-mono font-semibold tabular-nums text-ink">
                          {fmt(amt)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {railTab === "prep" && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6 calm-scroll">
              {trip.stayBase && (
                <div className="space-y-2.5 rounded-[14px] border border-border bg-surface p-6">
                  <p className="text-[12.5px] font-semibold text-brand">
                    Active departure base
                  </p>
                  <h3 className="font-display text-[22px] font-semibold text-ink">
                    {trip.stayBase.name}
                  </h3>
                  <p className="text-[14px] leading-relaxed text-ink-secondary">
                    {trip.stayBase.vibe}
                  </p>
                  <div className="space-y-1.5 border-t border-border/70 pt-3 text-[13px] text-ink-secondary">
                    <p><strong className="font-semibold text-ink">Approx. stay:</strong> {trip.stayBase.priceBand}</p>
                    <p><strong className="font-semibold text-ink">Safety:</strong> {trip.stayBase.safetyNote}</p>
                    <p><strong className="font-semibold text-ink">Transit:</strong> {trip.stayBase.transitNote}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => inspectStay(trip.stayBase!)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-[9px] border border-brand/40 bg-brand-soft px-3.5 py-2 text-[12.5px] font-semibold text-brand hover:bg-brand hover:text-white transition"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    View area photos &amp; Google Map
                  </button>
                </div>
              )}

              {!readOnly && trip.stayOptions && trip.stayOptions.length > 1 && (
                <div className="space-y-2.5 rounded-[18px] border border-border bg-surface p-5">
                  <p className="text-[13px] font-semibold text-ink">Switch stay area</p>
                  {trip.stayOptions.map((opt) => {
                    const active = opt.name === trip.stayBase?.name;
                    return (
                      <button
                        key={opt.name}
                        type="button"
                        onClick={() => handleSwitchStayBase(opt)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5 text-left text-[13px] transition",
                          active
                            ? "border-brand bg-brand-soft font-semibold text-brand"
                            : "border-border bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink"
                        )}
                      >
                        <span className="truncate">{opt.name}</span>
                        <span className="shrink-0 font-mono text-[11.5px]">{opt.priceBand}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-[18px] border border-border bg-surface p-6">
                <h3 className="mb-3 text-[14px] font-semibold text-ink">Packing &amp; prep</h3>
                <ul className="space-y-2">
                  {trip.checklist.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => handleToggleCheck(item.id)}
                        className="flex w-full items-start gap-2.5 rounded-[8px] px-2 py-1.5 text-left hover:bg-surface-subtle transition"
                      >
                        {item.checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                        )}
                        <span
                          className={cn(
                            "text-[14px] leading-snug",
                            item.checked ? "text-ink-muted line-through" : "text-ink"
                          )}
                        >
                          {item.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* On-demand Place Photos + Embedded Google Map Drawer */}
      <PlaceDetailDrawer
        place={inspectedPlace}
        destinationName={trip.destinationName}
        localCurrency={trip.localCurrency}
        stayBaseName={trip.stayBase?.name}
        activeDayIndex={activeDay?.dayIndex}
        onClose={() => setInspectedPlace(null)}
        onAddBonusToDay={
          !readOnly
            ? (pickId) => {
                const found = trip.bonusPicks.find((b) => b.id === pickId);
                if (found) handleAddBonusPick(found);
              }
            : undefined
        }
      />

      {/* Transient toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white shadow-xl">
          <span>{toast}</span>
          {!readOnly && undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              className="font-semibold text-amber-300 underline underline-offset-2"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {!readOnly && activeDay && (
        <>
          <CopilotDrawer
            open={copilotOpen}
            trip={trip}
            dayIndex={activeDay.dayIndex}
            onClose={() => setCopilotOpen(false)}
            onApply={handleApplyCopilot}
          />
          <AddStopModal
            open={addOpen}
            nearLat={trip.lat}
            nearLng={trip.lng}
            defaultStartTime={defaultNextTime}
            onClose={() => setAddOpen(false)}
            onAdd={handleAddStop}
          />
        </>
      )}
    </div>
  );
}
