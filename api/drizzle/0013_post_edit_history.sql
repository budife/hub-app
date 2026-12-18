-- Post edit history table
CREATE TABLE IF NOT EXISTS post_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  previous_content text NOT NULL,
  previous_place text,
  edited_by uuid NOT NULL,
  edited_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_edit_history_post_id_idx ON post_edit_history(post_id);
CREATE INDEX IF NOT EXISTS post_edit_history_edited_at_idx ON post_edit_history(edited_at);

-- Add edited_at column to feed_posts
ALTER TABLE feed_posts
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;
