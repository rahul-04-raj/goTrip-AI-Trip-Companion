import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/cache";
import { proposeCompanionEdit } from "@/lib/planning/engine";
import { CopilotEditRequestSchema } from "@/types/trip";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`edit:${ip}`, 25, 60_000)) {
    return NextResponse.json(
      { error: "Edit limit reached. Wait a moment before retrying." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = CopilotEditRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid edit request" }, { status: 400 });
    }
    const proposal = await proposeCompanionEdit(
      parsed.data.trip,
      parsed.data.dayIndex,
      parsed.data.instruction,
      parsed.data.history
    );
    return NextResponse.json({ proposal });
  } catch (err) {
    console.error("[api/trips/edit]", err);
    return NextResponse.json({ error: "Could not draft edit proposal." }, { status: 500 });
  }
}
