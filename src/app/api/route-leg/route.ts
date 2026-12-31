import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeRouteLeg } from "@/lib/providers/routing";

const BodySchema = z.object({
  lat1: z.number(),
  lng1: z.number(),
  lat2: z.number(),
  lng2: z.number(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
    }
    const leg = await computeRouteLeg(
      parsed.data.lat1,
      parsed.data.lng1,
      parsed.data.lat2,
      parsed.data.lng2
    );
    return NextResponse.json({ leg });
  } catch {
    return NextResponse.json({ error: "Routing failed" }, { status: 502 });
  }
}
