import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function addDays(isoDate: string, offset: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return dt.toISOString().slice(0, 10);
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function formatCurrency(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  const locale = code === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: amount >= 1000 || code === "JPY" || code === "INR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${code} ${Math.round(amount).toLocaleString(locale)}`;
  }
}

export function formatDuration(mins: number): string {
  const rounded = Math.max(0, Math.round(mins));
  if (rounded < 60) return `${rounded} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function addMinutesToHHMM(time: string, mins: number): string {
  const [hStr, mStr] = time.split(":");
  const total = (Number(hStr) || 9) * 60 + (Number(mStr) || 0) + mins;
  const norm = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(norm / 60)).padStart(2, "0");
  const mm = String(norm % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function guessCurrencyFromCountry(countryCode?: string): string {
  const map: Record<string, string> = {
    IN: "INR",
    JP: "JPY",
    PT: "EUR",
    ES: "EUR",
    FR: "EUR",
    IT: "EUR",
    DE: "EUR",
    NL: "EUR",
    AT: "EUR",
    GR: "EUR",
    GB: "GBP",
    US: "USD",
    CA: "CAD",
    AU: "AUD",
    NZ: "NZD",
    CH: "CHF",
    SG: "SGD",
    TH: "THB",
    ID: "IDR",
    KR: "KRW",
    MX: "MXN",
    BR: "BRL",
    AE: "AED",
    TR: "TRY",
    VN: "VND",
    MY: "MYR",
  };
  return (countryCode && map[countryCode.toUpperCase()]) || "INR";
}

export function makeId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Derives stay-per-night budget (hotel room only) and daily spend from
 * a user's total per-person trip budget (excluding flights/trains to destination).
 * Assumes ~35-42% of the total budget goes to accommodation across nights.
 */
export function deriveBudgetFromTotal(
  totalPerPerson: number,
  daysCount: number
): {
  budgetTier: "backpacker" | "midrange" | "comfort";
  dailyBudgetLocal: number;
  nights: number;
  nightlyStayMin: number;
  nightlyStayMax: number;
} {
  const safeDays = Math.max(1, daysCount);
  const nights = Math.max(1, safeDays - 1);
  const dailyBudgetLocal = Math.round(totalPerPerson / safeDays);
  const budgetTier: "backpacker" | "midrange" | "comfort" =
    dailyBudgetLocal <= 2400
      ? "backpacker"
      : dailyBudgetLocal <= 5500
      ? "midrange"
      : "comfort";

  const stayShare = totalPerPerson * 0.38;
  const perNightMid = stayShare / nights;
  const roundTo100 = (n: number) => Math.max(300, Math.round(n / 100) * 100);
  const nightlyStayMin = roundTo100(perNightMid * 0.78);
  const nightlyStayMax = roundTo100(perNightMid * 1.22);

  return { budgetTier, dailyBudgetLocal, nights, nightlyStayMin, nightlyStayMax };
}
