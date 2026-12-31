import { withCache } from "@/lib/cache";

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeDdgUrl(rawHref: string): string {
  try {
    if (rawHref.includes("uddg=")) {
      const parsed = new URL(rawHref.startsWith("http") ? rawHref : `https:${rawHref}`);
      const target = parsed.searchParams.get("uddg");
      if (target) return decodeURIComponent(target);
    }
    if (rawHref.startsWith("//")) return `https:${rawHref}`;
    return rawHref;
  } catch {
    return rawHref;
  }
}

/**
 * Free DuckDuckGo HTML search (no API key required).
 * Returns compact titles, URLs, and snippets cached for 24 hours.
 */
export async function searchDuckDuckGo(
  query: string,
  maxResults = 6
): Promise<WebSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  return withCache(`ddg:${clean.toLowerCase()}`, 60 * 60 * 24, async () => {
    try {
      const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(clean)}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-IN,en;q=0.9",
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        console.warn(`[search/ddg] HTTP ${res.status} for "${clean}"`);
        return [];
      }

      const html = await res.text();
      const results: WebSearchResult[] = [];

      // Parse each result block from DuckDuckGo HTML response
      const blockRegex =
        /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/gi;

      let match: RegExpExecArray | null;
      while ((match = blockRegex.exec(html)) !== null && results.length < maxResults) {
        const href = decodeDdgUrl(match[1]);
        const title = stripTags(match[2] || "");
        const snippet = stripTags(match[3] || match[4] || "");
        if (!title || !href.startsWith("http")) continue;
        results.push({ title, url: href, snippet: snippet.slice(0, 260) });
      }

      if (results.length === 0) {
        // Fallback: DuckDuckGo Lite markup
        const liteRes = await fetch("https://lite.duckduckgo.com/lite/", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          },
          body: `q=${encodeURIComponent(clean)}`,
          signal: AbortSignal.timeout(7000),
        });
        if (liteRes.ok) {
          const liteHtml = await liteRes.text();
          const linkMatches = Array.from(
            liteHtml.matchAll(/<a[^>]*class='result-link'[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)
          );
          const snipMatches = Array.from(
            liteHtml.matchAll(/<td[^>]*class='result-snippet'[^>]*>([\s\S]*?)<\/td>/gi)
          );
          for (let i = 0; i < Math.min(linkMatches.length, maxResults); i += 1) {
            const href = decodeDdgUrl(linkMatches[i][1]);
            const title = stripTags(linkMatches[i][2]);
            const snippet = stripTags(snipMatches[i]?.[1] || "");
            if (!title || !href.startsWith("http")) continue;
            results.push({ title, url: href, snippet: snippet.slice(0, 260) });
          }
        }
      }

      console.info(`[search/ddg] "${clean}" -> ${results.length} results`);
      return results;
    } catch (err) {
      console.warn(
        `[search/ddg] error for "${clean}":`,
        err instanceof Error ? err.message : String(err)
      );
      return [];
    }
  });
}

export async function gatherDestinationWebContext(
  destinationName: string,
  daysCount: number,
  budgetTier: string,
  stayArea?: string
): Promise<{ text: string; sources: WebSearchResult[] }> {
  const city = destinationName.split(",")[0].trim();
  const [itineraryHits, costHits, stayHits] = await Promise.all([
    searchDuckDuckGo(`${city} ${daysCount} days itinerary things to do`, 5),
    searchDuckDuckGo(`${city} trip budget cost per person entry fee activities INR`, 5),
    searchDuckDuckGo(
      `${city} best area to stay ${budgetTier === "backpacker" ? "budget hostels" : "hotels"} ${stayArea || ""}`.trim(),
      4
    ),
  ]);

  const seen = new Set<string>();
  const all = [...itineraryHits, ...costHits, ...stayHits].filter((r) => {
    if (seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });

  if (all.length === 0) {
    return { text: "", sources: [] };
  }

  const lines = all.slice(0, 12).map((r, i) => {
    return `[${i + 1}] ${r.title}\n    ${r.snippet}`;
  });
  return {
    text: lines.join("\n"),
    sources: all.slice(0, 12),
  };
}
