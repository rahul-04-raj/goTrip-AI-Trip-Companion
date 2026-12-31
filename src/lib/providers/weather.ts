import { withCache } from "@/lib/cache";
import type { WeatherSummary } from "@/types/trip";

function describeWmoCode(code: number): string {
  if (code === 0) return "Clear skies";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 49) return "Misty";
  if (code <= 59) return "Light drizzle";
  if (code <= 69) return "Rain";
  if (code <= 79) return "Snow";
  if (code <= 84) return "Rain showers";
  if (code <= 94) return "Thunderstorms";
  return "Stormy";
}

export async function fetchWeatherForecast(
  lat: number,
  lng: number,
  startDate: string,
  daysCount: number
): Promise<Map<string, WeatherSummary>> {
  const key = `wx:${lat.toFixed(2)}:${lng.toFixed(2)}:${startDate}:${daysCount}`;
  const entries = await withCache(key, 60 * 60 * 3, async () => {
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", String(lat));
      url.searchParams.set("longitude", String(lng));
      url.searchParams.set(
        "daily",
        "weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
      );
      url.searchParams.set("timezone", "auto");
      url.searchParams.set("forecast_days", "16");

      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return [] as WeatherSummary[];
      const data = (await res.json()) as {
        daily?: {
          time: string[];
          weathercode: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          precipitation_probability_max?: Array<number | null>;
        };
      };
      if (!data.daily?.time) return [] as WeatherSummary[];

      return data.daily.time.map((date, idx) => {
        const code = data.daily!.weathercode[idx] ?? 2;
        const prob = data.daily!.precipitation_probability_max?.[idx] ?? 0;
        const isRainy = prob >= 45 || (code >= 61 && code <= 99);
        return {
          date,
          tempMinC: Math.round(data.daily!.temperature_2m_min[idx] ?? 14),
          tempMaxC: Math.round(data.daily!.temperature_2m_max[idx] ?? 22),
          precipitationProb: Math.round(prob),
          weatherCode: code,
          label: describeWmoCode(code),
          isRainy,
        } satisfies WeatherSummary;
      });
    } catch {
      return [] as WeatherSummary[];
    }
  });

  const map = new Map<string, WeatherSummary>();
  for (const w of entries) map.set(w.date, w);
  return map;
}
