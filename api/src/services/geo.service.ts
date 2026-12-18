export interface GeoPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string;
  type: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 200;
const cache = new Map<string, { data: GeoPlace[]; expires: number }>();

function cachedGet(key: string) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function cachedSet(key: string, data: GeoPlace[]) {
  if (cache.size >= CACHE_MAX) {
    // FIFO eviction
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
}

export async function searchPlaces(query: string, limit = 5): Promise<GeoPlace[]> {
  const normalized = query.trim();
  if (normalized.length < 3) return [];

  const key = normalized.toLowerCase();
  const hit = cachedGet(key);
  if (hit) return hit;

  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', normalized);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('layer', 'address,place');

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'hub-app/1.0 (https://hub.budd.my.id)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const json: any = await res.json();
    const features = Array.isArray(json?.features) ? json.features : [];

    const places: GeoPlace[] = features
      .map((f: any) => {
        const props = f?.properties ?? {};
        const coords = f?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const lat = Number(coords[1]);
        const lng = Number(coords[0]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
        return {
          id: `${props.osm_type ?? 'osm'}:${props.osm_id ?? props.id ?? ''}`,
          name: props.name || props.name_en || 'Tanpa nama',
          lat,
          lng,
          address: [props.street, props.housenumber, props.postcode, props.city || props.city_district || props.locality, props.country]
            .filter(Boolean)
            .join(', '),
          type: props.type ?? props.locality ?? 'unknown',
        };
      })
      .filter((p: GeoPlace | null): p is GeoPlace => p !== null)
      .slice(0, limit);

    cachedSet(key, places);
    return places;
  } catch (err) {
    console.error('geo search failed:', err);
    const err2 = new Error('Place search unavailable');
    (err2 as any).statusCode = 503;
    throw err2;
  }
}