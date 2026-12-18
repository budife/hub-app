# Location Search & Journey Map — PRD

## Overview
Enable users to search for places in real-time while composing/editing a feed post, attach coordinates, and surface those posts as pins on the Journey map (`/map`). Users can explore "where was I when I posted this" and jump from map to post.

---

## Goals
1. **Real-time place autocomplete** in feed composer and edit modal (Photon via backend proxy, debounced 300 ms, min 3 chars).
2. **Store lat/lng** on `feed_posts` when a place is selected.
3. **Journey map layer**: show feed posts with coordinates as clickable markers (blue pin), alongside existing local pins (green). Popup shows excerpt, first photo thumb, author, time, and link to `/post/<id>`.
3b. Toggle between "My Pins", "Posts", "Both" (default: Both).
4. Graceful degradation: if Photon fails or user types free text, post saves with `place_mention` only (no coords).

---

## Non-Goals
- Dedicated `places` table / canonical place entities.
- Offline / cached map tiles.
- Reverse geocode on map click.
- Clustering for >500 markers (add later if needed).
- Geocoding old posts automatically (opt-in manual "Edit → pick place" later).

---

## User Stories

| ID | Story | Acceptance |
|----|-------|------------|
| US-01 | As a user, when I type `@` + 3+ chars in composer, I see a dropdown of matching places from Photon. | Dropdown appears ≤400 ms; results relevant. |
| US-02 | I can click a result → chip shows place name + tiny map pin icon; lat/lng sent with post. | Post API receives `placeLat`/`placeLng`; DB stores them. |
| US-03 | I can remove the place chip → coords cleared, text cleared. | Coords nullified; text empty. |
| US-04 | In edit modal, same picker works; changing place updates coords. | Edit POST includes new lat/lng; history entry records old place text. |
| US-05 | On `/map`, I see my local pins (green) and my posts with coords (blue). | Markers render, distinct icons; toggle works. |
| US-06 | Clicking a post marker opens a popup with excerpt, thumb, author, time, "Buka post" link. | Popup loads <200 ms; link navigates to `/post/<id>`. |
| US-07 | If Photon is down, I still can post free-text place; no error blocks submit. | Submit succeeds; place_mention stored, coords null. |

---

## API Contracts

### `GET /api/geo/search?q=<query>&limit=5`
**Auth**: optional (public endpoint).  
**Rate limit**: 30 req/min/IP (in-memory token bucket).  
**Cache**: 5 min per normalized query (lowercased, trimmed).

**Response 200**:
```json
{
  "places": [
    {
      "id": "osm:node:123456789",
      "name": "Warung Makan Sederhana",
      "lat": -6.21462,
      "lng": 106.84513,
      "address": "Jl. Sudirman No. 10, Menteng, Jakarta Pusat",
      "type": "restaurant"
    }
  ]
}
```
`id` = Photon `osm_id` prefixed with type; `type` = Photon `properties.type` (e.g. `restaurant`, `cafe`, `city`, `street`).

**Error 503**: `{ error: { code: 'UPSTREAM_ERROR', message: 'Place search unavailable' } }` — frontend falls back to free text.

---

### `POST /api/feed` / `PATCH /api/feed/:id`
Extended body fields (all optional):
```json
{
  "content": "string",
  "photos": ["data:..."],
  "placeId": "uuid|null",
  "placeMention": "string|null",
  "placeLat": "number|null",
  "placeLng": "number|null",
  "trackToCalendar": "boolean"
}
```
- `placeLat`/`placeLng` must be numbers in valid ranges (`-90..90`, `-180..180`).
- If `placeMention` provided but coords missing → store text only.
- If coords provided but `placeMention` missing → generate `"@<name from Photon>"` or accept `null`.

---

### `GET /api/feed?limit=20&offset=0`
Response `posts[]` items now include:
```ts
{
  ...,
  placeLat: number | null,
  placeLng: number | null,
}
```
No new query param needed — coords included when present.

---

## Frontend Architecture

### New component: `PlacePicker.svelte`
```ts
// Props
value: string;           // place_mention (e.g. "@Warung X")
lat?: number | null;
lng?: number | null;
placeholder?: string;
onSelect: (mention: string, lat: number, lng: number) => void;
onClear: () => void;
```
- Internal `query` state bound to `<input>`.
- Debounced search → `/api/geo/search`.
- Dropdown list (max 5) with name + address.
- On click → `onSelect(nameWithAt, lat, lng)`.
- When `value` has coords → show **chip** with place name + 📍 icon + ✕ to clear (`onClear`).
- Free text allowed: typing without selection keeps coords `null`.

### Integration points
| File | Change |
|------|--------|
| `FeedPostForm.svelte` | Replace plain `.place-input` with `<PlacePicker bind:value={placeMention} bind:lat={placeLat} bind:lng={placeLng} />`; submit includes `placeLat`, `placeLng`. |
| `FeedPost.svelte` (edit modal) | Add `editPlaceLat`, `editPlaceLng`; embed `PlacePicker` in edit card; `saveEdit` sends coords. |
| `src/lib/api.ts` (feed) | Add `searchPlaces(q, limit)` → `api('/api/geo/search?...')`. |
| `src/routes/map/+page.svelte` | Fetch `/api/feed?limit=200`, filter `placeLat != null`, render blue markers with `L.marker` + custom icon; popup HTML with link `/post/${post.id}`; add toggle checkboxes for pins/posts. |

### Map marker icons
- Local pin (green): existing `L.Icon.Default` with green tint (current).
- Post pin (blue): custom `L.divIcon` with `<svg>` pin 📍 in accent blue.
- Popup template:
```html
<div class="map-popup post-popup">
  <img src="/api/feed/photos/post/${id}/0" alt="" class="popup-thumb" />
  <div class="popup-body">
    <strong>${userName}</strong>
    <span class="time">${relativeTime(createdAt)}</span>
    <p class="excerpt">${escapeHtml(content).slice(0, 120)}</p>
    <a href="/post/${id}" class="popup-link">Buka post</a>
  </div>
</div>
```

---

## Data Flow (Sequence)

```
User types "@war" in composer
       ↓
PlacePicker debounce 300ms
       ↓
GET /api/geo/search?q=war&limit=5  (cached 5m)
       ↓
Photon API (photon.komoot.io)
       ↓
Return JSON → dropdown
       ↓
User clicks "Warung Makan Sederhana"
       ↓
PlacePicker.onSelect("@Warung Makan Sederhana", -6.21462, 106.84513)
       ↓
Form state: placeMention, placeLat, placeLng set
       ↓
POST /api/feed { ..., placeLat, placeLng }
       ↓
DB: feed_posts row with coords
       ↓
GET /api/feed → includes coords
       ↓
Map page fetch → blue marker at (-6.21462, 106.84513)
```

---

## Error Handling & Edge Cases

| Scenario | Handling |
|----------|----------|
| Photon timeout / 5xx | Return 503; UI shows "Tempat tidak ditemukan" toast, keeps input usable, submit still works without coords. |
| Photon returns 0 results | Dropdown empty; user can keep typing or submit free text. |
| Invalid coords from Photon (out of range) | Clamp/ignore; treat as no coords. |
| User pastes place text without picker | `placeMention` stored, `placeLat/Lng` null — accepted. |
| Edit: user clears place chip | `onClear` → sets mention="" lat=null lng=null; saved. |
| Edit: user changes place text manually (no picker) | Coords stay from previous selection; OK — minor inconsistency acceptable. |
| Map: >200 posts with coords | Limit fetch to 200 (or add `withCoords=1` later); marker count manageable. |

---

## Acceptance Tests (manual checklist)

1. **Create post with place**
   - Open feed, type `@sen` → dropdown shows "Senayan", "Senopati", etc.
   - Click one → chip appears with 📍.
   - Submit → post appears in feed with "Diedit" not shown.
   - Open `/map` → blue pin at correct location; popup shows post excerpt; click link → `/post/<id>`.

2. **Edit post place**
   - On existing post with place, click "Edit" → PlacePicker shows current chip.
   - Click ✕ → chip gone, coords cleared.
   - Search new place, select → new chip with new coords.
   - Save → history modal shows old place text in chip; map pin moves.

3. **Free-text fallback**
   - Disconnect network / block Photon.
   - Type `@randomplace` → no dropdown.
   - Submit → post saves, `place_mention` stored, coords null.
   - Map: no pin for this post.

4. **Toggle map layers**
   - `/map` shows both local pins (green) and post pins (blue).
   - Uncheck "Posts" → blue pins hidden.
   - Uncheck "Pins" → green pins hidden.

5. **Performance**
   - Feed with 50 posts, 20 with coords → map loads <2 s on 4G.
   - No console errors.

---

## Rollout Plan

1. **Migration `0015_post_place_coords.sql`** — add columns (idempotent).
2. **Backend**: schema, repo selects, service create/update, controller, geo route, register route.
3. **Frontend**: `PlacePicker` component, integrate composer & edit modal, feed API helper, map markers + toggle.
4. **Build & test** locally, then deploy (auto-commit + push, NPM reload, verify prod).
5. **Optional**: backfill old posts with one-off script (later).

---

## Dependencies

- Photon (public, no key): `https://photon.komoot.io/api/`
- Leaflet already in `package.json` (map page).
- No new npm packages required.

---

## Security / Privacy

- Coordinates are user-provided, stored per post, visible to authenticated users on map (same audience as feed).
- No external geocoding of user IPs.
- Photon proxy hides user IP from Photon (backend calls).
- Rate limit prevents abuse of proxy.

---

## Open Questions (decided)

| Question | Decision |
|----------|----------|
| Store `previous_place_lat/lng` in edit history? | **No** — history modal only shows text chip; map history not needed. |
| Separate `withCoords` feed endpoint? | **No** — include coords in main feed; client filters. |
| Place picker in reply composer? | **No** — replies don't have place. |
| Cluster markers? | **Later** if >100 pins cause overlap. |