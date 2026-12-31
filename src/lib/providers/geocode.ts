import { withCache } from "@/lib/cache";
import type { GeocodeResult } from "@/types/trip";

const USER_AGENT = `goTrip/1.0 (${process.env.OSM_CONTACT_EMAIL || "hello@gotrip.app"})`;

export async function searchDestinations(query: string): Promise<GeocodeResult[]> {
  const trimmed = query.trim().slice(0, 120);
  if (trimmed.length < 2) return [];

  const cacheKey = `geocode:${trimmed.toLowerCase()}`;
  return withCache(
    cacheKey,
    60 * 60 * 24,
    async () => {
      const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();
      if (geoapifyKey) {
        try {
          const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
          url.searchParams.set("text", trimmed);
          url.searchParams.set("limit", "6");
          url.searchParams.set("format", "json");
          url.searchParams.set("apiKey", geoapifyKey);
          const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
          if (res.ok) {
            const data = (await res.json()) as {
              results?: Array<{
                place_id?: string;
                city?: string;
                name?: string;
                formatted?: string;
                country?: string;
                country_code?: string;
                lat: number;
                lon: number;
                bbox?: { lon1: number; lat1: number; lon2: number; lat2: number };
              }>;
            };
            const mapped = (data.results ?? [])
              .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon))
              .map((r, i) => ({
                id: r.place_id || `geo-${i}-${r.lat.toFixed(3)}`,
                name: r.city || r.name || r.formatted || trimmed,
                displayName: r.formatted || r.name || trimmed,
                country: r.country,
                countryCode: r.country_code?.toUpperCase(),
                lat: r.lat,
                lng: r.lon,
                bbox: r.bbox
                  ? ([r.bbox.lon1, r.bbox.lat1, r.bbox.lon2, r.bbox.lat2] as [number, number, number, number])
                  : undefined,
                source: "geoapify" as const,
              }));
            if (mapped.length > 0) return mapped;
          } else {
            console.warn(`[geocode/geoapify] HTTP ${res.status} for "${trimmed}"`);
          }
        } catch (err) {
          console.warn(
            `[geocode/geoapify] failed for "${trimmed}":`,
            err instanceof Error ? err.message : String(err)
          );
          // Fall through to Nominatim
        }
      }

      // Fallback: OpenStreetMap Nominatim (free, no key)
      const nomUrl = new URL("https://nominatim.openstreetmap.org/search");
      nomUrl.searchParams.set("q", trimmed);
      nomUrl.searchParams.set("format", "jsonv2");
      nomUrl.searchParams.set("addressdetails", "1");
      nomUrl.searchParams.set("limit", "6");

      const res = await fetch(nomUrl, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        console.warn(`[geocode/nominatim] HTTP ${res.status} for "${trimmed}"`);
        throw new Error(`Nominatim returned HTTP ${res.status}`);
      }
      const items = (await res.json()) as Array<{
        place_id: number;
        name?: string;
        display_name: string;
        lat: string;
        lon: string;
        boundingbox?: [string, string, string, string];
        address?: {
          city?: string;
          town?: string;
          village?: string;
          country?: string;
          country_code?: string;
        };
      }>;

      return items
        .map((item) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const label =
            item.address?.city ||
            item.address?.town ||
            item.address?.village ||
            item.name ||
            item.display_name.split(",")[0];
          const result: GeocodeResult = {
            id: `nom-${item.place_id}`,
            name: label,
            displayName: item.display_name,
            country: item.address?.country,
            countryCode: item.address?.country_code?.toUpperCase(),
            lat,
            lng,
            bbox: item.boundingbox
              ? [
                  Number(item.boundingbox[2]),
                  Number(item.boundingbox[0]),
                  Number(item.boundingbox[3]),
                  Number(item.boundingbox[1]),
                ]
              : undefined,
            source: "nominatim",
          };
          return result;
        })
        .filter((x): x is GeocodeResult => x !== null);
    },
    (results) => results.length > 0
  );
}
