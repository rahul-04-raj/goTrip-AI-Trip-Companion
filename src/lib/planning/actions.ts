import { estimateTransitLeg } from "@/lib/providers/routing";
import { addMinutesToHHMM, makeId } from "@/lib/utils";
import type {
  CompanionAction,
  DayDiff,
  PlaceCandidate,
  Trip,
  TripDay,
  TripStop,
} from "@/types/trip";

function parseHHMM(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function recalcDayLegs(day: TripDay, stayLat?: number, stayLng?: number): TripDay {
  const stops = day.stops.map((s) => ({ ...s }));
  let stayAnchorLeg = day.stayAnchorLeg;
  if (stops.length > 0 && stayLat !== undefined && stayLng !== undefined) {
    stayAnchorLeg = estimateTransitLeg(stayLat, stayLng, stops[0].lat, stops[0].lng);
  }
  for (let i = 0; i < stops.length; i += 1) {
    if (i === 0) {
      stops[i].transitFromPrev = undefined;
    } else {
      stops[i].transitFromPrev = estimateTransitLeg(
        stops[i - 1].lat,
        stops[i - 1].lng,
        stops[i].lat,
        stops[i].lng
      );
    }
  }
  return { ...day, stayAnchorLeg, stops };
}

function slotDefaultTime(slot?: "morning" | "afternoon" | "evening"): string {
  if (slot === "morning") return "09:30";
  if (slot === "evening") return "18:00";
  return "14:30";
}

function detectOverlaps(days: TripDay[]): string[] {
  const warnings: string[] = [];
  for (const d of days) {
    const sorted = [...d.stops].sort((a, b) => parseHHMM(a.startTime) - parseHHMM(b.startTime));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const prevEnd = parseHHMM(prev.startTime) + prev.durationMins;
      const currStart = parseHHMM(curr.startTime);
      if (prevEnd > currStart) {
        warnings.push(
          `Day ${d.dayIndex}: "${prev.name}" overlaps "${curr.name}" — drag or shift times to smooth.`
        );
      }
    }
    if (d.stops.length > 6) {
      warnings.push(`Day ${d.dayIndex} has ${d.stops.length} stops — consider moving one to another day.`);
    }
  }
  return warnings;
}

export interface AppliedActionsResult {
  nextTrip: Trip;
  diffs: DayDiff[];
  budgetDelta?: { before: number; after: number };
  updatedDailyBudget?: number;
  warnings: string[];
}

export function applyCompanionActions(
  trip: Trip,
  actions: CompanionAction[],
  candidateMap: Map<string, PlaceCandidate> = new Map()
): AppliedActionsResult {
  const beforeByDay = new Map<number, TripStop[]>(
    trip.days.map((d) => [d.dayIndex, d.stops.map((s) => ({ ...s }))])
  );
  const touchedDays = new Set<number>();
  const workingDays: TripDay[] = trip.days.map((d) => ({
    ...d,
    stops: d.stops.map((s) => ({ ...s })),
  }));
  let nextDailyBudget = trip.dailyBudgetLocal;

  const findDay = (idx: number) => workingDays.find((d) => d.dayIndex === idx);

  for (const action of actions) {
    switch (action.type) {
      case "move_stop": {
        const from = findDay(action.fromDay);
        const to = findDay(action.toDay);
        if (!from || !to) break;
        const idx = from.stops.findIndex((s) => s.id === action.stopId);
        if (idx === -1) break;
        const [moved] = from.stops.splice(idx, 1);
        const desiredTime = action.targetTime || slotDefaultTime(action.insertPosition);
        const updated: TripStop = { ...moved, startTime: desiredTime };
        to.stops.push(updated);
        to.stops.sort((a, b) => parseHHMM(a.startTime) - parseHHMM(b.startTime));
        touchedDays.add(from.dayIndex);
        touchedDays.add(to.dayIndex);
        break;
      }

      case "swap_stops": {
        const dayA = findDay(action.dayA);
        const dayB = findDay(action.dayB);
        if (!dayA || !dayB) break;
        const iA = dayA.stops.findIndex((s) => s.id === action.stopIdA);
        const iB = dayB.stops.findIndex((s) => s.id === action.stopIdB);
        if (iA === -1 || iB === -1) break;
        const timeA = dayA.stops[iA].startTime;
        const timeB = dayB.stops[iB].startTime;
        const stopA = { ...dayA.stops[iA], startTime: timeB };
        const stopB = { ...dayB.stops[iB], startTime: timeA };
        dayA.stops[iA] = stopB;
        dayB.stops[iB] = stopA;
        touchedDays.add(dayA.dayIndex);
        touchedDays.add(dayB.dayIndex);
        break;
      }

      case "swap_days": {
        const dayA = findDay(action.dayA);
        const dayB = findDay(action.dayB);
        if (!dayA || !dayB || dayA.dayIndex === dayB.dayIndex) break;
        const tmpStops = dayA.stops;
        const tmpTheme = dayA.themeTitle;
        dayA.stops = dayB.stops;
        dayA.themeTitle = dayB.themeTitle;
        dayB.stops = tmpStops;
        dayB.themeTitle = tmpTheme;
        touchedDays.add(dayA.dayIndex);
        touchedDays.add(dayB.dayIndex);
        break;
      }

      case "shift_day_times": {
        const d = findDay(action.dayIndex);
        if (!d) break;
        d.stops = d.stops.map((s) => ({
          ...s,
          startTime: addMinutesToHHMM(s.startTime, action.deltaMins),
        }));
        touchedDays.add(d.dayIndex);
        break;
      }

      case "replace_stop": {
        const d = findDay(action.dayIndex);
        if (!d) break;
        const idx = d.stops.findIndex((s) => s.id === action.stopId);
        if (idx === -1) break;
        const old = d.stops[idx];
        const cand = action.candidateId ? candidateMap.get(action.candidateId) : undefined;
        d.stops[idx] = {
          ...old,
          placeId: cand?.id ?? old.placeId,
          name: cand?.name ?? action.name ?? old.name,
          category: cand?.category ?? action.category ?? old.category,
          lat: cand?.lat ?? old.lat,
          lng: cand?.lng ?? old.lng,
          address: cand?.address ?? old.address,
          sourceUrl: cand?.sourceUrl ?? old.sourceUrl,
          verificationStatus: cand ? "verified" : old.verificationStatus,
          indoor: cand?.indoor ?? action.indoor ?? old.indoor,
          notes: action.notes ?? old.notes,
          estCostLocal:
            action.estCostLocal !== undefined ? Math.round(action.estCostLocal) : old.estCostLocal,
        };
        touchedDays.add(d.dayIndex);
        break;
      }

      case "add_bonus_pick": {
        const d = findDay(action.dayIndex);
        const pick = trip.bonusPicks.find((p) => p.id === action.pickId);
        if (!d || !pick) break;
        const startTime =
          action.targetTime ||
          (d.stops.length > 0
            ? addMinutesToHHMM(
                d.stops[d.stops.length - 1].startTime,
                d.stops[d.stops.length - 1].durationMins + 20
              )
            : "15:30");
        d.stops.push({
          id: makeId("stp"),
          placeId: pick.id,
          verificationStatus: pick.verificationStatus,
          category: pick.kind === "cafe" || pick.kind === "dish" ? "food" : pick.kind === "viewpoint" ? "nature" : "sight",
          name: pick.name,
          area: pick.area,
          lat: pick.lat,
          lng: pick.lng,
          startTime,
          durationMins: pick.kind === "cafe" ? 60 : 75,
          estCostLocal: pick.estCostLocal,
          highlight: pick.description,
          proTip: pick.mustTry ? `Must try: ${pick.mustTry}` : undefined,
          notes: pick.description,
          indoor: pick.indoor,
          sourceUrl: pick.sourceUrl,
        });
        d.stops.sort((a, b) => parseHHMM(a.startTime) - parseHHMM(b.startTime));
        touchedDays.add(d.dayIndex);
        break;
      }

      case "add_stop": {
        const d = findDay(action.dayIndex);
        const cand = candidateMap.get(action.candidateId);
        if (!d || !cand) break;
        const startTime =
          action.targetTime ||
          (d.stops.length > 0
            ? addMinutesToHHMM(
                d.stops[d.stops.length - 1].startTime,
                d.stops[d.stops.length - 1].durationMins + 20
              )
            : "16:00");
        d.stops.push({
          id: makeId("stp"),
          placeId: cand.id,
          verificationStatus: "verified",
          category: cand.category,
          name: cand.name,
          lat: cand.lat,
          lng: cand.lng,
          address: cand.address,
          startTime,
          durationMins: cand.category === "food" ? 75 : 90,
          estCostLocal: action.estCostLocal !== undefined ? Math.round(action.estCostLocal) : 0,
          notes: action.notes ?? "Added from nearby OpenStreetMap places.",
          indoor: cand.indoor ?? cand.category === "food",
          sourceUrl: cand.sourceUrl,
        });
        d.stops.sort((a, b) => parseHHMM(a.startTime) - parseHHMM(b.startTime));
        touchedDays.add(d.dayIndex);
        break;
      }

      case "remove_stop": {
        const d = findDay(action.dayIndex);
        if (!d) break;
        const beforeLen = d.stops.length;
        d.stops = d.stops.filter((s) => s.id !== action.stopId);
        if (d.stops.length !== beforeLen) touchedDays.add(d.dayIndex);
        break;
      }

      case "update_budget": {
        nextDailyBudget = Math.max(10, Math.round(action.dailyBudgetLocal));
        break;
      }
    }
  }

  const stayLat = trip.stayBase?.lat;
  const stayLng = trip.stayBase?.lng;
  const recalculatedDays = workingDays.map((d) =>
    touchedDays.has(d.dayIndex) ? recalcDayLegs(d, stayLat, stayLng) : d
  );

  const diffs: DayDiff[] = Array.from(touchedDays)
    .sort((a, b) => a - b)
    .map((dayIndex) => ({
      dayIndex,
      beforeStops: beforeByDay.get(dayIndex) ?? [],
      afterStops: recalculatedDays.find((d) => d.dayIndex === dayIndex)?.stops ?? [],
    }));

  const beforeCost = trip.days.reduce(
    (sum, d) => sum + d.stops.reduce((ds, s) => ds + s.estCostLocal, 0),
    0
  );
  const afterCost = recalculatedDays.reduce(
    (sum, d) => sum + d.stops.reduce((ds, s) => ds + s.estCostLocal, 0),
    0
  );

  return {
    nextTrip: {
      ...trip,
      dailyBudgetLocal: nextDailyBudget,
      days: recalculatedDays,
      updatedAt: new Date().toISOString(),
    },
    diffs,
    budgetDelta: beforeCost !== afterCost ? { before: beforeCost, after: afterCost } : undefined,
    updatedDailyBudget:
      nextDailyBudget !== trip.dailyBudgetLocal ? nextDailyBudget : undefined,
    warnings: detectOverlaps(recalculatedDays.filter((d) => touchedDays.has(d.dayIndex))),
  };
}
