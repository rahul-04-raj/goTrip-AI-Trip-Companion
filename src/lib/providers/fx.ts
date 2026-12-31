import { withCache } from "@/lib/cache";

/**
 * Live exchange rate using Frankfurter (free ECB data, no API key required).
 * Returns multiplier: 1 unit of `from` = X units of `to`.
 */
export async function getExchangeRate(from: string, to: string): Promise<number> {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) return 1;

  return withCache(`fx:${f}:${t}`, 60 * 60 * 24, async () => {
    try {
      const res = await fetch(
        `https://api.frankfurter.app/latest?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return 1;
      const data = (await res.json()) as { rates?: Record<string, number> };
      const rate = data.rates?.[t];
      return typeof rate === "number" && rate > 0 ? rate : 1;
    } catch {
      return 1;
    }
  });
}
