-- 0014: store track-to-calendar flag in edit history snapshots
ALTER TABLE post_edit_history ADD COLUMN IF NOT EXISTS previous_track_to_calendar boolean;