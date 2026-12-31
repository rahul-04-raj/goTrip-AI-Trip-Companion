import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/cache";
import { searchPlacesByText } from "@/lib/providers/places";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`places:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const q = req.nextUrl.searchParams.get("q") || "";
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (q.trim().length < 2 || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchPlacesByText(q, lat, lng);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "Place search failed" }, { status: 502 });
  }
}
