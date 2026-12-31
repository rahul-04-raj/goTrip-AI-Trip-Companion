import { withCache } from "@/lib/cache";
import type { PlaceCandidate, StopCategory } from "@/types/trip";

const USER_AGENT = `goTrip/1.0 (${process.env.OSM_CONTACT_EMAIL || "hello@gotrip.app"})`;

function classifyGeoapifyCategories(categories: string[] = []): {
  category: StopCategory;
  indoor: boolean;
} {
  const joined = categories.join(" ").toLowerCase();
  if (joined.includes("catering") || joined.includes("restaurant") || joined.includes("cafe")) {
    return { category: "food", indoor: true };
  }
  if (joined.includes("accommodation") || joined.includes("hotel")) {
    return { category: "stay", indoor: true };
  }
  if (joined.includes("museum") || joined.includes("gallery") || joined.includes("entertainment.cinema")) {
    return { category: "activity", indoor: true };
  }
  if (joined.includes("natural") || joined.includes("park") || joined.includes("viewpoint")) {
    return { category: "sight", indoor: false };
  }
  return { category: "sight", indoor: false };
}

export async function fetchPlaceCandidates(
  lat: number,
  lng: number,
  radiusMeters = 22000,
  limit = 60
): Promise<PlaceCandidate[]> {
  const key = `places-v2:${lat.toFixed(2)}:${lng.toFixed(2)}:${radiusMeters}`;
  return withCache(key, 60 * 60 * 24 * 7, async () => {
    const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();
    if (geoapifyKey) {
      try {
        const url = new URL("https://api.geoapify.com/v2/places");
        url.searchParams.set(
          "categories",
          "tourism.sights,tourism.attraction,entertainment.museum,natural,leisure.park,heritage,religion.place_of_worship"
        );
        url.searchParams.set("filter", `circle:${lng},${lat},${radiusMeters}`);
        url.searchParams.set("limit", String(limit));
        url.searchParams.set("apiKey", geoapifyKey);
        const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
        if (res.ok) {
          const data = (await res.json()) as {
            features?: Array<{
              properties: {
                place_id?: string;
                name?: string;
                categories?: string[];
                formatted?: string;
                website?: string;
                lat: number;
                lon: number;
              };
            }>;
          };
          const out: PlaceCandidate[] = [];
          const seen = new Set<string>();
          for (const feat of data.features ?? []) {
            const p = feat.properties;
            const name = p.name?.trim();
            if (!name || seen.has(name.toLowerCase())) continue;
            seen.add(name.toLowerCase());
            const { category, indoor } = classifyGeoapifyCategories(p.categories);
            out.push({
              id: p.place_id || `ga-${out.length}`,
              name,
              category,
              lat: p.lat,
              lng: p.lon,
              address: p.formatted,
              indoor,
              tags: (p.categories ?? []).slice(0, 4),
              sourceUrl: p.website || `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`,
              source: "geoapify",
            });
          }
          if (out.length >= 6) return out;
        }
      } catch {
        // Fall through to Overpass
      }
    }

    // Fallback: OpenStreetMap Overpass API — WIDE regional radius, attractions/nature/temples ONLY (NO cafe flood!)
    const r = Math.min(radiusMeters, 22000);
    const overpassQuery = `
      [out:json][timeout:12];
      (
        node["tourism"~"attraction|museum|viewpoint|gallery|theme_park"](around:${r},${lat},${lng});
        node["historic"~"monument|castle|ruins|fort|palace|memorial|archaeological_site"](around:${r},${lat},${lng});
        node["natural"~"waterfall|peak|beach|cave_entrance|spring"](around:${r},${lat},${lng});
        node["sport"~"rafting|paragliding|climbing|kayaking"](around:${r},${lat},${lng});
        node["amenity"="place_of_worship"]["wikidata"](around:${Math.min(r, 15000)},${lat},${lng});
        node["leisure"="park"]["name"](around:${Math.min(r, 12000)},${lat},${lng});
      );
      out body 120;
    `;
    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(11000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        elements?: Array<{
          id: number;
          lat: number;
          lon: number;
          tags?: Record<string, string>;
        }>;
      };
      const results: PlaceCandidate[] = [];
      const seen = new Set<string>();
      for (const el of data.elements ?? []) {
        const name = el.tags?.["name:en"] || el.tags?.name;
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const t = el.tags ?? {};
        let category: StopCategory = "sight";
        let indoor = false;
        if (t.sport) {
          category = "adventure";
          indoor = false;
        } else if (t.natural || t.leisure === "park" || t.tourism === "viewpoint") {
          category = "nature";
          indoor = false;
        } else if (t.amenity === "place_of_worship" || t.historic) {
          category = "culture";
          indoor = false;
        } else if (t.tourism === "museum" || t.tourism === "gallery") {
          category = "culture";
          indoor = true;
        }
        const addrParts = [t["addr:street"], t["addr:suburb"], t["addr:city"]].filter(Boolean);
        results.push({
          id: `osm-${el.id}`,
          name,
          category,
          lat: el.lat,
          lng: el.lon,
          address: addrParts.length ? addrParts.join(", ") : undefined,
          indoor,
          tags: [t.tourism, t.historic, t.natural, t.sport, t.amenity].filter(Boolean) as string[],
          sourceUrl: `https://www.openstreetmap.org/node/${el.id}`,
          source: "overpass",
        });
        if (results.length >= limit) break;
      }
      return results;
    } catch {
      return [];
    }
  });
}

export async function searchPlacesByText(
  query: string,
  nearLat: number,
  nearLng: number
): Promise<PlaceCandidate[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();

  if (geoapifyKey) {
    try {
      const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
      url.searchParams.set("text", trimmed);
      url.searchParams.set("bias", `proximity:${nearLng},${nearLat}`);
      url.searchParams.set("limit", "6");
      url.searchParams.set("format", "json");
      url.searchParams.set("apiKey", geoapifyKey);
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            place_id?: string;
            name?: string;
            formatted?: string;
            category?: string;
            lat: number;
            lon: number;
          }>;
        };
        return (data.results ?? []).map((r, i) => ({
          id: r.place_id || `search-${i}`,
          name: r.name || r.formatted?.split(",")[0] || trimmed,
          category: "sight" as const,
          lat: r.lat,
          lng: r.lon,
          address: r.formatted,
          indoor: false,
          tags: r.category ? [r.category] : [],
          sourceUrl: `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=16/${r.lat}/${r.lon}`,
          source: "geoapify" as const,
        }));
      }
    } catch {
      // Fallback
    }
  }

  const nomUrl = new URL("https://nominatim.openstreetmap.org/search");
  nomUrl.searchParams.set("q", trimmed);
  nomUrl.searchParams.set("format", "jsonv2");
  nomUrl.searchParams.set("viewbox", `${nearLng - 0.25},${nearLat + 0.25},${nearLng + 0.25},${nearLat - 0.25}`);
  nomUrl.searchParams.set("bounded", "0");
  nomUrl.searchParams.set("limit", "6");
  try {
    const res = await fetch(nomUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      lat: string;
      lon: string;
      type?: string;
    }>;
    return items.map((item) => ({
      id: `osm-s-${item.place_id}`,
      name: item.name || item.display_name.split(",")[0],
      category: item.type === "restaurant" || item.type === "cafe" ? "food" : "sight",
      lat: Number(item.lat),
      lng: Number(item.lon),
      address: item.display_name,
      indoor: item.type === "restaurant" || item.type === "cafe" || item.type === "museum",
      tags: item.type ? [item.type] : [],
      sourceUrl: `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=16/${item.lat}/${item.lon}`,
      source: "overpass" as const,
    }));
  } catch {
    return [];
  }
}

export interface HotelsAndCafesResult {
  hotels: PlaceCandidate[];
  cafes: PlaceCandidate[];
}

export async function fetchHotelsAndCafes(
  lat: number,
  lng: number,
  radiusMeters = 9000
): Promise<HotelsAndCafesResult> {
  const key = `hotels-cafes:${lat.toFixed(2)}:${lng.toFixed(2)}:${radiusMeters}`;
  return withCache(key, 60 * 60 * 24 * 7, async () => {
    const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();
    if (geoapifyKey) {
      try {
        const [hotelsRes, cafesRes] = await Promise.all([
          fetch(
            `https://api.geoapify.com/v2/places?categories=accommodation.hotel,accommodation.guest_house&filter=circle:${lng},${lat},${radiusMeters}&limit=28&apiKey=${geoapifyKey}`,
            { signal: AbortSignal.timeout(6500) }
          ),
          fetch(
            `https://api.geoapify.com/v2/places?categories=catering.cafe,catering.bakery&filter=circle:${lng},${lat},${Math.min(radiusMeters, 7000)}&limit=18&apiKey=${geoapifyKey}`,
            { signal: AbortSignal.timeout(6500) }
          ),
        ]);

        const mapGeo = (
          data: {
            features?: Array<{
              properties: {
                place_id?: string;
                name?: string;
                formatted?: string;
                website?: string;
                lat: number;
                lon: number;
              };
            }>;
          },
          category: StopCategory
        ): PlaceCandidate[] => {
          const seen = new Set<string>();
          const out: PlaceCandidate[] = [];
          for (const f of data.features ?? []) {
            const p = f.properties;
            const name = p.name?.trim();
            if (!name || seen.has(name.toLowerCase())) continue;
            seen.add(name.toLowerCase());
            out.push({
              id: p.place_id || `ga-${category}-${out.length}`,
              name,
              category,
              lat: p.lat,
              lng: p.lon,
              address: p.formatted,
              indoor: true,
              tags: [category],
              sourceUrl:
                p.website ||
                `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`,
              source: "geoapify",
            });
          }
          return out;
        };

        const hotels = hotelsRes.ok ? mapGeo(await hotelsRes.json(), "stay") : [];
        const cafes = cafesRes.ok ? mapGeo(await cafesRes.json(), "food") : [];
        if (hotels.length >= 4) {
          return { hotels, cafes };
        }
      } catch {
        // Fall through to Overpass
      }
    }

    // Fallback: OpenStreetMap Overpass API
    const r = Math.min(radiusMeters, 7000);
    const query = `
      [out:json][timeout:10];
      (
        node["tourism"~"hotel|guest_house|hostel|resort"](around:${r},${lat},${lng});
        node["amenity"~"cafe"](around:${Math.min(r, 5000)},${lat},${lng});
        node["shop"="bakery"](around:${Math.min(r, 4000)},${lat},${lng});
      );
      out body 70;
    `;
    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) return { hotels: [], cafes: [] };
      const data = (await res.json()) as {
        elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }>;
      };
      const hotels: PlaceCandidate[] = [];
      const cafes: PlaceCandidate[] = [];
      const seenH = new Set<string>();
      const seenC = new Set<string>();
      for (const el of data.elements ?? []) {
        const t = el.tags ?? {};
        const name = t["name:en"] || t.name;
        if (!name) continue;
        const addr = [t["addr:street"], t["addr:suburb"], t["addr:city"]].filter(Boolean).join(", ") || undefined;
        if (t.tourism) {
          if (seenH.has(name.toLowerCase())) continue;
          seenH.add(name.toLowerCase());
          hotels.push({
            id: `osm-h-${el.id}`,
            name,
            category: "stay",
            lat: el.lat,
            lng: el.lon,
            address: addr,
            indoor: true,
            tags: [t.tourism],
            sourceUrl: `https://www.openstreetmap.org/node/${el.id}`,
            source: "overpass",
          });
        } else {
          if (seenC.has(name.toLowerCase())) continue;
          seenC.add(name.toLowerCase());
          cafes.push({
            id: `osm-c-${el.id}`,
            name,
            category: "food",
            lat: el.lat,
            lng: el.lon,
            address: addr,
            indoor: true,
            tags: [t.amenity || t.shop || "cafe"],
            sourceUrl: `https://www.openstreetmap.org/node/${el.id}`,
            source: "overpass",
          });
        }
      }
      return { hotels: hotels.slice(0, 28), cafes: cafes.slice(0, 18) };
    } catch {
      return { hotels: [], cafes: [] };
    }
  });
}
