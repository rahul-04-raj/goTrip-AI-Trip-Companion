import type { Trip } from "@/types/trip";

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsDateTime(isoDate: string, hhmm: string): string {
  const [y, m, d] = isoDate.split("-");
  const [hh, mm] = hhmm.split(":");
  return `${y}${m}${d}T${hh.padStart(2, "0")}${mm.padStart(2, "0")}00`;
}

function addMinutesDateTime(isoDate: string, hhmm: string, durationMins: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm + durationMins));
  const yy = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const da = String(dt.getUTCDate()).padStart(2, "0");
  const ho = String(dt.getUTCHours()).padStart(2, "0");
  const mi = String(dt.getUTCMinutes()).padStart(2, "0");
  return `${yy}${mo}${da}T${ho}${mi}00`;
}

export function buildTripIcs(trip: Trip): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//goTrip//AI Trip Companion//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(trip.title)}`,
  ];

  for (const day of trip.days) {
    for (const stop of day.stops) {
      const start = toIcsDateTime(day.date, stop.startTime);
      const end = addMinutesDateTime(day.date, stop.startTime, stop.durationMins);
      const descParts = [
        stop.notes || "",
        stop.backupNote ? `Backup plan: ${stop.backupNote}` : "",
        `Estimated cost: ${stop.estCostLocal} ${trip.localCurrency}`,
      ].filter(Boolean);

      lines.push(
        "BEGIN:VEVENT",
        `UID:${stop.id}@gotrip.app`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        `SUMMARY:${escapeIcs(stop.name)}`,
        `DESCRIPTION:${escapeIcs(descParts.join("\n"))}`,
        stop.address ? `LOCATION:${escapeIcs(stop.address)}` : `LOCATION:${escapeIcs(trip.destinationName)}`,
        `GEO:${stop.lat.toFixed(6)};${stop.lng.toFixed(6)}`,
        "END:VEVENT"
      );
    }
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
