import { withCache } from "@/lib/cache";

export interface PhotoResult {
  url: string;
  attribution: string;
}

export async function fetchDestinationPhoto(query: string): Promise<PhotoResult | null> {
  const key = `photo:${query.toLowerCase().trim()}`;
  return withCache(key, 60 * 60 * 24 * 7, async () => {
    const unsplashKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
    if (unsplashKey) {
      try {
        const url = new URL("https://api.unsplash.com/search/photos");
        url.searchParams.set("query", `${query} landmark architecture`);
        url.searchParams.set("orientation", "landscape");
        url.searchParams.set("per_page", "1");
        const res = await fetch(url, {
          headers: { Authorization: `Client-ID ${unsplashKey}` },
          signal: AbortSignal.timeout(4500),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            results?: Array<{
              urls?: { regular?: string };
              user?: { name?: string };
            }>;
          };
          const first = data.results?.[0];
          if (first?.urls?.regular) {
            return {
              url: first.urls.regular,
              attribution: `Photo by ${first.user?.name || "Unsplash"} on Unsplash`,
            };
          }
        }
      } catch {
        // Fallback to Wikimedia Commons
      }
    }

    // Fallback: Wikimedia Commons API (no key)
    try {
      const url = new URL("https://en.wikipedia.org/w/api.php");
      url.searchParams.set("action", "query");
      url.searchParams.set("prop", "pageimages");
      url.searchParams.set("pithumbsize", "1200");
      url.searchParams.set("titles", query.split(",")[0].trim());
      url.searchParams.set("redirects", "1");
      url.searchParams.set("format", "json");
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        query?: {
          pages?: Record<string, { thumbnail?: { source?: string } }>;
        };
      };
      const pages = Object.values(data.query?.pages ?? {});
      const thumb = pages.find((p) => p.thumbnail?.source)?.thumbnail?.source;
      if (thumb) {
        return { url: thumb, attribution: "Wikimedia Commons" };
      }
    } catch {
      // Ignore photo lookup errors
    }

    return null;
  });
}
