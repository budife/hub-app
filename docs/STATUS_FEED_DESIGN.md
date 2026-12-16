# Status Feed Feature Design

**Goal:** Facebook-style home feed with unified posts (status updates + calendar moments), auto-track to calendar with toggle, reactions, replies, place mentions, notifications.

**Architecture:** Separate `feed_posts` table for status posts (text + photos). Unified home feed aggregates `feed_posts` + `moments` by `createdAt` descending. Calendar view filters by `dateKey`. Place mentions are stored as raw text (`place_mention`) — no `places` table exists.

**Tech Stack:** SvelteKit 5 (runes) + Hono + PostgreSQL 16 + Drizzle ORM

---

## Product Requirements

### Users
- **Members**: Create status posts, react, reply, see unified feed
- **Admins**: Manage approvals, users, posts
- **Public**: Landing page (login link only), public profile `/<username>`

### Non-Goals
- Comment threading; flat replies only
- Share/repost
- Stories/ephemeral content

### Assumptions
- Status posts have no dateKey (always today's creation date)
- Moments stay tied to dateKey for calendar view
- Reactions = emoji picker (👍 ❤️ 😂 😮 😢 😡)

---

## Database Schema (actual)

### `feed_posts`
```
id: uuid PK
user_id: uuid NOT NULL (→ users)
content: text NOT NULL
photos: jsonb NOT NULL DEFAULT '[]'
place_id: uuid nullable
place_mention: text nullable
track_to_calendar: boolean NOT NULL DEFAULT true
deleted_at: timestamptz nullable (soft delete)
deleted_by: uuid nullable
created_at: timestamptz NOT NULL DEFAULT now()
updated_at: timestamptz NOT NULL DEFAULT now()
```
No visibility column — the API requires authentication before serving the feed.

### `feed_replies`
```
id: uuid PK
post_id: uuid NOT NULL (→ feed_posts)
user_id: uuid NOT NULL (→ users)
content: text NOT NULL
created_at, updated_at
```
Flat replies only, no threading.

### `post_reactions`
```
id: uuid PK
post_id: uuid NOT NULL (→ feed_posts)
user_id: uuid NOT NULL (→ users)
emoji: varchar(10) NOT NULL
created_at
UNIQUE(post_id, user_id) — one reaction per user per post
```

### `notifications`
```
id: uuid PK
user_id: uuid NOT NULL (→ users)
actor_id: uuid nullable (→ users)
type: varchar(32) NOT NULL
post_id: uuid nullable
reply_id: uuid nullable
partner_user_id: uuid nullable
read_at: timestamptz nullable
created_at: timestamptz NOT NULL DEFAULT now()
```
Types: `post`, `reply`, `mention`, `like`, `relationship_request`, `relationship_accepted`, `relationship_rejected`, `relationship_cancelled`, `relationship_ended`.

**History:** `type` was `varchar(20)` until 2026-12-16, which silently broke every relationship notification: `relationship_accepted` is 21 chars and `relationship_cancelled` is 22, so Postgres raised `22001 value too long` inside `notify()`. Widened to 32 in both schema and live DB.

### `user_approvals`
```
id: uuid PK
user_id: uuid NOT NULL (→ users)
oauth_id: varchar nullable
oauth_email: varchar nullable
status: varchar(20) NOT NULL DEFAULT 'pending'
requested_at, approved_by, approved_at, rejection_reason
```

### `oauth_accounts`
```
id: uuid PK
user_id: uuid NOT NULL (→ users)
provider: varchar DEFAULT 'google'
oauth_id: varchar NOT NULL
oauth_email: varchar NOT NULL
created_at
UNIQUE(provider, oauth_id)
```

### `users` columns relevant to this feature
- `approval_status: varchar(20) NOT NULL DEFAULT 'pending'`
- `oauth_enabled: boolean DEFAULT false`
- `relationship_status: varchar(20) NOT NULL DEFAULT 'none'`
- `partner_user_id`, `partner_request_type`, `partner_since`

### Tables that do **not** exist
- `places` — place mentions are plain text on `feed_posts.place_mention`
- `invites` — table still present with 0 rows, endpoints answer 410 Gone until 2026-12-31

---

## API Endpoints (actual)

### Feed
| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/feed?limit=20&offset=0` | optional | Returns `{ posts, reactions, totals, userReactions, pagination }`. `limit` clamped 1..100 |
| `GET` | `/api/feed/:id` | optional | Single post with reactions |
| `POST` | `/api/feed` | required | Body `{ content, photos?, placeId?, placeMention?, trackToCalendar? }` |
| `PATCH` | `/api/feed/:id` | required | Owner/admin only |
| `DELETE` | `/api/feed/:id` | required | Soft delete (`deleted_at` + `deleted_by`) |
| `GET` | `/api/feed/photos/:kind/:id/:index` | optional | Serves stored photo bytes |

### Reactions & Replies
| Method | Path | Auth |
|---|---|---|
| `POST` | `/api/feed/:id/reactions` | required |
| `DELETE` | `/api/feed/:id/reactions/:emoji` | required |
| `POST` | `/api/feed/:id/replies` | required |
| `GET` | `/api/feed/:id/replies` | required |
| `DELETE` | `/api/feed/:id/replies/:replyId` | required |

### Notifications
| Method | Path | Auth |
|---|---|---|
| `GET` | `/api/notifications?limit=N` | required |
| `POST` | `/api/notifications/read` | required |

### Auth
| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/oauth/status` | Public probe → `{ google: bool }` |
| `GET` | `/api/oauth/google` | Returns `{ authUrl }` or 503 |
| `GET` | `/api/oauth/google/callback` | Sets cookies, redirects to `/feed` or `/pending` |
| `GET` | `/api/admin/approvals` | Admin only |
| `PATCH` | `/api/admin/approvals/:id/approve` | Admin only, sets `approval_status='active'` |
| `PATCH` | `/api/admin/approvals/:id/reject` | Admin only |

---

## UI

### Landing (`/landing`)
- Brand + hero copy
- Google button rendered only when `/api/oauth/status` reports `{ google: true }`
- Links: sign in, create account

### Feed (`/feed`)
- Unified timeline: status posts + moments mixed
- Each post: author, text, photos, place mention, reactions (counts + own state), replies, created_at
- Composer: text, photo upload, "track to calendar" toggle, place mention field

### Calendar (`/calendar`), Review (`/review`), Timeline (`/timeline`), Journey (`/map`)
- Filtered by `dateKey`; moments only

---

## Post Creation → Auto-Track

1. Client `POST /api/feed` with `{ content, photos, placeMention, trackToCalendar }`
2. `validateContent` (length) + `validatePhotos` run in `feed-posts.service.ts`
3. Post inserted; `placeMention` stored as raw text (no place lookup)
4. `notifyPostCreated` fans out notifications to mentioned users
5. If `trackToCalendar !== false`, `syncPostToCalendar(userId, post, 'create')` mirrors the post into `moments`

---

## Feed Query

`feed-posts.repository.ts::findAllForFeed` selects `feed_posts` joined to `users` for author name/avatar, filters `deleted_at IS NULL`, orders `created_at DESC`, plus a `count()` for pagination. Reactions are aggregated separately in `decorateRows()`.

---

## Security & Validation

- Post content: length validated server-side; no HTML rendering of raw input
- Photos: MIME whitelist `image/*`, size cap enforced on upload
- Reactions: one per user per post (unique constraint), emoji from fixed list
- Auth: feed create/update/delete owner-or-admin; admin endpoints require `role='admin'`
- Soft deletes: `feed_posts` sets `deleted_at` + `deleted_by`; reactions hard-delete
- Rate limiting on credential endpoints only (`api/src/middleware/rate-limit.ts`), keyed on the **last** `X-Forwarded-For` entry

---

## Known Gaps

- No automated tests in the repo (0 test files)
- `places` concept was never implemented; `feed_posts.place_id` is unused
- `oauth_accounts` is empty — Google OAuth is not configured in production
