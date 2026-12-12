# Status Feed Feature Design

**Goal:** Add Facebook-style home feed with unified posts (status updates + calendar moments), auto-track to calendar with toggle, reactions/comments, place mentions (@PlaceName).

**Architecture:** Separate `feed_posts` table for status posts (simple: text + photos). Unified home feed aggregates both feed_posts + moments by `createdAt` descending. Calendar view remains filtered by `dateKey`. Place mentions auto-parsed to links + auto-create place_visits if tracked.

**Tech Stack:** SvelteKit 5 + Hono + PostgreSQL 16 + Drizzle ORM

**Spec:** This document

---

## Product Requirements

### Users
- **Members**: Create status posts, like/react, comment, see unified feed
- **Admins**: Manage approvals, see all feeds
- **Public**: Landing page (login link only)

### Non-Goals
- Comments threading; flat replies only
- Notifications
- Share/repost
- Stories/ephemeral content

### Assumptions
- Status posts have no dateKey (always today's creation date)
- Moments stay tied to dateKey for calendar view
- Reactions = emoji picker (👍 ❤️ 😂 😮 😢 😡)

---

## Database Schema Changes

### New Tables

#### `feed_posts`
```
id: uuid (PK)
user_id: uuid (FK → users, NOT NULL)
content: text (NOT NULL, 1-500 chars)
created_at: timestamp (default now())
updated_at: timestamp (default now())
deleted_at: timestamp (nullable, soft delete)
deleted_by: uuid (FK → users, nullable)
track_to_calendar: boolean (default true)
place_id: uuid (FK → places, nullable, @PlaceName mention)
place_mention: text (nullable, raw @PlaceName text parsed from content)
photos: jsonb (array of {url, caption}, max 5)
```
**Visibility:** Auth-only (members only). No visibility column — API checks `authenticated` before serving.

#### `post_reactions`
```
id: uuid (PK)
post_id: uuid (FK → feed_posts, NOT NULL)
user_id: uuid (FK → users, NOT NULL)
emoji: varchar(10) (👍 ❤️ 😂 😮 😢 😡, NOT NULL)
created_at: timestamp (default now())
UNIQUE(post_id, user_id, emoji) — user can react with each emoji once per post
```

#### `user_approvals`
```
id: uuid (PK)
user_id: uuid (FK → users, NOT NULL)
oauth_id: varchar (Google OAuth sub, NOT NULL UNIQUE)
oauth_email: varchar (NOT NULL)
status: enum ('pending', 'approved', 'rejected') (default 'pending')
requested_at: timestamp (default now())
approved_by: uuid (FK → users, nullable, admin who approved)
approved_at: timestamp (nullable)
rejection_reason: text (nullable)
```

#### `oauth_accounts`
```
id: uuid (PK)
user_id: uuid (FK → users, NOT NULL)
provider: varchar (default 'google')
oauth_id: varchar (OAuth sub, NOT NULL)
oauth_email: varchar (NOT NULL)
created_at: timestamp (default now())
UNIQUE(provider, oauth_id)
```

### Modified Tables

#### `users` - ADD COLUMNS
- `oauth_enabled: boolean (default false)` — user set up Google OAuth
- `approval_status: enum ('approved', 'pending', 'rejected') (default 'approved')` — backward compat: existing users approved

#### `invites` - REMOVE (DELETE TABLE)
Replaced by OAuth + user_approvals flow.

#### `moments` - ADD COLUMN
- `track_from_post: uuid (FK → feed_posts, nullable)` — moment auto-created from post with track_to_calendar=true

---

## API Endpoints

### Feed
- `GET /api/feed` — list feed_posts + moments (unified, paginated)
  - Query: `limit=20&offset=0`
  - Response: `[{type: 'post', data: {...}}, {type: 'moment', data: {...}}]` sorted by createdAt DESC
  - Auth: members only
- `POST /api/feed/posts` — create status post
  - Body: `{content, track_to_calendar, place_mention?, photos[]}`
  - Return: created post with auto-parsed place_id + auto-created moment if track=true
- `PATCH /api/feed/posts/:id` — edit post (owner/admin only)
- `DELETE /api/feed/posts/:id` — soft delete post (owner/admin only)

### Reactions
- `POST /api/feed/posts/:id/reactions` — add reaction
  - Body: `{emoji: '👍'}`
  - Idempotent: replace if user already reacted with that emoji
- `DELETE /api/feed/posts/:id/reactions/:emoji` — remove user's reaction

### Auth Flow (Google OAuth + Approval)
- `GET /auth/oauth/google` — start Google OAuth flow
- `GET /auth/oauth/google/callback?code=...&state=...` — OAuth callback
  - Create user_approvals entry with status='pending'
  - Admin must approve before user can use app
- `POST /auth/oauth/approve/:approvalId` — admin approves user (admin only)
- `POST /auth/oauth/reject/:approvalId` — admin rejects user (admin only)

### Admin
- `GET /api/admin/approvals` — list pending user approvals
- `PATCH /api/admin/users/:id/approval` — set approval status

---

## UI Changes

### Landing Page (Public)
- Hero + login link (traditional + Gmail button)
- No feed visible

### Login Page
- Traditional email/password OR Gmail button
- If Gmail: show "approval pending" state if user_approvals.status='pending'

### Home Feed Page (Members Only)
- Unified timeline: status posts + moments mixed
- Each item shows:
  - **Post**: author, text, photos, @PlaceName link, track icon, reactions (count + user emoji), created_at
  - **Moment**: author, title, photos, rating, place, reactions, created_at
- Create button: "New post" → modal with text field + photo upload + toggle "track to calendar" + @Place mention field
- React button: emoji picker

### Calendar Page
- Same as before: filtered moments by dateKey
- NEW: Show "X posts today" badge if feed_posts exist for that date

---

## Implementation Flow

### Post Creation → Auto-Track
1. User creates post with `content`, `track_to_calendar=true`, optional `place_mention="@PlaceName"`
2. API parses `@PlaceName` → find or create place → set `place_id`
3. If `track_to_calendar=true`:
   - Create moment with `title=content[:50]`, `dateKey=today`, `location_place_id=place_id?`, `track_from_post=post.id`, `visibility='public'`
   - Moment is queryable by any authenticated member (moments table filters by auth)
4. Return post + created moment

### Place Mention Parsing
- Regex: `/@([A-Za-z\s\-\.]+)/` → extract PlaceName
- Lookup: `SELECT id FROM places WHERE LOWER(name) = LOWER(PlaceName)`
- If not found: create place with `name=PlaceName`, `type='user_created'`
- Replace `@PlaceName` in HTML with `<a href="/map?place_id=...">@PlaceName</a>`

### Feed Query
```sql
SELECT 
  'post' as type, feed_posts.id, feed_posts.user_id, feed_posts.content, 
  feed_posts.created_at, feed_posts.photos, place.name as place_name,
  reactions (count + emoji array), users.username
FROM feed_posts
LEFT JOIN places ON feed_posts.place_id = places.id
LEFT JOIN users ON feed_posts.user_id = users.id
WHERE feed_posts.deleted_at IS NULL
UNION ALL
SELECT 
  'moment' as type, moments.id, moments.user_id, moments.title, 
  moments.created_at, moments_photos.photos, places.name as place_name,
  reactions (count + emoji array), users.username
FROM moments
LEFT JOIN places ON moments.location_place_id = places.id
LEFT JOIN users ON moments.user_id = users.id
WHERE moments.deleted_at IS NULL
ORDER BY created_at DESC
LIMIT 20
```

---

## OAuth + Approval Flow

### User Signup (Google)
1. User clicks "Sign up with Google"
2. Redirect to Google OAuth → user grants permission → callback
3. API extracts oauth_id + oauth_email
4. Create `users` entry with `approval_status='pending'`
5. Create `user_approvals` entry with status='pending', requested_at=now
6. User sees: "Your account is awaiting admin approval. Check back soon."
7. Frontend shows login blocked until `user_approvals.status='approved'`

### Admin Approval
1. Admin logs in → sees "Pending Approvals" panel
2. Clicks approve → `PATCH /api/admin/approvals/:id` with status='approved'
3. User can now login

### Fallback: Traditional Email + Password
- Existing system: users created by admin via invite still work
- These bypass approval (approval_status='approved' by default)
- OAuth users require explicit admin action

---

## Security & Validation

### Input Validation
- POST content: 1-500 chars, no HTML
- Photos: max 5, max 10MB each, whitelist image/* MIME
- Place mention: alphanumeric + spaces + hyphens + dots, max 100 chars
- Emoji: exactly one char from allowed list

### Auth
- Feed posts: owner/admin can modify; others can only read + react
- Reactions: authenticated users only
- Admin endpoints: admin role required

### Soft Deletes
- feed_posts: set deleted_at + deleted_by on delete
- moments (existing): continue as-is
- Reactions: hard delete (reversible via API version)

---

## Removal: Invites Table

**Rationale:** Replaced by Gmail OAuth + admin approvals. Invitation codes are no longer needed.

**Migration:**
- Keep `invites` table in schema for backward compat (no code references it after OAuth added)
- API: remove GET /api/invites, POST /api/invites endpoints
- Frontend: remove invite-code entry page

---

## Remaining Open Questions
- Reactions hard-delete or soft-delete?
- Place name matching: exact case-insensitive or fuzzy (Levenshtein)?
- Maximum photos per post: 5 or 10?
