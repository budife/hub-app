-- Store coordinates on feed posts for map pins
ALTER TABLE feed_posts
  ADD COLUMN IF NOT EXISTS place_lat double precision,
  ADD COLUMN IF NOT EXISTS place_lng double precision;

-- Index for map queries that filter posts by coordinates
CREATE INDEX IF NOT EXISTS feed_posts_place_coords_idx
  ON feed_posts (place_lat, place_lng)
  WHERE place_lat IS NOT NULL;