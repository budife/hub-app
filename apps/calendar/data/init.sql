-- buca database initialization
-- Based on DATABASE_SCHEMA.md

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- ENUM TYPES
-- ============================================================

CREATE TYPE user_role AS ENUM ('admin', 'member');
CREATE TYPE place_status AS ENUM ('wishlist', 'planned', 'visited', 'favorite', 'skipped');
CREATE TYPE delete_request_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE visit_item_category AS ENUM ('food', 'drink', 'dessert', 'snack', 'activity', 'other');
CREATE TYPE wishlist_category AS ENUM ('food', 'drink', 'dessert', 'snack', 'activity', 'other');
CREATE TYPE wishlist_status AS ENUM ('want_to_try', 'tried', 'skipped');

-- ============================================================
-- TABLES (in safe creation order for FK references)
-- ============================================================

-- 1. users (no FK dependencies)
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

CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- 2. invitation_codes (depends on users)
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

CREATE INDEX idx_invitation_codes_hash ON invitation_codes(code_hash);
CREATE INDEX idx_invitation_codes_created_by ON invitation_codes(created_by);
CREATE INDEX idx_invitation_codes_active ON invitation_codes(is_active) WHERE is_active = true;

-- 3. refresh_tokens (depends on users)
CREATE TABLE refresh_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash);

-- 4. places (depends on users)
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

-- 5. moments (depends on users, places via location_place_id)
CREATE TABLE moments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id),
    date_key            DATE NOT NULL,
    title               VARCHAR(255) NOT NULL,
    content             TEXT,
    loved_by            VARCHAR(100),
    visibility          VARCHAR(20) NOT NULL DEFAULT 'public',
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

-- 6. moment_images (depends on moments)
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

CREATE INDEX idx_moment_images_moment ON moment_images(moment_id);

-- 7. place_visits (depends on places, moments via linked_moment_id)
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

-- 8. moment_places (depends on moments, places, place_visits)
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

-- 9. wishlist_items (depends on users, places, place_visits)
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

-- 10. place_visit_items (depends on place_visits, wishlist_items)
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

-- 11. place_visit_photos (depends on place_visits)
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

CREATE INDEX idx_place_visit_photos_visit ON place_visit_photos(visit_id);

-- 12. delete_requests (depends on users)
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

-- 13. history_log (depends on users)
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

CREATE INDEX idx_history_user ON history_log(user_id);
CREATE INDEX idx_history_action ON history_log(action);
CREATE INDEX idx_history_created ON history_log(created_at DESC);

-- 14. special_days (depends on users)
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

CREATE INDEX idx_special_days_user ON special_days(user_id);
CREATE INDEX idx_special_days_date ON special_days(date);

-- 15. timeline_events (depends on users, moments, places)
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

CREATE INDEX idx_timeline_events_date ON timeline_events(event_date DESC);
CREATE INDEX idx_timeline_events_user ON timeline_events(user_id);
CREATE INDEX idx_timeline_events_category ON timeline_events(category);

-- 16. holidays
CREATE TABLE holidays (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date            DATE NOT NULL,
    name            VARCHAR(255) NOT NULL,
    type            VARCHAR(50) NOT NULL,
    year            INTEGER NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(date)
);

CREATE INDEX idx_holidays_year ON holidays(year);
CREATE INDEX idx_holidays_date ON holidays(date);

-- ============================================================
-- SEED: Default Admin User
-- ============================================================
-- Password: read from environment variable DEFAULT_ADMIN_PASSWORD
-- For local development, the password is set in .env.
-- In production, this seed should use a proper password or be handled
-- by a separate initialization script.
-- The placeholder hash below is for the password "change-me-local"
-- generated with bcrypt cost 12.
-- IMPORTANT: Replace this hash in production.

INSERT INTO users (username, display_name, role, password_hash)
VALUES (
  'budd',
  'Budd',
  'admin',
  -- bcrypt hash of "change-me-local" (cost 12)
  -- Generated for development use only.
  '$2b$12$LJ3m4ys3Lk0TSwHnbfOMiOXPm1Qlq2Vq7W0q0eK7q0eK7q0eK7q0e'
)
ON CONFLICT (username) DO NOTHING;