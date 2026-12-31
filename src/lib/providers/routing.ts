import { withCache } from "@/lib/cache";
import { haversineKm } from "@/lib/utils";
import type { TransitLeg } from "@/types/trip";

export function estimateTransitLeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): TransitLeg {
  const straight = haversineKm(lat1, lng1, lat2, lng2);
  const roadKm = Math.max(0.1, Number((straight * 1.28).toFixed(2)));
  if (roadKm <= 2.2) {
    return {
      mode: "walk",
      distanceKm: roadKm,
      durationMins: Math.max(3, Math.round((roadKm / 4.5) * 60)),
      source: "estimate",
    };
  }
  return {
    mode: roadKm <= 6 ? "transit" : "drive",
    distanceKm: roadKm,
    durationMins: Math.max(8, Math.round((roadKm / 20) * 60 + 4)),
    source: "estimate",
  };
}

export async function computeRouteLeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): Promise<TransitLeg> {
  const straight = haversineKm(lat1, lng1, lat2, lng2);
  const isWalk = straight <= 1.8;
  const profile = isWalk ? "foot-walking" : "driving-car";
  const cacheKey = `route:${profile}:${lat1.toFixed(4)},${lng1.toFixed(4)}:${lat2.toFixed(4)},${lng2.toFixed(4)}`;

  return withCache(cacheKey, 60 * 60 * 24 * 14, async () => {
    const orsKey = process.env.OPENROUTESERVICE_API_KEY?.trim();
    if (orsKey) {
      try {
        const url = new URL(`https://api.openrouteservice.org/v2/directions/${profile}`);
        url.searchParams.set("api_key", orsKey);
        url.searchParams.set("start", `${lng1},${lat1}`);
        url.searchParams.set("end", `${lng2},${lat2}`);
        const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (res.ok) {
          const data = (await res.json()) as {
            features?: Array<{
              properties?: { summary?: { distance?: number; duration?: number } };
              geometry?: { coordinates?: Array<[number, number]> };
            }>;
          };
          const feat = data.features?.[0];
          const sum = feat?.properties?.summary;
          if (sum?.distance !== undefined && sum?.duration !== undefined) {
            return {
              mode: isWalk ? "walk" : "drive",
              distanceKm: Number((sum.distance / 1000).toFixed(2)),
              durationMins: Math.max(2, Math.round(sum.duration / 60)),
              geometry: feat?.geometry?.coordinates?.slice(0, 120),
              source: "ors" as const,
            };
          }
        }
      } catch {
        // Fall through to OSRM
      }
    }

    // Fallback: public OSRM server (driving/walking demo)
    try {
      const osrmProfile = isWalk ? "foot" : "driving";
      const url = `https://router.project-osrm.org/route/v1/${osrmProfile}/${lng1},${lat1};${lng2},${lat2}?overview=simplified&geometries=geojson`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const data = (await res.json()) as {
          routes?: Array<{
            distance: number;
            duration: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };
        const route = data.routes?.[0];
        if (route) {
          return {
            mode: isWalk ? "walk" : "drive",
            distanceKm: Number((route.distance / 1000).toFixed(2)),
            durationMins: Math.max(2, Math.round(route.duration / 60)),
            geometry: route.geometry?.coordinates?.slice(0, 120),
            source: "osrm" as const,
          };
        }
      }
    } catch {
      // Fallback to haversine estimate
    }

    return estimateTransitLeg(lat1, lng1, lat2, lng2);
  });
}
