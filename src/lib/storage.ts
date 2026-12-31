import type { Trip } from "@/types/trip";

const STORAGE_KEY = "gotrip:trips:v1";

export function loadLocalTrips(): Trip[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Trip[]) : [];
  } catch {
    return [];
  }
}

export function loadLocalTrip(id: string): Trip | null {
  return loadLocalTrips().find((t) => t.id === id) ?? null;
}

export function saveLocalTrip(trip: Trip): void {
  if (typeof window === "undefined") return;
  const existing = loadLocalTrips().filter((t) => t.id !== trip.id);
  const next = [{ ...trip, updatedAt: new Date().toISOString() }, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function deleteLocalTrip(id: string): void {
  if (typeof window === "undefined") return;
  const next = loadLocalTrips().filter((t) => t.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

/**
 * Encodes a trip snapshot into a URL-safe base64 payload (strips route geometry
 * to keep links compact) for zero-backend read-only sharing.
 */
export function encodeSharePayload(trip: Trip): string {
  const slim: Trip = {
    ...trip,
    days: trip.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => ({
        ...s,
        transitFromPrev: s.transitFromPrev
          ? { ...s.transitFromPrev, geometry: undefined }
          : undefined,
      })),
    })),
  };
  const json = JSON.stringify(slim);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeSharePayload(encoded: string): Trip | null {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + "=".repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Trip;
  } catch {
    return null;
  }
}
