import { z } from "zod";
import { callStructuredLlm } from "@/lib/ai/router";
import { fetchHotelsAndCafes } from "@/lib/providers/places";
import { deriveBudgetFromTotal, guessCurrencyFromCountry, haversineKm, makeId } from "@/lib/utils";
import type { PlaceCandidate, StayBase, StaySuggestRequest } from "@/types/trip";

const optStr = () => z.string().nullish().transform((v) => v ?? undefined);

const StaySuggestionLlmSchema = z.object({
  areas: z
    .array(
      z.object({
        name: z.string(),
        tagline: optStr(),
        vibe: z.string(),
        bestFor: optStr(),
        pros: z.array(z.string()).min(1).max(4),
        cons: z.array(z.string()).min(1).max(3),
        scores: z
          .object({
            walkability: z.coerce.number().int().min(1).max(5),
            buzz: z.coerce.number().int().min(1).max(5),
            calm: z.coerce.number().int().min(1).max(5),
            value: z.coerce.number().int().min(1).max(5),
          })
          .nullish(),
        safetyNote: z.string(),
        transitNote: z.string(),
        priceBand: z.string(),
        highlights: z.array(z.string()).max(4),
        nearbyCafes: z.array(z.string()).max(4).nullish(),
        anchorHotelIds: z.array(z.string()).max(4).nullish(),
        recommendedHotels: z
          .array(
            z.object({
              name: z.string(),
              pricePerNight: z.string(),
              kind: z.enum(["hostel", "guesthouse", "hotel", "boutique"]).nullish().transform((v) => v ?? "hotel"),
              note: optStr(),
            })
          )
          .max(4)
          .nullish(),
      })
    )
    .min(2)
    .max(4),
});

function defaultPriceRange(currency: string, tier: StaySuggestRequest["budgetTier"]): string {
  const ranges: Record<StaySuggestRequest["budgetTier"], [number, number]> = {
    backpacker: [18, 45],
    midrange: [55, 115],
    comfort: [130, 280],
  };
  const approx: Record<string, number> = {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    INR: 84,
    JPY: 150,
    AUD: 1.52,
    CAD: 1.38,
    SGD: 1.34,
    THB: 35,
  };
  const mult = approx[currency] ?? 1;
  const [lo, hi] = ranges[tier];
  const rLo = Math.round((lo * mult) / 50) * 50 || Math.round(lo * mult);
  const rHi = Math.round((hi * mult) / 50) * 50 || Math.round(hi * mult);
  return `${currency} ${rLo.toLocaleString()} – ${rHi.toLocaleString()} / night`;
}

function clusterHotels(
  hotels: PlaceCandidate[],
  centerLat: number,
  centerLng: number
): Array<{ label: string; lat: number; lng: number; hotels: PlaceCandidate[] }> {
  if (hotels.length === 0) return [];

  const buckets: Record<string, PlaceCandidate[]> = {
    central: [],
    north: [],
    south: [],
    outskirts: [],
  };

  for (const h of hotels) {
    const dist = haversineKm(centerLat, centerLng, h.lat, h.lng);
    if (dist <= 1.2) buckets.central.push(h);
    else if (dist >= 3.0) buckets.outskirts.push(h);
    else if (h.lat >= centerLat) buckets.north.push(h);
    else buckets.south.push(h);
  }

  return Object.entries(buckets)
    .filter(([, list]) => list.length > 0)
    .slice(0, 4)
    .map(([label, list]) => ({
      label,
      lat: list.reduce((s, x) => s + x.lat, 0) / list.length,
      lng: list.reduce((s, x) => s + x.lng, 0) / list.length,
      hotels: list.slice(0, 4),
    }));
}

export async function suggestStayBases(input: StaySuggestRequest): Promise<StayBase[]> {
  const localCurrency = (
    input.localCurrency || guessCurrencyFromCountry(input.countryCode)
  ).toUpperCase();
  const { hotels, cafes } = await fetchHotelsAndCafes(input.lat, input.lng, 9000);
  const hotelById = new Map(hotels.map((h) => [h.id, h]));

  const derived = input.totalBudgetPerPerson
    ? deriveBudgetFromTotal(input.totalBudgetPerPerson, input.daysCount)
    : null;
  const budgetNote = derived
    ? `Total trip budget per person: ${localCurrency} ${input.totalBudgetPerPerson!.toLocaleString("en-IN")} for ${input.daysCount} days / ${derived.nights} nights (target room cost ONLY: ~${localCurrency} ${derived.nightlyStayMin.toLocaleString("en-IN")}–${derived.nightlyStayMax.toLocaleString("en-IN")} / night; ±15% variation is fine).`
    : `Budget tier: "${input.budgetTier}"`;

  const systemPrompt = `You are a sharp, experienced Indian travel insider helping a traveler pick WHICH area/locality to stay in before planning their days.
Return ONLY strict JSON.
Rules:
1. Suggest 3 genuinely distinct neighborhoods/areas (e.g. for Shimla: Mall Road/Ridge vs Chotta Shimla vs Mashobra; for Rishikesh: Tapovan vs Laxman Jhula vs Shivpuri).
2. Be brutally honest about trade-offs: hotel price vs walkability, traffic/parking, steep climbs, evening buzz vs quiet.
3. "priceBand" MUST show the approximate HOTEL/HOSTEL ROOM PRICE ONLY per night in ${localCurrency} (never total trip cost!), e.g. "₹1,200 – ₹2,000 / night".
4. Inside "recommendedHotels", list 2–3 REAL hotels, hostels, or guesthouses located in that area that fit the user's budget (±15% acceptable), each with "name", "pricePerNight" (room only), "kind" ("hostel"|"guesthouse"|"hotel"|"boutique"), and a short honest "note". Prefer real names from the provided OSM hotels list when suitable.
5. Include visual "scores" (1-5 ints):
   - "walkability": 1=needs cab everywhere, 5=walk everywhere
   - "buzz": 1=sleepy/quiet, 5=lively markets & evening life
   - "calm": 1=noisy/crowded, 5=very peaceful & scenic
   - "value": COST level (1=cheapest/budget, 3=mid-priced, 5=costliest/expensive!)
6. In "nearbyCafes", list 2–3 famous local cafes or bakeries near that area (as bonus info). No emojis, no generic fluff.`;

  const compactHotels = hotels.slice(0, 24).map((h) => ({
    id: h.id,
    name: h.name,
    lat: Number(h.lat.toFixed(4)),
    lng: Number(h.lng.toFixed(4)),
  }));
  const compactCafes = cafes.slice(0, 14).map((c) => c.name);

  const userPrompt = `Destination: ${input.destinationName}
Center: ${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}
Trip: ${input.daysCount} days, ${input.travelers} travelers
${budgetNote}
Interests: ${input.interests.join(", ")}
Currency: ${localCurrency}
Real hotels found nearby: ${JSON.stringify(compactHotels)}
Real cafes found nearby: ${JSON.stringify(compactCafes)}

Return JSON:
{
  "areas": [
    {
      "name": "Specific neighborhood or road name",
      "tagline": "3-4 word punchy label (e.g. Lively walkable hub)",
      "vibe": "One-line atmosphere",
      "bestFor": "Who should pick this area",
      "pros": ["...", "..."],
      "cons": ["...", "..."],
      "scores": { "walkability": 5, "buzz": 5, "calm": 2, "value": 4 },
      "safetyNote": "Honest safety tip",
      "transitNote": "How easy it is to reach main sights",
      "priceBand": "₹1,200 – ₹2,000 / night",
      "highlights": ["...", "..."],
      "nearbyCafes": ["...", "..."],
      "anchorHotelIds": ["id1", "id2"],
      "recommendedHotels": [
        { "name": "Real hotel or hostel name", "pricePerNight": "₹1,200 – ₹1,600 / night", "kind": "hostel", "note": "Clean dorms, 5 min walk to ghats" }
      ]
    }
  ]
}`;

  const llm = await callStructuredLlm(systemPrompt, userPrompt, (raw) => {
    const parsed = StaySuggestionLlmSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  });

  if (llm) {
    const clusters = clusterHotels(hotels, input.lat, input.lng);
    return llm.data.areas.map((area, idx) => {
      const matchedHotels = (area.anchorHotelIds ?? [])
        .map((id) => hotelById.get(id))
        .filter((x): x is PlaceCandidate => Boolean(x));

      const fallbackCluster = clusters[idx % Math.max(1, clusters.length)];
      const chosenHotels = matchedHotels.length > 0 ? matchedHotels : fallbackCluster?.hotels ?? [];
      const lat =
        chosenHotels.length > 0
          ? chosenHotels.reduce((s, h) => s + h.lat, 0) / chosenHotels.length
          : fallbackCluster?.lat ?? input.lat + (idx - 1) * 0.012;
      const lng =
        chosenHotels.length > 0
          ? chosenHotels.reduce((s, h) => s + h.lng, 0) / chosenHotels.length
          : fallbackCluster?.lng ?? input.lng + (idx % 2 === 0 ? 0.01 : -0.01);

      return {
        id: makeId("stay"),
        name: area.name,
        tagline: area.tagline,
        vibe: area.vibe,
        bestFor: area.bestFor,
        pros: area.pros,
        cons: area.cons,
        scores: area.scores ?? { walkability: 3, buzz: 3, calm: 3, value: 3 },
        safetyNote: area.safetyNote,
        transitNote: area.transitNote,
        priceBand: area.priceBand,
        lat,
        lng,
        highlights: area.highlights,
        nearbyHotels:
          area.recommendedHotels && area.recommendedHotels.length > 0
            ? area.recommendedHotels.map((rh, hIdx) => {
                const STOP_WORDS = new Set([
                  "hotel", "the", "resort", "lodge", "villa", "guest", "house",
                  "guesthouse", "hostel", "inn", "palace", "cottage", "stay", "new",
                ]);
                const targetTokens = rh.name
                  .toLowerCase()
                  .replace(/[^a-z0-9\s]/g, " ")
                  .split(/\s+/)
                  .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
                const matchOsm =
                  targetTokens.length > 0
                    ? chosenHotels.find((h) => {
                        const hName = h.name.toLowerCase();
                        return targetTokens.some((tok) => hName.includes(tok));
                      })
                    : undefined;
                return {
                  id: `rec-${idx}-${hIdx}`,
                  name: rh.name,
                  lat: matchOsm?.lat ?? lat,
                  lng: matchOsm?.lng ?? lng,
                  address: matchOsm?.address ?? area.name,
                  pricePerNight: rh.pricePerNight,
                  kind: rh.kind ?? "hotel",
                  note: rh.note,
                  sourceUrl: matchOsm?.sourceUrl,
                };
              })
            : chosenHotels.slice(0, 3).map((h) => ({
                id: h.id,
                name: h.name,
                lat: h.lat,
                lng: h.lng,
                address: h.address,
                pricePerNight: area.priceBand,
                kind: "hotel" as const,
                sourceUrl: h.sourceUrl,
              })),
        nearbyCafes:
          area.nearbyCafes && area.nearbyCafes.length > 0
            ? area.nearbyCafes
            : cafes
                .slice()
                .sort((a, b) => haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng))
                .slice(0, 3)
                .map((c) => c.name),
        source: llm.source,
      };
    });
  }

  // Grounded heuristic fallback when no LLM API key is active
  const city = input.destinationName.split(",")[0];
  const clusters = clusterHotels(hotels, input.lat, input.lng);
  if (clusters.length === 0) {
    return [
      {
        id: makeId("stay"),
        name: `${city} Central Quarter`,
        vibe: "Walkable hub close to markets, dining, and main transit",
        bestFor: "First-time visitors wanting easy evening access",
        pros: ["Walkable to core sights", "Plenty of restaurants and cafes"],
        cons: ["Typically pricier rooms", "Livelier / busier streets at night"],
        safetyNote: "Stick to well-lit main streets after dark.",
        transitNote: "Direct walking and local transit access.",
        priceBand: defaultPriceRange(localCurrency, input.budgetTier),
        lat: input.lat,
        lng: input.lng,
        highlights: ["Markets", "Transit hub", "Cafes"],
        nearbyHotels: [],
        nearbyCafes: cafes.slice(0, 3).map((c) => c.name),
        source: "grounded_heuristic",
      },
      {
        id: makeId("stay"),
        name: `${city} Quiet Edge`,
        vibe: "Calmer residential pocket a short ride from the center",
        bestFor: "Travelers prioritizing sleep and better value",
        pros: ["Better price per night", "Quieter evenings and local pace"],
        cons: ["Short cab/transit ride to main hub", "Fewer late-night spots"],
        safetyNote: "Calm neighborhood vibe; verify last transit times.",
        transitNote: "10–20 min ride to city center.",
        priceBand: defaultPriceRange(localCurrency, "backpacker"),
        lat: input.lat + 0.015,
        lng: input.lng - 0.012,
        highlights: ["Calm streets", "Value stays", "Local bakeries"],
        nearbyHotels: [],
        nearbyCafes: cafes.slice(3, 6).map((c) => c.name),
        source: "grounded_heuristic",
      },
    ];
  }

  const metaByLabel: Record<
    string,
    { title: string; vibe: string; bestFor: string; pros: string[]; cons: string[]; transit: string }
  > = {
    central: {
      title: `${city} Center`,
      vibe: "Closest to markets, cafés, and core sights",
      bestFor: "First-time visitors who want to walk everywhere",
      pros: ["Walkable to main attractions and dining", "Easy evening strolls & active vibe"],
      cons: ["Usually higher room rates", "Busier roads and crowd noise"],
      transit: "Most major sights within 5–15 min walk.",
    },
    north: {
      title: `North ${city}`,
      vibe: "Balanced neighborhood just outside the core rush",
      bestFor: "Mid-range travelers mixing calm nights with access",
      pros: ["Calmer than dead-center", "Often better room sizes for the price"],
      cons: ["10–15 min walk or short ride to center", "Fewer late-night eateries"],
      transit: "Quick local cab or bus into the center.",
    },
    south: {
      title: `South ${city}`,
      vibe: "Local dining streets and relaxed pace",
      bestFor: "Food-focused stays and longer multi-day trips",
      pros: ["Strong local restaurant scene", "Less touristy pricing"],
      cons: ["10–20 min transfer to main hub", "Fewer English-first front desks"],
      transit: "Well connected via main arterial roads.",
    },
    outskirts: {
      title: `${city} Scenic Outskirts`,
      vibe: "Quiet retreat atmosphere with open views",
      bestFor: "Slow trips, couples, and travelers skipping city bustle",
      pros: ["Peaceful mornings and scenic stays", "Often strong value boutique hotels"],
      cons: ["20–35 min cab each way to center", "Plan evening returns ahead"],
      transit: "Cab or private car recommended.",
    },
  };

  return clusters.map((cluster) => {
    const m = metaByLabel[cluster.label] ?? metaByLabel.central;
    const nearbyCafes = cafes
      .slice()
      .sort(
        (a, b) =>
          haversineKm(cluster.lat, cluster.lng, a.lat, a.lng) -
          haversineKm(cluster.lat, cluster.lng, b.lat, b.lng)
      )
      .slice(0, 3)
      .map((c) => c.name);
    return {
      id: makeId("stay"),
      name: m.title,
      vibe: m.vibe,
      bestFor: m.bestFor,
      pros: m.pros,
      cons: m.cons,
      safetyNote: "Clustered from real OpenStreetMap stays — check recent guest reviews.",
      transitNote: m.transit,
      priceBand: defaultPriceRange(
        localCurrency,
        cluster.label === "central" ? input.budgetTier : "backpacker"
      ),
      lat: cluster.lat,
      lng: cluster.lng,
      highlights: [
        `${cluster.hotels.length}+ mapped stays`,
        cluster.label === "central" ? "Walkable" : "Quieter",
        nearbyCafes.length > 0 ? "Cafes nearby" : "Local area",
      ],
      nearbyHotels: cluster.hotels.slice(0, 3).map((h) => ({
        id: h.id,
        name: h.name,
        lat: h.lat,
        lng: h.lng,
        address: h.address,
        sourceUrl: h.sourceUrl,
      })),
      nearbyCafes,
      source: "grounded_heuristic",
    };
  });
}
