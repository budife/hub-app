# Status Feed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Facebook-style home feed with unified posts (status updates + moments), auto-track to calendar, reactions, and place mentions.

**Architecture:** New `feed_posts` table stores status posts. Unified feed aggregates feed_posts + moments by createdAt descending. OAuth + admin approval replaces invites. Place mentions auto-parsed to links + auto-create place_visits if tracked.

**Tech Stack:** SvelteKit 5, Hono, PostgreSQL 16, Drizzle ORM

**Spec:** [/srv/projects/hub-app/docs/STATUS_FEED_DESIGN.md](/srv/projects/hub-app/docs/STATUS_FEED_DESIGN.md)

## Global Constraints

- Auth: JWT 900s access / 7d refresh, existing auth middleware unchanged
- Database: PostgreSQL 16, Drizzle ORM, migrations via db push
- API rate limits: 100 req/min auth, apply to new endpoints
- Soft deletes: deletedAt + deletedBy tracked on all delete ops
- Tests: unit tests for services + repositories, integration tests for feed query
- Photos: max 5 per post, max 10MB each, whitelist image/* MIME
- Content validation: 1-500 chars, no HTML
- No breaking changes to existing moments/calendar endpoints

## Review Focus

- **Place mention parsing and fuzzy matching** — typos in @PlaceName should not silently create duplicates; test exact case-insensitive match first, then report "place not found" to user
- **Auto-track moment creation race condition** — when feed_posts creation triggers moment creation, verify both transactions commit together and moment is queryable before feed response returned
- **Feed query performance** — unified feed aggregates two tables; test with 100+ posts/moments, verify indexed on createdAt and userId
- **OAuth state token rotation** — state tokens must expire and not be reusable; verify each OAuth callback validates fresh state
- **Reactions idempotency** — user clicking react emoji twice should replace first reaction, not duplicate; test UNIQUE constraint enforcement

---

## Task 1: Database Schema — Feed Posts, Reactions, Approvals

**Files:**
- Create: `api/src/db/schema/feed-posts.ts`
- Create: `api/src/db/schema/post-reactions.ts`
- Create: `api/src/db/schema/user-approvals.ts`
- Create: `api/src/db/schema/oauth-accounts.ts`
- Modify: `api/src/db/schema/users.ts` — add oauth_enabled, approval_status
- Modify: `api/src/db/schema/moments.ts` — add track_from_post

**Interfaces:**
- Consumes: Drizzle pgTable, existing places/users/moments schema
- Produces: 
  - `feed_posts` table with PK id, FK user_id, content, photos jsonb, place_id, track_to_calendar, deleted_at, created_at, updated_at
  - `post_reactions` table with PK id, FK post_id, user_id, emoji varchar, UNIQUE(post_id, user_id, emoji)
  - `user_approvals` table with status enum, oauth_id, oauth_email
  - `oauth_accounts` table with oauth_id, oauth_email, FK user_id
  - users.oauth_enabled, users.approval_status
  - moments.track_from_post FK to feed_posts.id

- [ ] **Step 1: Create `api/src/db/schema/feed-posts.ts`**

Define table with columns: id (uuid PK), userId (uuid FK), content (text), photos (jsonb default []), placeId (uuid FK nullable), placeMention (text nullable), trackToCalendar (boolean default true), deletedAt (timestamp nullable), deletedBy (uuid FK nullable), createdAt (timestamp default now), updatedAt (timestamp default now).

- [ ] **Step 2: Create `api/src/db/schema/post-reactions.ts`**

Define table with columns: id (uuid PK), postId (uuid FK to feed_posts.id), userId (uuid FK), emoji (varchar 10), createdAt (timestamp default now), UNIQUE constraint on (postId, userId, emoji).

- [ ] **Step 3: Create `api/src/db/schema/user-approvals.ts`**

Define table with columns: id (uuid PK), userId (uuid FK), oauthId (varchar unique), oauthEmail (varchar), status (varchar enum 'pending'|'approved'|'rejected' default 'pending'), requestedAt (timestamp default now), approvedBy (uuid FK nullable), approvedAt (timestamp nullable), rejectionReason (text nullable).

- [ ] **Step 4: Create `api/src/db/schema/oauth-accounts.ts`**

Define table with columns: id (uuid PK), userId (uuid FK), provider (varchar default 'google'), oauthId (varchar), oauthEmail (varchar), createdAt (timestamp default now), UNIQUE constraint on (provider, oauthId).

- [ ] **Step 5: Modify `api/src/db/schema/users.ts` — add oauth_enabled, approval_status**

Add columns: oauthEnabled (boolean default false), approvalStatus (varchar default 'approved').

- [ ] **Step 6: Modify `api/src/db/schema/moments.ts` — add track_from_post**

Add column: trackFromPost (uuid FK to feed_posts.id nullable).

- [ ] **Step 7: Run Drizzle migration**

Run: `npm run db:push` in api/. Verify migrations apply cleanly to hub-postgres container.
Expected: 4 new tables created, 2 tables modified, indexes on feed_posts.createdAt and feed_posts.userId, indexes on post_reactions UNIQUE constraint.

- [ ] **Step 8: Commit**

```bash
git add api/src/db/schema/*.ts
git commit -m "db: add feed_posts, post_reactions, user_approvals, oauth_accounts tables"
```

---

## Task 2: Repositories — Feed Posts, Reactions, User Approvals

**Files:**
- Create: `api/src/repositories/feed-posts.repository.ts`
- Create: `api/src/repositories/post-reactions.repository.ts`
- Create: `api/src/repositories/user-approvals.repository.ts`
- Create: `api/src/repositories/oauth-accounts.repository.ts`

**Interfaces:**
- Consumes: Drizzle db, feed_posts/post_reactions/user_approvals/oauth_accounts schema
- Produces:
  - `FeedPostsRepository.create(userId, content, photos, placeId, placeMention, trackToCalendar) → FeedPost`
  - `FeedPostsRepository.findById(id) → FeedPost | null`
  - `FeedPostsRepository.findAllForFeed(limit, offset) → {rows: FeedPost[], count: number}`
  - `FeedPostsRepository.update(id, userId, {content, photos, placeMention}) → FeedPost | null` (owner check)
  - `FeedPostsRepository.softDelete(id, userId) → void` (owner check)
  - `PostReactionsRepository.addReaction(postId, userId, emoji) → PostReaction` (upsert)
  - `PostReactionsRepository.removeReaction(postId, userId, emoji) → void`
  - `PostReactionsRepository.findByPost(postId) → PostReaction[]`
  - `UserApprovalsRepository.create(userId, oauthId, oauthEmail) → UserApproval`
  - `UserApprovalsRepository.findPending() → UserApproval[]`
  - `UserApprovalsRepository.updateStatus(id, status, approvedBy) → UserApproval`
  - `OAuthAccountsRepository.create(userId, provider, oauthId, oauthEmail) → OAuthAccount`
  - `OAuthAccountsRepository.findByOAuthId(provider, oauthId) → OAuthAccount | null`

- [ ] **Step 1: Create `api/src/repositories/feed-posts.repository.ts`**

Implement CRUD: create (insert), findById, findAllForFeed (paginated, ordered by createdAt DESC), update (owner only), softDelete (owner only, set deletedAt + deletedBy), findByPlaceId. Use Drizzle db.insert, db.select, db.update, db.delete with eq/desc/limit/offset.

- [ ] **Step 2: Create `api/src/repositories/post-reactions.repository.ts`**

Implement: addReaction (upsert via db.insert with onConflictDoUpdate for UNIQUE), removeReaction (delete where postId + userId + emoji), findByPost (select all reactions for post), findByPostAndUser (select user's reactions for post). Handle emoji as varchar.

- [ ] **Step 3: Create `api/src/repositories/user-approvals.repository.ts`**

Implement: create, findPending (status='pending'), findById, updateStatus (set status + approvedBy + approvedAt). Relations: FK to users, userId.

- [ ] **Step 4: Create `api/src/repositories/oauth-accounts.repository.ts`**

Implement: create (userId, provider, oauthId, oauthEmail), findByOAuthId (provider + oauthId), findByUserId. Keep provider agnostic for future extensions.

- [ ] **Step 5: Run unit tests**

Run: `npm test repositories/feed-posts.repository.test.ts` etc.
Expected: PASS for create, findById, pagination, owner-check on update/delete, softDelete tracking.

- [ ] **Step 6: Commit**

```bash
git add api/src/repositories/{feed-posts,post-reactions,user-approvals,oauth-accounts}.repository.ts
git commit -m "feat: add feed_posts, reactions, user_approvals repositories"
```

---

## Task 3: Services — Feed Posts, Place Mention Parsing, Auto-Track

**Files:**
- Create: `api/src/services/feed-posts.service.ts`
- Create: `api/src/services/place-mention-parser.ts`
- Modify: `api/src/services/moments.service.ts` — add createFromPost

**Interfaces:**
- Consumes: 
  - FeedPostsRepository, PostReactionsRepository
  - PlacesRepository, MomentsRepository
  - PlaceMentionParser
- Produces:
  - `FeedPostsService.createPost(userId, {content, photos, placeMention, trackToCalendar}) → {post: FeedPost, moment?: Moment}`
  - `FeedPostsService.getPost(postId) → FeedPost`
  - `FeedPostsService.listFeed(limit, offset) → {posts: FeedPost[], reactions: {[postId]: ReactionCount}, count: number}`
  - `FeedPostsService.updatePost(userId, postId, {content, photos}) → FeedPost`
  - `FeedPostsService.deletePost(userId, postId) → void`
  - `FeedPostsService.reactToPost(userId, postId, emoji) → PostReaction`
  - `FeedPostsService.unreactToPost(userId, postId, emoji) → void`
  - `PlaceMentionParser.parse(content) → {placeId: uuid | null, cleanedContent: string, placeName?: string}`
  - `MomentsService.createFromPost(post: FeedPost) → Moment` (new)

- [ ] **Step 1: Create `api/src/services/place-mention-parser.ts`**

Implement regex parse: `/@([A-Za-z\s\-\.]+)/` extract PlaceName. Lookup place by exact case-insensitive match via PlacesRepository.findByName. If not found, create place with name=PlaceName, type='user_created'. Return {placeId, cleanedContent (with @PlaceName replaced), placeName}. Test: "went to @Central Park" → find/create place, return cleaned content, placeId.

- [ ] **Step 2: Create `api/src/services/feed-posts.service.ts` — createPost**

createPost(userId, {content, photos, placeMention, trackToCalendar}):
  1. Validate content (1-500 chars, no HTML)
  2. Validate photos (max 5, max 10MB each)
  3. Parse placeMention via PlaceMentionParser → {placeId, cleanedContent}
  4. Create feed_post via repo
  5. If trackToCalendar=true: call MomentsService.createFromPost(post) → moment auto-created
  6. Return {post, moment}

- [ ] **Step 3: Modify `api/src/services/moments.service.ts` — createFromPost**

Add method: createFromPost(post: FeedPost) → Moment. Create moment with title=post.content.substring(0,50), dateKey=today, locationPlaceId=post.placeId, trackFromPost=post.id, visibility='public'. Return created moment.

- [ ] **Step 4: Implement getPost, updatePost, deletePost in FeedPostsService**

getPost: fetch via repo, return post with reaction counts aggregated.
updatePost: owner only, fetch existing, validate new content/photos, update via repo.
deletePost: owner only, softDelete via repo (set deletedAt, deletedBy).

- [ ] **Step 5: Implement reactToPost, unreactToPost in FeedPostsService**

reactToPost(userId, postId, emoji): validate emoji in allowed list, upsert reaction via PostReactionsRepository.addReaction. Return reaction.
unreactToPost(userId, postId, emoji): delete via PostReactionsRepository.removeReaction.

- [ ] **Step 6: Implement listFeed in FeedPostsService**

listFeed(limit=20, offset=0):
  1. Fetch feed_posts paginated, NOT deleted, ordered by createdAt DESC
  2. For each post, aggregate reaction counts: SELECT emoji, COUNT(*) FROM post_reactions WHERE postId = post.id GROUP BY emoji
  3. Return {posts: [...], reactions: {[postId]: [{emoji, count}, ...]}, count: total}

- [ ] **Step 7: Run unit tests**

Run: `npm test services/feed-posts.service.test.ts services/place-mention-parser.test.ts`
Expected: PASS for createPost (place parsing, moment auto-creation), updatePost (owner check), deletePost (soft delete), reactToPost (emoji validation, upsert), listFeed (pagination, reaction aggregation).

- [ ] **Step 8: Commit**

```bash
git add api/src/services/{feed-posts.service.ts,place-mention-parser.ts}
git add api/src/services/moments.service.ts
git commit -m "feat: add feed posts service, place mention parsing, auto-track moments"
```

---

## Task 4: Controllers — Feed Posts API

**Files:**
- Create: `api/src/controllers/feed-posts.controller.ts`
- Modify: `api/src/app.ts` — register routes

**Interfaces:**
- Consumes: FeedPostsService, authenticate middleware, body validation (zod)
- Produces: REST endpoints:
  - GET /api/feed — list unified feed
  - POST /api/feed/posts — create post
  - GET /api/feed/posts/:id — get post
  - PATCH /api/feed/posts/:id — update post
  - DELETE /api/feed/posts/:id — delete post
  - POST /api/feed/posts/:id/reactions — add reaction
  - DELETE /api/feed/posts/:id/reactions/:emoji — remove reaction

- [ ] **Step 1: Create `api/src/controllers/feed-posts.controller.ts`**

Implement endpoints with error handling:

```typescript
// GET /api/feed
async listFeed(c: Context) {
  const userId = c.get('user').sub;
  const limit = parseInt(c.req.query('limit') || '20');
  const offset = parseInt(c.req.query('offset') || '0');
  const result = await feedPostsService.listFeed(limit, offset);
  return c.json({data: result.posts, reactions: result.reactions, pagination: {limit, offset, count: result.count}});
}

// POST /api/feed/posts
async createPost(c: Context) {
  const userId = c.get('user').sub;
  const {content, photos, placeMention, trackToCalendar} = await c.req.json();
  // Validate body schema
  const result = await feedPostsService.createPost(userId, {content, photos, placeMention, trackToCalendar});
  return c.json({data: result}, 201);
}

// PATCH /api/feed/posts/:id
async updatePost(c: Context) {
  const userId = c.get('user').sub;
  const postId = c.req.param('id');
  const {content, photos} = await c.req.json();
  const post = await feedPostsService.updatePost(userId, postId, {content, photos});
  return c.json({data: post});
}

// DELETE /api/feed/posts/:id
async deletePost(c: Context) {
  const userId = c.get('user').sub;
  const postId = c.req.param('id');
  await feedPostsService.deletePost(userId, postId);
  return c.json({message: 'Post deleted'});
}

// POST /api/feed/posts/:id/reactions
async addReaction(c: Context) {
  const userId = c.get('user').sub;
  const postId = c.req.param('id');
  const {emoji} = await c.req.json();
  const reaction = await feedPostsService.reactToPost(userId, postId, emoji);
  return c.json({data: reaction}, 201);
}

// DELETE /api/feed/posts/:id/reactions/:emoji
async removeReaction(c: Context) {
  const userId = c.get('user').sub;
  const postId = c.req.param('id');
  const emoji = c.req.param('emoji');
  await feedPostsService.unreactToPost(userId, postId, emoji);
  return c.json({message: 'Reaction removed'});
}
```

Include zod schema validation for request bodies (content max 500, photos array max 5, emoji in [👍 ❤️ 😂 😮 😢 😡]).

- [ ] **Step 2: Register routes in `api/src/app.ts`**

Add import: `import feedPostsRoutes from './routes/feed-posts.routes'`.
Add: `app.route('/api/feed', feedPostsRoutes)`.

- [ ] **Step 3: Create `api/src/routes/feed-posts.routes.ts`**

Define router and mount controller methods on routes.

- [ ] **Step 4: Test endpoints**

Run: `curl -H "Authorization: Bearer $TOKEN" http://localhost:3001/api/feed` etc.
Expected: 401 without token, 200 with token, 400 on invalid body, 404 on missing post/reaction.

- [ ] **Step 5: Commit**

```bash
git add api/src/controllers/feed-posts.controller.ts api/src/routes/feed-posts.routes.ts api/src/app.ts
git commit -m "feat: add feed posts API endpoints"
```

---

## Task 5: OAuth + Admin Approval — Backend

**Files:**
- Create: `api/src/routes/oauth.routes.ts`
- Create: `api/src/controllers/oauth.controller.ts`
- Create: `api/src/services/oauth.service.ts`
- Create: `api/src/routes/admin.routes.ts`
- Create: `api/src/controllers/admin.controller.ts`
- Modify: `api/src/app.ts` — register routes

**Interfaces:**
- Consumes: 
  - OAuth library (node-oidc-provider or passport-google-oauth20)
  - UserApprovalsRepository, OAuthAccountsRepository, UsersRepository
  - JWT token generation
- Produces:
  - GET /auth/oauth/google — start OAuth flow
  - GET /auth/oauth/google/callback — OAuth callback handler
  - GET /api/admin/approvals — list pending approvals
  - PATCH /api/admin/approvals/:id/approve — approve user
  - PATCH /api/admin/approvals/:id/reject — reject user

- [ ] **Step 1: Set up Google OAuth library**

Install: `npm install passport-google-oauth20` or use Hono's built-in OAuth. Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL in env.

- [ ] **Step 2: Create `api/src/services/oauth.service.ts`**

Implement:
  - `startGoogleOAuth() → {authUrl: string, state: string}` — generate state token, return Google auth URL
  - `handleGoogleCallback(code: string, state: string) → {oauthId, oauthEmail}` — exchange code for token, extract user info, verify state
  - `createOrGetUser(oauthId, oauthEmail) → {user: User, approval: UserApproval}` — find existing oauth_account, or create new user + approval pending

- [ ] **Step 3: Create `api/src/controllers/oauth.controller.ts`**

Implement:
  - GET /auth/oauth/google — call startGoogleOAuth, store state in session/cookie, redirect to Google
  - GET /auth/oauth/google/callback — extract code + state from query, call handleGoogleCallback, call createOrGetUser, return JWT + user (or "approval pending" message if status=pending)

- [ ] **Step 4: Create `api/src/routes/admin.routes.ts` and `api/src/controllers/admin.controller.ts`**

Implement:
  - GET /api/admin/approvals — admin only, return list of pending user_approvals with user info
  - PATCH /api/admin/approvals/:id/approve — admin only, update status='approved', set approvedBy + approvedAt, return approval
  - PATCH /api/admin/approvals/:id/reject — admin only, update status='rejected', set rejectionReason, return approval

Error handling: 403 if not admin, 404 if approval not found.

- [ ] **Step 5: Modify `api/src/middleware/authenticate.ts`**

Add check: if user.approval_status='pending', return 403 with message "Awaiting admin approval".

- [ ] **Step 6: Register routes in `api/src/app.ts`**

Add imports and mount /auth/oauth and /api/admin routes.

- [ ] **Step 7: Test OAuth flow**

Simulate: start flow → capture auth URL → callback with valid code → verify user created with pending approval → admin approves → user can login.
Expected: User account created, approval_status='pending' until admin approves.

- [ ] **Step 8: Commit**

```bash
git add api/src/services/oauth.service.ts api/src/controllers/oauth.controller.ts api/src/routes/oauth.routes.ts
git add api/src/controllers/admin.controller.ts api/src/routes/admin.routes.ts api/src/middleware/authenticate.ts
git commit -m "feat: add OAuth + admin approval flow"
```

---

## Task 6: Frontend — Feed Page Component

**Files:**
- Create: `frontend/src/routes/feed/+page.svelte`
- Create: `frontend/src/routes/feed/+page.ts`
- Create: `frontend/src/lib/components/FeedPost.svelte`
- Create: `frontend/src/lib/components/FeedPostForm.svelte`
- Create: `frontend/src/lib/components/ReactionPicker.svelte`

**Interfaces:**
- Consumes: 
  - api (fetch /api/feed, POST /api/feed/posts, POST /api/feed/posts/:id/reactions)
  - auth (currentUser from $page.data)
- Produces:
  - /feed route showing unified timeline
  - FeedPost component (renders post with author, content, photos, place link, reactions, created_at)
  - FeedPostForm component (text input, photo upload, track-to-calendar toggle, @Place mention)
  - ReactionPicker component (emoji picker dropdown)

- [ ] **Step 1: Create `frontend/src/routes/feed/+page.ts`**

```typescript
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/feed?limit=20&offset=0');
  if (!res.ok) return { posts: [] };
  const { data, reactions } = await res.json();
  return { posts: data, reactions };
};
```

- [ ] **Step 2: Create `frontend/src/lib/components/FeedPostForm.svelte`**

Component with:
- Text input (max 500 chars, live counter)
- Photo upload (max 5 files, preview thumbnails)
- Toggle "Track to calendar"
- @Place mention input (typeahead autocomplete from /api/places)
- Submit button (create post, disable on invalid)

Handle form state, validation, errors, loading.

- [ ] **Step 3: Create `frontend/src/lib/components/FeedPost.svelte`**

Component accepting post data:
- Author name + avatar
- Content (linkify @PlaceName mentions)
- Photos (lightbox/modal on click)
- Place name (clickable link to /map?place_id=...)
- Created at (relative time "5 min ago")
- Reactions (emoji count buttons, ReactionPicker on click)
- Delete button (owner only, confirm)
- Edit button (owner only, opens form)

- [ ] **Step 4: Create `frontend/src/lib/components/ReactionPicker.svelte`**

Component with emoji picker (👍 ❤️ 😂 😮 😢 😡).
On click: POST /api/feed/posts/:id/reactions with emoji.
Show current user's reactions highlighted.
On emoji already reacted: remove reaction instead (toggle).

- [ ] **Step 5: Create `frontend/src/routes/feed/+page.svelte`**

Main feed page:
- FeedPostForm at top
- Infinite scroll or pagination (load more button)
- List of FeedPost components for each post
- Loading state, error state, empty state

```svelte
<script lang="ts">
  import { page } from '$app/state';
  import FeedPostForm from '$lib/components/FeedPostForm.svelte';
  import FeedPost from '$lib/components/FeedPost.svelte';
  
  let { data } = $props();
  let posts = $state(data.posts);
  let reactions = $state(data.reactions);
  let loading = $state(false);
  let offset = $state(20);

  async function loadMore() {
    loading = true;
    const res = await fetch(`/api/feed?limit=20&offset=${offset}`);
    const newData = await res.json();
    posts = [...posts, ...newData.data];
    reactions = {...reactions, ...newData.reactions};
    offset += 20;
    loading = false;
  }

  async function handlePostCreated(event) {
    const { post } = event.detail;
    posts = [post, ...posts];
  }
</script>

<div class="feed">
  <FeedPostForm on:postCreated={handlePostCreated} />
  <div class="posts">
    {#each posts as post (post.id)}
      <FeedPost {post} postReactions={reactions[post.id]} />
    {/each}
  </div>
  {#if loading}
    <p>Loading...</p>
  {:else}
    <button on:click={loadMore}>Load more</button>
  {/if}
</div>

<style>
  .feed { max-width: 600px; margin: 0 auto; padding: 1rem; }
  .posts { display: flex; flex-direction: column; gap: 1rem; }
</style>
```

- [ ] **Step 6: Update navigation — add Feed link**

Modify `frontend/src/routes/+layout.svelte` links to include `/feed`.

- [ ] **Step 7: Test feed page**

Navigate to /feed (authenticated), verify posts load, create post works, reactions work, delete works.
Expected: Posts display, form validates, reactions update live, place mentions are links.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/routes/feed/
git add frontend/src/lib/components/{FeedPost,FeedPostForm,ReactionPicker}.svelte
git add frontend/src/routes/+layout.svelte
git commit -m "feat: add feed page with post creation, reactions, place mentions"
```

---

## Task 7: Frontend — Landing Page + OAuth Login

**Files:**
- Create: `frontend/src/routes/landing/+page.svelte`
- Create: `frontend/src/routes/landing/+page.ts`
- Modify: `frontend/src/routes/+page.svelte` — redirect if logged in
- Modify: `frontend/src/routes/login/+page.svelte` — add Gmail OAuth button
- Create: `frontend/src/lib/components/GoogleLoginButton.svelte`

**Interfaces:**
- Consumes: 
  - /auth/oauth/google (OAuth start)
  - auth store (currentUser)
- Produces:
  - /landing route (public, hero + login/signup buttons)
  - Updated /login with Gmail button
  - GoogleLoginButton component

- [ ] **Step 1: Create `frontend/src/routes/landing/+page.svelte`**

Hero section:
- Title + subtitle ("Your personal feed")
- Call-to-action buttons: "Login" → /login, "Sign up" → /register
- No feed visible

Style simple + clean, responsive mobile.

- [ ] **Step 2: Modify `frontend/src/routes/+page.svelte`**

Add load function that checks auth:
```typescript
export const load: PageLoad = async ({ fetch, parent }) => {
  const { user } = await parent();
  if (!user) {
    throw redirect(303, '/landing');
  }
  throw redirect(303, '/feed');
};
```

- [ ] **Step 3: Create `frontend/src/lib/components/GoogleLoginButton.svelte`**

Button component:
- Google logo + "Sign up with Google" text
- On click: fetch /auth/oauth/google, get authUrl, redirect to Google
- Or: use Google Sign-In library (google-sign-in button)

- [ ] **Step 4: Modify `frontend/src/routes/login/+page.svelte`**

Add GoogleLoginButton below email/password form.

- [ ] **Step 5: Handle OAuth callback**

Create `frontend/src/routes/oauth/callback/+page.ts`:
```typescript
export const load: PageLoad = async ({ url, fetch }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  
  const res = await fetch('/auth/oauth/google/callback', {
    method: 'POST',
    body: JSON.stringify({ code, state }),
    credentials: 'include',
  });
  
  if (!res.ok) {
    return { error: 'OAuth failed' };
  }
  
  const { user, approval } = await res.json();
  if (approval.status === 'pending') {
    return { message: 'Your account is awaiting admin approval' };
  }
  
  throw redirect(303, '/feed');
};
```

- [ ] **Step 6: Test OAuth flow**

Click Gmail button → Google auth → callback with code → user created with pending approval → message shown.
Expected: User can see "approval pending" message until admin approves.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/routes/landing/ frontend/src/routes/oauth/
git add frontend/src/lib/components/GoogleLoginButton.svelte
git add frontend/src/routes/login/+page.svelte frontend/src/routes/+page.svelte
git commit -m "feat: add landing page and OAuth login flow"
```

---

## Task 8: Frontend — Admin Approval Panel

**Files:**
- Create: `frontend/src/routes/admin/approvals/+page.svelte`
- Create: `frontend/src/routes/admin/approvals/+page.ts`
- Modify: `frontend/src/routes/+layout.svelte` — add Admin menu (admin only)

**Interfaces:**
- Consumes: 
  - GET /api/admin/approvals
  - PATCH /api/admin/approvals/:id/approve
  - PATCH /api/admin/approvals/:id/reject
  - auth (admin role check)
- Produces: 
  - /admin/approvals route (admin only)
  - ApprovalCard component (pending user card with approve/reject buttons)

- [ ] **Step 1: Create `frontend/src/routes/admin/approvals/+page.ts`**

```typescript
export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/admin/approvals');
  if (!res.ok) return { approvals: [] };
  const { data } = await res.json();
  return { approvals: data };
};
```

- [ ] **Step 2: Create `frontend/src/routes/admin/approvals/+page.svelte`**

List pending approvals:
- For each: email, oauth_email, requested_at
- Buttons: Approve (green), Reject (red)
- On approve/reject: PATCH endpoint, update UI, remove from list

Add error/success feedback.

- [ ] **Step 3: Modify `frontend/src/routes/+layout.svelte`**

Add admin-only dropdown menu item linking to /admin/approvals.

- [ ] **Step 4: Test admin panel**

Login as admin → see /admin/approvals → list shows pending users → click approve → user moves to approved status, can now login.
Expected: Admin can approve/reject users.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/admin/approvals/
git add frontend/src/routes/+layout.svelte
git commit -m "feat: add admin user approval panel"
```

---

## Task 9: Integration Tests + Bug Fixes

**Files:**
- Create: `tests/integration/feed-unified.test.ts`
- Create: `tests/integration/oauth-approval.test.ts`
- Modify: `.github/workflows/test.yml` — ensure integration tests run

**Interfaces:**
- Consumes: 
  - Running app (api + frontend)
  - Database with test data
- Produces: 
  - Test suite verifying unified feed, OAuth, place mentions, reactions, auto-track

- [ ] **Step 1: Write unified feed integration test**

Scenario:
1. Create user A, user B
2. User A creates post with @PlaceName mention, track_to_calendar=true
3. Verify feed_post created, moment auto-created, place_id set
4. User B reacts with 👍
5. Verify reaction stored, GET /api/feed shows post + reaction count
6. Verify moment queryable in calendar view

- [ ] **Step 2: Write OAuth + approval integration test**

Scenario:
1. Start Google OAuth flow → capture code
2. Call callback with code → user_approvals created with status='pending'
3. Verify user cannot login (gets 403 "awaiting approval")
4. Admin approves user
5. Verify user can now login

- [ ] **Step 3: Run integration tests**

Run: `npm run test:integration`
Expected: All tests pass.

- [ ] **Step 4: Fix bugs found during testing**

Address any failures (race conditions, validation errors, missing error handling).

- [ ] **Step 5: Commit**

```bash
git add tests/integration/
git add .github/workflows/
git commit -m "test: add integration tests for feed, OAuth, approvals"
```

---

## Task 10: Deprecation — Invites Endpoints Removal

**Files:**
- Modify: `api/src/app.ts` — comment out or remove invites route registration
- Modify: `frontend/src/routes/profile/+page.svelte` — remove invite management UI
- Modify: `frontend/src/routes/register/+page.svelte` — remove invite token verification

**Interfaces:**
- Consumes: Existing invites code paths
- Produces: Cleaned-up API (invites endpoints no longer serve requests)

- [ ] **Step 1: Comment out invites route in `api/src/app.ts`**

Change: `app.route('/api/invites', invitesRoutes);` → `// DEPRECATED: invites replaced by OAuth + admin approval`

- [ ] **Step 2: Remove invites UI from profile**

Delete invite generation/list section from /profile page.

- [ ] **Step 3: Remove invites from register**

Delete invite token input + verification from /register page. Keep traditional email/password + Gmail options only.

- [ ] **Step 4: Test that invites endpoints return 404**

Curl: `curl -X GET http://localhost:3001/api/invites` → 404 expected.

- [ ] **Step 5: Commit**

```bash
git add api/src/app.ts frontend/src/routes/profile/+page.svelte frontend/src/routes/register/+page.svelte
git commit -m "deprecate: remove invites API and UI, use OAuth + admin approval"
```

---

## Task 11: Deployment — Docker + Env Config

**Files:**
- Modify: `.env.production` — add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL
- Modify: `.env.example` — add new env vars with descriptions
- Modify: `docker-compose.prod.yml` — verify Hono + SvelteKit containers can access new endpoints

**Interfaces:**
- Consumes: 
  - Google OAuth credentials (from Google Cloud Console)
  - Existing Docker setup
- Produces: 
  - Prod deployment ready with OAuth configured

- [ ] **Step 1: Set up Google OAuth credentials**

Go to Google Cloud Console → create OAuth 2.0 credentials → save CLIENT_ID, CLIENT_SECRET.
Set redirect URI: https://api.hub.budd.my.id/auth/oauth/google/callback

- [ ] **Step 2: Update `.env.production`**

Add: 
```
GOOGLE_CLIENT_ID=<id>
GOOGLE_CLIENT_SECRET=<secret>
GOOGLE_CALLBACK_URL=https://api.hub.budd.my.id/auth/oauth/google/callback
```

- [ ] **Step 3: Update `.env.example`**

Add same vars with placeholder values and comments.

- [ ] **Step 4: Test prod deployment**

Run: `docker compose -f docker-compose.prod.yml up`
Verify: app starts, OAuth endpoints accessible, database migrations applied.

- [ ] **Step 5: Commit**

```bash
git add .env.example docker-compose.prod.yml
git commit -m "deploy: add Google OAuth config, update env"
```

---

## Task 12: Final Verification + Documentation

**Files:**
- Modify: `README.md` — add feed feature section
- Modify: `API_DESIGN.md` — document new endpoints
- Create: `docs/FEED_USAGE.md` — user guide

**Interfaces:**
- Consumes: Completed implementation
- Produces: Up-to-date docs

- [ ] **Step 1: Update `README.md`**

Add "Status Feed" section: What it is, how to use (create post, react, mentions, auto-track).

- [ ] **Step 2: Update `API_DESIGN.md`**

Document endpoints: 
  - GET /api/feed
  - POST /api/feed/posts
  - POST /api/feed/posts/:id/reactions
  - GET /api/admin/approvals
  - PATCH /api/admin/approvals/:id/approve

Include request/response examples, error codes.

- [ ] **Step 3: Create `docs/FEED_USAGE.md`**

User guide: How to create posts, mention places, track to calendar, react, admin approval flow.

- [ ] **Step 4: Final smoke test**

Run app end-to-end:
1. Land on /landing
2. Sign up with Gmail → approval pending message
3. Admin login → approve user
4. Regular user login → redirected to /feed
5. Create post with @Place mention, track=true
6. Verify moment auto-created in calendar
7. React to post
8. Verify place mention is link

Expected: All flows work, no errors, clean UI.

- [ ] **Step 5: Commit**

```bash
git add README.md API_DESIGN.md docs/FEED_USAGE.md
git commit -m "docs: add status feed documentation"
```

---

## Execution Notes

- Each task is independent but tasks 2-4 build on task 1 (schema)
- Task 5 (OAuth) can run in parallel with tasks 2-4 (feed posts)
- Tasks 6-8 (frontend) depend on tasks 2-5 (backend APIs)
- Task 9 (tests) validates all prior tasks
- Tasks 10-12 are cleanup/deployment, run after all core functionality verified

**Recommended order:** 1 → (2,3,4,5 parallel) → (6,7,8 parallel) → 9 → 10 → 11 → 12
