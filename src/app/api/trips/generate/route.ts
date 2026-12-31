import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/cache";
import { generateGroundedTrip } from "@/lib/planning/engine";
import { GenerateTripInputSchema } from "@/types/trip";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`generate:${ip}`, 10, 60_000)) {
    return NextResponse.json(
      { error: "Generation limit reached. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = GenerateTripInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid trip details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const trip = await generateGroundedTrip(parsed.data);
    return NextResponse.json({ trip });
  } catch (err) {
    console.error("[api/trips/generate]", err);
    return NextResponse.json(
      { error: "Could not build trip right now. Please try again." },
      { status: 500 }
    );
  }
}
