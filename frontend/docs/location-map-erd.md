# Location & Map — Entity Relationship Diagram

## Entities

### `feed_posts` (existing, extended)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | uuid | PK, default gen_random_uuid() | Post ID |
| user_id | uuid | FK → users.id, NOT NULL | Author |
| content | text | NOT NULL | Post text |
| photos | jsonb | NOT NULL DEFAULT '[]' | Array of data-URLs |
| place_id | uuid | nullable | External place ID (unused) |
| place_mention | text | nullable | User-typed place text (e.g. `@Cafe X`) |
| **place_lat** | **double precision** | **nullable** | **Latitude from Photon selection** |
| **place_lng** | **double precision** | **nullable** | **Longitude from Photon selection** |
| track_to_calendar | boolean | NOT NULL DEFAULT true | Mirror to calendar |
| deleted_at | timestamptz | nullable | Soft delete |
| deleted_by | uuid | nullable | Deleter user_id |
| created_at | timestamptz | NOT NULL DEFAULT now() | |
| updated_at | timestamptz | NOT NULL DEFAULT now() | |
| edited_at | timestamptz | nullable | Set when content/place changes |

### `post_edit_history` (existing, optional extension)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | uuid | PK, default gen_random_uuid() | History entry |
| post_id | uuid | FK → feed_posts.id, CASCADE | |
| previous_content | text | NOT NULL | |
| previous_place | text | nullable | |
| **previous_place_lat** | **double precision** | **nullable** | **Old coords (optional)** |
| **previous_place_lng** | **double precision** | **nullable** | **Old coords (optional)** |
| previous_track_to_calendar | boolean | nullable | |
| edited_by | uuid | NOT NULL | Editor |
| edited_at | timestamptz | NOT NULL DEFAULT now() | |

### `users` (unchanged)
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | uuid | PK | |
| username | varchar | UNIQUE, NOT NULL | |
| display_name | text | | |
| avatar_url | text | | |
| role | text | NOT NULL DEFAULT 'member' | 'member' or 'admin' |

---

## Relationships (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ FEED_POSTS : "author"
    FEED_POSTS ||--o{ POST_EDIT_HISTORY : "has"
    USERS ||--o{ POST_EDIT_HISTORY : "edited_by"
    FEED_POSTS ||--o{ FEED_REPLIES : "has"
    FEED_POSTS ||--o{ POST_REACTIONS : "has"
```

---

## Notes

- **No `places` table**: place data lives on the post (text + lat/lng). Keeps schema simple and avoids extra join.
- `place_id` remains unused (reserved for future external places catalog).
- Edit history stores `previous_place` (text). Adding `previous_place_lat/lng` is optional — only needed if we show old coords on map in history modal. Out of scope for MVP.
- Coordinates precision: double precision ≈ 1e-7 degrees ≈ 1 cm — plenty.
- Index on `(place_lat, place_lng)` not needed now; map queries fetch all posts with coords (max ~1000). If post volume grows, add partial index `WHERE place_lat IS NOT NULL`.

---

## Migration (DDL)

```sql
-- 0015_post_place_coords.sql
ALTER TABLE feed_posts
  ADD COLUMN IF NOT EXISTS place_lat double precision,
  ADD COLUMN IF NOT EXISTS place_lng double precision;

-- Optional: extend edit history with old coords
-- ALTER TABLE post_edit_history
--   ADD COLUMN IF NOT EXISTS previous_place_lat double precision,
--   ADD COLUMN IF NOT EXISTS previous_place_lng double precision;
```