# Database Schema Design

## Overview

PostgreSQL database for buca, running on maple. This schema replaces all Supabase tables.

## Core Architecture Principle

**Calendar is not the single source of truth.** The application has five core entities that exist independently.

### Five Core Entities

| Entity | Primary Table | Purpose | Can Exist Alone? |
|--------|---------------|---------|-----------------|
| **Moments** | `moments` | Calendar journal posts | ✅ Yes |
| **Places** | `places` | Real-world locations (map) | ✅ Yes |
| **Visits** | `place_visits` | Records of visiting a place | ✅ Yes |
| **Timeline Events** | `timeline_events` | Standalone chronological markers | ✅ Yes |
| **Wishlist Items** | `wishlist_items` | Food/drink/activity bucket list | ✅ Yes |

## Naming Conventions

- Table names: `snake_case`, plural
- Column names: `snake_case`
- Primary keys: `id` (UUID v4)
- Foreign keys: `{table}_id` (UUID)
- Timestamps: `created_at`, `updated_at`
- Soft delete: `deleted_at` (nullable timestamp)

## Tables

### users

```sql
CREATE TYPE user_role AS ENUM ('admin', 'member');

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        VARCHAR(50) UNIQUE NOT NULL,
    display_name    VARCHAR(100),
    email           VARCHAR(255),
    bio             TEXT,
    password_hash   VARCHAR(255) NOT NULL,
    role            user_role NOT NULL DEFAULT 'member',
    avatar_url      TEXT,
    is_active       BOOLEAN DEFAULT true,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### invitation_codes

Only the SHA-256 hash of the code is stored. The plain code is shown exactly once at creation.

```sql
CREATE TABLE invitation_codes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash       VARCHAR(255) UNIQUE NOT NULL,
    created_by      UUID NOT NULL REFERENCES users(id),
    used_by         UUID REFERENCES users(id),
    used_at         TIMESTAMPTZ,
    expires_at      TIMESTAMPTZ NOT NULL,
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### refresh_tokens

```sql
CREATE TABLE refresh_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ
);
```

### moments

Calendar journal posts. Each post belongs to a specific date. Has an optional primary location (`location_place_id`) for the main place associated with this moment. Can additionally reference multiple places via `moment_places` for travel-style posts.

```sql
CREATE TABLE moments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id),
    date_key            DATE NOT NULL,
    title               VARCHAR(255) NOT NULL,
    content             TEXT,
    loved_by            VARCHAR(100),
    rating              INTEGER CHECK (rating >= 1 AND rating <= 5),
    review              TEXT,
    pinned              BOOLEAN DEFAULT false,
    location_place_id   UUID REFERENCES places(id) ON DELETE SET NULL,
    deleted_at          TIMESTAMPTZ,
    deleted_by          UUID REFERENCES users(id),
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW(),
    edited_by           UUID REFERENCES users(id),
    edited_at           TIMESTAMPTZ
);

CREATE INDEX idx_moments_date ON moments(date_key);
CREATE INDEX idx_moments_user ON moments(user_id);
CREATE INDEX idx_moments_pinned ON moments(pinned) WHERE pinned = true;
CREATE INDEX idx_moments_location ON moments(location_place_id);
CREATE INDEX idx_moments_deleted ON moments(deleted_at) WHERE deleted_at IS NOT NULL;
```

**`location_place_id` behavior:**
- Default is `NULL` (no location required).
- User can search and select an existing place from the Map.
- This is the **primary/simple location** for a moment.
- `moment_places` can still exist for multiple places in travel posts.
- Example: `location_place_id` = main cafe; `moment_places` = all places visited that day.

### moment_images

```sql
CREATE TABLE moment_images (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moment_id       UUID NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
    filename        VARCHAR(255) NOT NULL,
    storage_path    TEXT NOT NULL,
    mime_type       VARCHAR(50),
    file_size       INTEGER,
    width           INTEGER,
    height          INTEGER,
    sort_order      INTEGER DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### moment_places

Many-to-many join between moments and places for multi-place travel posts. Separate from `moments.location_place_id` which represents the primary location.

```sql
CREATE TABLE moment_places (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moment_id       UUID NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
    place_id        UUID NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    visit_id        UUID REFERENCES place_visits(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(moment_id, place_id)
);

CREATE INDEX idx_moment_places_moment ON moment_places(moment_id);
CREATE INDEX idx_moment_places_place ON moment_places(place_id);
```

### delete_requests

Generic delete request table supporting any entity type via `entity_type` + `entity_id`.

```sql
CREATE TYPE delete_request_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE delete_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type     VARCHAR(50) NOT NULL,
    entity_id       UUID NOT NULL,
    requested_by    UUID NOT NULL REFERENCES users(id),
    reason          TEXT,
    status          delete_request_status NOT NULL DEFAULT 'pending',
    reviewed_by     UUID REFERENCES users(id),
    reviewed_at     TIMESTAMPTZ,
    review_note     TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_delete_requests_entity ON delete_requests(entity_type, entity_id);
CREATE INDEX idx_delete_requests_status ON delete_requests(status);
```

### history_log

```sql
CREATE TABLE history_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id),
    action          VARCHAR(50) NOT NULL,
    entity_type     VARCHAR(50) NOT NULL,
    entity_id       UUID,
    title           VARCHAR(255),
    details         JSONB,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### special_days

```sql
CREATE TABLE special_days (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    type            VARCHAR(50) NOT NULL CHECK (type IN ('birthday', 'anniversary', 'personal', 'custom')),
    date            DATE NOT NULL,
    year            INTEGER,
    month           INTEGER NOT NULL,
    day             INTEGER NOT NULL,
    repeat_yearly   BOOLEAN DEFAULT true,
    icon            VARCHAR(50),
    color           VARCHAR(7),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### places

Memory places for the map system. Each place appears once on the map. A place may exist before being visited (wishlist/planned).

```sql
CREATE TYPE place_status AS ENUM ('wishlist', 'planned', 'visited', 'favorite', 'skipped');

CREATE TABLE places (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    normalized_name VARCHAR(255) NOT NULL,
    description     TEXT,
    latitude        DECIMAL(10, 7),
    longitude       DECIMAL(10, 7),
    address         TEXT,
    category        VARCHAR(50),
    status          place_status NOT NULL DEFAULT 'wishlist',
    tags            TEXT[],
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_places_user ON places(user_id);
CREATE INDEX idx_places_coords ON places(latitude, longitude);
CREATE INDEX idx_places_category ON places(category);
CREATE INDEX idx_places_status ON places(status);
CREATE INDEX idx_places_normalized_name ON places(normalized_name);
```

### place_visits

Each visit to a place. A place can have multiple visits. A visit can optionally link to a moment.

```sql
CREATE TABLE place_visits (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    place_id        UUID NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    visit_date      DATE NOT NULL,
    rating          INTEGER CHECK (rating >= 1 AND rating <= 5),
    story           TEXT,
    notes           TEXT,
    mood            VARCHAR(50),
    linked_moment_id UUID REFERENCES moments(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_place_visits_place ON place_visits(place_id);
CREATE INDEX idx_place_visits_date ON place_visits(visit_date DESC);
```

### place_visit_items

Food, drinks, desserts, snacks, and activities consumed during a specific visit. Can optionally link back to a wishlist item.

```sql
CREATE TYPE visit_item_category AS ENUM ('food', 'drink', 'dessert', 'snack', 'activity', 'other');

CREATE TABLE place_visit_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id        UUID NOT NULL REFERENCES place_visits(id) ON DELETE CASCADE,
    wishlist_item_id UUID REFERENCES wishlist_items(id) ON DELETE SET NULL,
    name            VARCHAR(255) NOT NULL,
    category        visit_item_category NOT NULL DEFAULT 'food',
    rating          INTEGER CHECK (rating >= 1 AND rating <= 5),
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_place_visit_items_visit ON place_visit_items(visit_id);
CREATE INDEX idx_place_visit_items_wishlist ON place_visit_items(wishlist_item_id);
```

### place_visit_photos

```sql
CREATE TABLE place_visit_photos (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id        UUID NOT NULL REFERENCES place_visits(id) ON DELETE CASCADE,
    filename        VARCHAR(255) NOT NULL,
    storage_path    TEXT NOT NULL,
    mime_type       VARCHAR(50),
    file_size       INTEGER,
    width           INTEGER,
    height          INTEGER,
    caption         TEXT,
    sort_order      INTEGER DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### wishlist_items

Food, drink, dessert, snack, activity, and other bucket list. Independent entity — an item exists with or without a linked place or visit. Categories are distinct: food is food, drink is drink, activity is activity.

```sql
CREATE TYPE wishlist_category AS ENUM ('food', 'drink', 'dessert', 'snack', 'activity', 'other');
CREATE TYPE wishlist_status AS ENUM ('want_to_try', 'tried', 'skipped');

CREATE TABLE wishlist_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           VARCHAR(255) NOT NULL,
    category        wishlist_category NOT NULL DEFAULT 'food',
    notes           TEXT,
    priority        INTEGER DEFAULT 0,
    status          wishlist_status NOT NULL DEFAULT 'want_to_try',
    linked_place_id UUID REFERENCES places(id) ON DELETE SET NULL,
    linked_visit_id UUID REFERENCES place_visits(id) ON DELETE SET NULL,
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_wishlist_items_category ON wishlist_items(category);
CREATE INDEX idx_wishlist_items_status ON wishlist_items(status);
CREATE INDEX idx_wishlist_items_place ON wishlist_items(linked_place_id);
```

### timeline_events

Standalone timeline markers. Can optionally link to a moment or a place.

```sql
CREATE TABLE timeline_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    title           VARCHAR(255) NOT NULL,
    description     TEXT,
    event_date      DATE NOT NULL,
    event_time      TIME,
    location        TEXT,
    category        VARCHAR(50),
    icon            VARCHAR(50),
    color           VARCHAR(7),
    image_path      TEXT,
    linked_moment_id UUID REFERENCES moments(id) ON DELETE SET NULL,
    linked_place_id UUID REFERENCES places(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### holidays

```sql
CREATE TABLE holidays (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date            DATE NOT NULL,
    name            VARCHAR(255) NOT NULL,
    type            VARCHAR(50) NOT NULL,
    year            INTEGER NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(date)
);
```

## Design Decisions

### Moment Primary Location vs. Multi-Place

A moment has dual location support:
- **`location_place_id`** — Optional primary location on the `moments` table itself. Simple: one place per moment. User searches and selects from existing Map places.
- **`moment_places`** — Many-to-many join for complex travel posts referencing multiple places.

Both can coexist. Example: a "Bandung Day 1" moment has `location_place_id = Braga` (the main destination) and `moment_places` links to Braga, Sudirman Street, and Kopi Toko Djawa (all places visited).

### Separate Food, Drink, Activity Categories

Categories are distinct types with their own values:

| Category | Examples |
|----------|----------|
| `food` | Salmon Mentai Roll, Nasi Goreng |
| `drink` | Cold Brew, Matcha Latte |
| `dessert` | Matcha Parfait, Ice Cream |
| `snack` | Potato Chips, Edamame |
| `activity` | Ferris Wheel, Bowling |
| `other` | Anything else |

Food and drink are not combined. This applies to both `wishlist_items.category` and `place_visit_items.category`.

### Generic delete_requests

Uses `entity_type` + `entity_id` instead of entity-specific foreign keys for extensibility. Application logic validates entity existence.

### Places Wishlist vs. Food & Drink Wishlist

| Aspect | Places Wishlist | Food & Drink/Activity Wishlist |
|--------|----------------|-------------------------------|
| Source | `places` with `status = 'wishlist'` or `'planned'` | `wishlist_items` table |
| Map presence | Yes | No |
| Lifecycle | wishlist → planned → visited → favorite/skipped | want_to_try → tried → skipped |

## Migration from Supabase

| Supabase | Target | Notes |
|----------|--------|-------|
| `moments.id` (VARCHAR) | `moments.id` (UUID) | Generate new UUIDs |
| `moments.images` (JSONB) | `moment_images` table | Normalize |
| `users.password` (TEXT) | `users.password_hash` (VARCHAR) | bcrypt hash |
| `trash` (table) | `moments.deleted_at` (column) | Soft delete on moments |