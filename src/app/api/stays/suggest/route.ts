import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/cache";
import { suggestStayBases } from "@/lib/planning/stays";
import { StaySuggestRequestSchema } from "@/types/trip";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`stays:${ip}`, 15, 60_000)) {
    return NextResponse.json(
      { error: "Too many area lookups. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = StaySuggestRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid trip details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const areas = await suggestStayBases(parsed.data);
    return NextResponse.json({ areas });
  } catch (err) {
    console.error("[api/stays/suggest]", err);
    return NextResponse.json(
      { error: "Could not suggest neighborhoods right now." },
      { status: 500 }
    );
  }
}
