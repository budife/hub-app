ALTER TABLE users
  ADD COLUMN IF NOT EXISTS relationship_status varchar(20) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS partner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS partner_since date,
  ADD COLUMN IF NOT EXISTS partner_request_type varchar(20),
  ADD COLUMN IF NOT EXISTS partner_request_since date;

CREATE INDEX IF NOT EXISTS users_partner_user_id_idx ON users(partner_user_id);

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS partner_user_id uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS notifications_partner_user_id_idx ON notifications(partner_user_id);
