import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/cache";
import { searchDestinations } from "@/lib/providers/geocode";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`geocode:${ip}`, 40, 60_000)) {
    return NextResponse.json({ error: "Too many search requests" }, { status: 429 });
  }

  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchDestinations(q);
    return NextResponse.json({ results });
  } catch (err) {
    console.error("[api/geocode]", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Geocoding lookup failed" }, { status: 502 });
  }
}
