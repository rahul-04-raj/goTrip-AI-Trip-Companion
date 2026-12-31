import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, withCache } from "@/lib/cache";

interface PlacePhoto {
  url: string;
  thumbUrl?: string;
  title: string;
  attribution: string;
}

interface PlaceDetailsPayload {
  photos: PlacePhoto[];
  rating?: number;
  reviewCount?: number;
  description?: string;
  wikipediaUrl?: string;
  googleMapsUrl: string;
  googleEmbedUrl: string;
  photoSource: "google_places" | "web_search" | "wikipedia" | "none";
}

const BLOCKED_PHOTO_HOSTS =
  /shutterstock|gettyimages|istockphoto|alamy|123rf|depositphotos|dreamstime|vecteezy|stockcake|pngtree|freepik|pinterest|facebook|instagram|twitter|x\.com|youtube|youtu\.be|reddit|quora|amazon|flipkart|etsy|canva/i;

const GENERIC_PLACE_WORDS = new Set([
  "the", "and", "for", "with", "near", "from", "into", "over", "walk", "tour",
  "trip", "visit", "explore", "morning", "afternoon", "evening", "night", "lunch",
  "dinner", "breakfast", "check", "reach", "return", "depart", "departure", "home",
  "local", "main", "area", "belt", "hub", "side", "zone", "city", "town", "old", "new",
  "best", "top", "famous", "popular", "hidden", "gem", "secret", "view", "viewpoint",
  "point", "sunset", "sunrise", "hotel", "hostel", "guesthouse", "guest", "house",
  "lodge", "resort", "villa", "inn", "stay", "stays", "camp", "camps", "cafe", "coffee",
  "restaurant", "dhaba", "bakery", "market", "bazaar", "road", "street", "lane", "park",
  "garden", "temple", "mandir", "church", "fort", "palace", "lake", "river", "waterfall",
  "falls", "ghat", "beach", "hill", "hills", "peak", "valley", "ridge", "bridge", "trek",
  "hike", "ride", "drive", "rafting", "stretch", "india", "pink", "blue", "green", "red",
]);

function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function getDistinctiveTokens(name: string, city: string): string[] {
  const cityTokens = new Set(normalizeText(city).split(" ").filter(Boolean));
  const tokens = normalizeText(name)
    .split(" ")
    .filter((w) => w.length >= 3 && !GENERIC_PLACE_WORDS.has(w) && !cityTokens.has(w));
  return Array.from(new Set(tokens));
}

function isStrictPhotoMatch(
  itemTitle: string,
  pageUrl: string,
  placeTokens: string[],
  city: string
): boolean {
  if (placeTokens.length === 0) return false;

  const haystack = normalizeText(`${itemTitle} ${pageUrl.replace(/[-_/]/g, " ")}`);
  const cityNorm = normalizeText(city);

  // Reject generic listicle/event titles that frequently pull unrelated images
  if (/\b(christmas in|new year in|how to reach|vs\b|versus|top \d+|best \d+ cafes)\b/i.test(itemTitle)) {
    return false;
  }

  // City name MUST appear (prevents same-named places in wrong cities/countries)
  if (cityNorm && !haystack.includes(cityNorm)) {
    return false;
  }

  const matched = placeTokens.filter((tok) => haystack.includes(tok));
  if (placeTokens.length === 1) {
    return matched.length === 1;
  }
  // For multi-word names (e.g. "Little Buddha", "Neer Garh", "Wake Bake", "Beatles Ashram"),
  // require ALL tokens when 2 tokens, or at least 2 (majority) when 3+ tokens.
  const required = placeTokens.length === 2 ? 2 : Math.ceil(placeTokens.length * 0.65);
  return matched.length >= required;
}

function buildGoogleMapsUrls(
  name: string,
  area?: string,
  destination?: string,
  lat?: number,
  lng?: number
) {
  const queryText = [name, area, destination].filter(Boolean).join(", ");
  const hasCoords =
    lat !== undefined &&
    lng !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0);
  const encodedQuery = encodeURIComponent(
    queryText || (hasCoords ? `${lat},${lng}` : name)
  );

  return {
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`,
    googleEmbedUrl: `https://maps.google.com/maps?q=${encodedQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
  };
}

/**
 * Optional Priority 1: Official Google Places API (New) photos + rating.
 * Activates automatically if GOOGLE_PLACES_API_KEY is added to .env.
 */
async function fetchGooglePlacesPhotos(
  query: string
): Promise<{ photos: PlacePhoto[]; rating?: number; reviewCount?: number } | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.displayName,places.rating,places.userRatingCount,places.photos",
      },
      body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      places?: Array<{
        displayName?: { text?: string };
        rating?: number;
        userRatingCount?: number;
        photos?: Array<{ name: string }>;
      }>;
    };
    const place = data.places?.[0];
    if (!place?.photos?.length) return null;

    const photos: PlacePhoto[] = place.photos.slice(0, 6).map((p, i) => ({
      url: `https://places.googleapis.com/v1/${p.name}/media?maxWidthPx=1000&key=${encodeURIComponent(apiKey)}`,
      title: `${place.displayName?.text || query} (${i + 1})`,
      attribution: "Google Maps",
    }));

    return {
      photos,
      rating: place.rating,
      reviewCount: place.userRatingCount,
    };
  } catch {
    return null;
  }
}

/**
 * Priority 2 (free, zero key): Exact per-place internet photos via DuckDuckGo Image Search.
 * Stores both full image URL and reliable CDN thumbnail for hotlink fallback.
 */
async function fetchWebSearchPhotos(
  query: string,
  placeName: string,
  city: string,
  limit = 6
): Promise<PlacePhoto[]> {
  const placeTokens = getDistinctiveTokens(placeName, city);
  // Refuse to guess photos for ultra-generic names like "Pink", "Local Market", "Lunch"
  if (placeTokens.length === 0) return [];

  try {
    const pageRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-IN,en;q=0.9",
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!pageRes.ok) return [];
    const html = await pageRes.text();
    const vqdMatch = html.match(/vqd=(["']?)([^"'&]+)\1/);
    if (!vqdMatch?.[2]) return [];

    const imgRes = await fetch(
      `https://duckduckgo.com/i.js?l=in-en&o=json&q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(vqdMatch[2])}&f=size:Large&p=1`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Referer: "https://duckduckgo.com/",
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!imgRes.ok) return [];

    const data = (await imgRes.json()) as {
      results?: Array<{
        title?: string;
        image?: string;
        thumbnail?: string;
        url?: string;
        width?: number;
        height?: number;
      }>;
    };

    const out: PlacePhoto[] = [];
    const seen = new Set<string>();
    const domainCount = new Map<string, number>();

    for (const item of data.results ?? []) {
      const imgUrl = item.image;
      const thumbUrl = item.thumbnail;
      if (!imgUrl || !imgUrl.startsWith("https://")) continue;
      if (BLOCKED_PHOTO_HOSTS.test(imgUrl) || BLOCKED_PHOTO_HOSTS.test(item.url || "")) continue;
      if (seen.has(imgUrl)) continue;
      // Prefer landscape/square photos (avoid tall skinny Pinterest pins)
      if (item.width && item.height && item.height > item.width * 1.4) continue;
      // STRICT relevance check: show the right photo or show none!
      if (!isStrictPhotoMatch(item.title || "", item.url || "", placeTokens, city)) continue;

      let host = "Web";
      try {
        host = new URL(item.url || imgUrl).hostname.replace(/^www\./, "");
      } catch {
        // Keep Web
      }
      // Cap 2 photos per source site so users get diverse angles & sources
      const used = domainCount.get(host) ?? 0;
      if (used >= 2) continue;
      domainCount.set(host, used + 1);
      seen.add(imgUrl);

      out.push({
        url: imgUrl,
        thumbUrl,
        title: (item.title || query).slice(0, 90),
        attribution: host,
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch (err) {
    console.warn(
      `[place-details/web] error for "${query}":`,
      err instanceof Error ? err.message : String(err)
    );
    return [];
  }
}

async function fetchWikipediaSummary(query: string): Promise<{
  description?: string;
  wikipediaUrl?: string;
  photo?: PlacePhoto;
}> {
  try {
    const searchUrl = new URL("https://en.wikipedia.org/w/api.php");
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("generator", "search");
    searchUrl.searchParams.set("gsrsearch", query);
    searchUrl.searchParams.set("gsrlimit", "2");
    searchUrl.searchParams.set("prop", "pageimages|extracts|info");
    searchUrl.searchParams.set("inprop", "url");
    searchUrl.searchParams.set("exintro", "1");
    searchUrl.searchParams.set("explaintext", "1");
    searchUrl.searchParams.set("exsentences", "3");
    searchUrl.searchParams.set("piprop", "thumbnail");
    searchUrl.searchParams.set("pithumbsize", "1000");
    searchUrl.searchParams.set("format", "json");

    const res = await fetch(searchUrl, {
      headers: { "User-Agent": "goTrip/1.0 (https://gotrip.app)" },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title: string;
            index?: number;
            extract?: string;
            fullurl?: string;
            thumbnail?: { source?: string };
          }
        >;
      };
    };
    const top = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    )[0];
    if (!top) return {};
    return {
      description: top.extract?.trim(),
      wikipediaUrl: top.fullurl,
      photo: top.thumbnail?.source
        ? {
            url: top.thumbnail.source,
            title: top.title,
            attribution: "wikipedia.org",
          }
        : undefined,
    };
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`place-details:${ip}`, 40, 60_000)) {
    return NextResponse.json({ error: "Too many photo requests" }, { status: 429 });
  }

  const name = req.nextUrl.searchParams.get("name")?.trim() || "";
  const area = req.nextUrl.searchParams.get("area")?.trim() || "";
  const dest = req.nextUrl.searchParams.get("destination")?.trim() || "";
  const latParam = req.nextUrl.searchParams.get("lat");
  const lngParam = req.nextUrl.searchParams.get("lng");
  const lat = latParam ? Number(latParam) : undefined;
  const lng = lngParam ? Number(lngParam) : undefined;

  if (!name) {
    return NextResponse.json({ error: "Missing place name" }, { status: 400 });
  }

  const city = dest.split(",")[0].trim();
  const cleanedName = name
    .replace(
      /^(check[- ]?in at|reach|visit|explore|lunch at|dinner at|breakfast at|morning walk at|morning at|evening)\s+/i,
      ""
    )
    .replace(/\([^)]*\)/g, "")
    .trim();
  const searchQuery = [cleanedName, area && !cleanedName.toLowerCase().includes(area.toLowerCase()) ? area : "", city]
    .filter(Boolean)
    .join(" ");

  const payload = await withCache<PlaceDetailsPayload>(
    `place-details-v3:${searchQuery.toLowerCase()}`,
    60 * 60 * 24,
    async () => {
      const maps = buildGoogleMapsUrls(cleanedName || name, area, dest, lat, lng);
      const [googleData, webPhotos, wiki] = await Promise.all([
        fetchGooglePlacesPhotos(searchQuery),
        fetchWebSearchPhotos(searchQuery, cleanedName || name, city, 5),
        fetchWikipediaSummary([cleanedName, city].filter(Boolean).join(" ")),
      ]);

      if (googleData?.photos?.length) {
        return {
          photos: googleData.photos,
          rating: googleData.rating,
          reviewCount: googleData.reviewCount,
          description: wiki.description,
          wikipediaUrl: wiki.wikipediaUrl,
          photoSource: "google_places",
          ...maps,
        };
      }

      if (webPhotos.length > 0) {
        return {
          photos: webPhotos,
          description: wiki.description,
          wikipediaUrl: wiki.wikipediaUrl,
          photoSource: "web_search",
          ...maps,
        };
      }

      // Only accept Wikipedia thumbnail if its title genuinely matches the specific place
      const wikiTokens = getDistinctiveTokens(cleanedName || name, city);
      if (
        wiki.photo &&
        wikiTokens.length > 0 &&
        wikiTokens.some((tok) => normalizeText(wiki.photo!.title).includes(tok))
      ) {
        return {
          photos: [wiki.photo],
          description: wiki.description,
          wikipediaUrl: wiki.wikipediaUrl,
          photoSource: "wikipedia",
          ...maps,
        };
      }

      return {
        photos: [],
        description: wiki.description,
        wikipediaUrl: wiki.wikipediaUrl,
        photoSource: "none",
        ...maps,
      };
    }
  );

  return NextResponse.json(payload);
}
