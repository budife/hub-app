<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import PageContainer from '#lib/components/PageContainer.svelte';
  import FeedPostForm from '#lib/components/FeedPostForm.svelte';
  import FeedPost from '#lib/components/FeedPost.svelte';
  import { feed } from '#lib/api';
  import { onRealtime } from '#lib/realtime';
  import { onMount } from 'svelte';
  import { ensureAuth } from '../../lib/auth';
  import { goto } from '$app/navigation';
  import { userStore } from '#lib/auth';

  let { data }: { data: PageData } = $props();

  let posts = $state(data.posts || []);
  let reactions = $state(data.reactions || {});
  // Per-post user reaction lists (for Like button active state).
  // key = postId, value = array of emoji strings the current user has reacted with.
  let userReactions = $state<Record<string, string[]>>(data.userReactions || {});
  // Server-computed unique-user totals per post.
  let reactionTotals = $state<Record<string, number>>(data.totals || {});
  let pagination = $state(data.pagination || {});
  let loading = $state(false);
  let error = $state(data.error || '');
  let upcomingEvents = $state<any[]>([]);
  let summary = $state({ posts: 0, places: 0, photos: 0 });

  async function handlePostCreated(post: any) {
    posts = [post, ...posts];
    pagination.count = (pagination.count || 0) + 1;
  }

  async function handleReact(postId: string, emoji: string) {
    try {
      const result = await feed.react(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        userReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      error = `Failed to react: ${e.message}`;
    }
  }

  async function handleUnreact(postId: string, emoji: string) {
    try {
      const result = await feed.unreact(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        userReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      error = `Failed to remove reaction: ${e.message}`;
    }
  }

  async function handleReply(postId: string, replyText: string) {
    // FeedPost component already POSTs the reply. Parent just bumps the
    // refresh flag so FeedPost's useEffect re-fetches replies for that post.
    const postIdx = posts.findIndex((p: any) => p.id === postId);
    if (postIdx >= 0) {
      posts[postIdx] = { ...posts[postIdx], _replyRefresh: (posts[postIdx]._replyRefresh || 0) + 1 };
    }
  }

  async function handleDelete(postId: string) {
    try {
      await feed.remove(postId);
      posts = posts.filter((p: any) => p.id !== postId);
      pagination.count = Math.max(0, (pagination.count || 0) - 1);
    } catch (e: any) {
      error = `Failed to delete: ${e.message}`;
      throw e;
    }
  }

  async function loadMore() {
    if (loading) return;
    loading = true;
    try {
      const newOffset = (pagination.offset || 0) + (pagination.limit || 20);
      const result = await feed.list(pagination.limit || 20, newOffset);
      posts = [...posts, ...result.posts];
      reactions = { ...reactions, ...result.reactions };
      userReactions = { ...userReactions, ...(result.userReactions || {}) };
      reactionTotals = { ...reactionTotals, ...(result.totals || {}) };
      pagination = result.pagination;
    } catch (e: any) {
      error = `Failed to load more: ${e.message}`;
    } finally {
      loading = false;
    }
  }

  // Someone else posted: prepend the new post immediately (no refresh needed).
  async function refreshTop() {
    if (loading) return;
    try {
      const result = await feed.list(5, 0);
      const fresh = result.posts || [];
      const ids = new Set(fresh.map((p: any) => p.id));
      posts = [...fresh, ...posts.filter((p: any) => !ids.has(p.id))];
      reactions = { ...result.reactions, ...reactions };
      userReactions = { ...(result.userReactions || {}), ...userReactions };
      reactionTotals = { ...(result.totals || {}), ...reactionTotals };
      if (result.pagination?.count != null) {
        pagination = { ...pagination, count: result.pagination.count };
      }
    } catch {
      /* transient; next event or poll picks it up */
    }
  }

  async function bootstrap() {
    const params = new URLSearchParams(page.url.search);
    const limit = Number(params.get('limit') || 20);
    const offset = Number(params.get('offset') || 0);
    const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!r.ok) {
      goto(`/login?redirect=${encodeURIComponent(page.url.pathname + page.url.search)}`);
      return;
    }
    const [meRes, feedRes] = await Promise.all([
      fetch('/api/auth/me', { credentials: 'include' }),
      feed.list(limit, offset),
    ]);
    if (meRes.ok) userStore.set((await meRes.json()).data);
    if (feedRes.ok) {
      const j = await feedRes.json();
      posts = j.posts || [];
      reactions = j.reactions || {};
      userReactions = j.userReactions || {};
      reactionTotals = j.totals || {};
      pagination = j.pagination || pagination;
    } else {
      error = 'Failed to load feed';
    }
  }

  async function loadSidebar() {
    const user = await ensureAuth();
    if (!user) return;
    try {
      const [postsRes, feedRes] = await Promise.all([
        fetch('/api/posts?upcoming=1&limit=5'),
        fetch('/api/feed?limit=100'),
      ]);
      if (feedRes.ok) {
        const j = await feedRes.json();
        const fp = j.posts || [];
        summary.posts = j.pagination?.count ?? fp.length;
        const places = new Set(
          fp.map((p: any) => p.placeMention?.replace(/^@/, '')).filter(Boolean)
        );
        summary.places = places.size;
        summary.photos = fp.reduce(
          (n: number, p: any) => n + (p.photos?.length || 0),
          0
        );
      }
      if (postsRes.ok) {
        const j = await postsRes.json();
        upcomingEvents = (j.data || []).filter((ev: any) => ev.date_key).slice(0, 5);
      }
    } catch {
      /* sidebar is non-critical */
    }
  }

  onMount(() => {
    if ((data as any).refreshNeeded) bootstrap();
    loadSidebar();
    return onRealtime('feed', () => refreshTop());
  });
</script>

<div class="feed-page">
  <header class="feed-page-head">
    <h1>Feed</h1>
    <p>Save the Moment · ruang privat</p>
  </header>

  <div class="feed-grid">
    <div class="feed-main">
      {#if error}
        <div class="alert error">{error}</div>
      {/if}

      <FeedPostForm onCreated={handlePostCreated} />

      <div class="posts-list">
        {#if posts.length === 0}
          <p class="empty">No posts yet. Be the first to post!</p>
        {:else}
          {#each posts as post (post.id)}
            <FeedPost
              {post}
              userReactions={userReactions[post.id] || []}
              reactions={reactions[post.id] || {}}
              totalReactionCount={reactionTotals[post.id]}
              onReact={(emoji) => handleReact(post.id, emoji)}
              onUnreact={(emoji) => handleUnreact(post.id, emoji)}
              onDelete={() => handleDelete(post.id)}
              onReply={(text) => handleReply(post.id, text)}
              isOwner={post.userId === data.user?.id}
              currentUser={data.user}
              onEdit={(updated) => {
                posts = posts.map((p: any) => (p.id === updated.id ? { ...p, ...updated } : p));
              }}
            />
          {/each}
        {/if}
      </div>

      {#if posts.length > 0 && (pagination.offset || 0) + (pagination.limit || 20) < pagination.count}
        <div class="load-more-wrap">
          <button class="load-more-btn" onclick={loadMore} disabled={loading}>
            {loading ? 'Loading...' : 'Load more'}
          </button>
        </div>
      {/if}
    </div>

    <aside class="feed-sidebar">
      <section class="side-card">
        <div class="side-head">
          <h2>Agenda Terdekat</h2>
          <a href="/calendar">Calendar</a>
        </div>
        {#if upcomingEvents.length === 0}
          <p class="side-empty">Belum ada agenda terdekat.</p>
        {:else}
          <ul class="event-list">
            {#each upcomingEvents as ev}
              <li class="event-item">
                <span class="date-chip">
                  <strong>{Number(ev.date_key.slice(8, 10))}</strong>
                  <span>{ev.date_key.slice(5, 7).padStart(2, '0')}/{ev.date_key.slice(0, 4)}</span>
                </span>
                <span class="event-body">
                  <span class="event-title">{ev.title}</span>
                  {#if ev.location}<span class="event-location">{ev.location}</span>{/if}
                  {#if ev.is_plan}<span class="event-tag">Plan</span>{/if}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="side-card">
        <div class="side-head">
          <h2>Ringkasan Momen</h2>
        </div>
        <div class="stat-grid">
          <div class="stat">
            <strong>{summary.posts}</strong>
            <span>Postingan</span>
          </div>
          <div class="stat">
            <strong>{summary.places}</strong>
            <span>Tempat</span>
          </div>
          <div class="stat">
            <strong>{summary.photos}</strong>
            <span>Scrapbook</span>
          </div>
        </div>
        <a class="side-link" href="/scrap-book">Buka Scrapbook</a>
      </section>
    </aside>
  </div>
</div>

<style>
  :global(html, body) {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    font-size: 16px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .feed-page {
    width: 100%;
    max-width: 1088px;
    margin: 0 auto;
    padding: 20px;
  }

  .feed-page-head {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin: 0 0 16px;
  }

  .feed-page-head h1 {
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
    margin: 0;
    color: var(--accent);
  }

  .feed-page-head p {
    margin: 0;
    font-size: 12px;
    color: var(--text-dim);
  }

  .feed-grid {
    display: grid;
    grid-template-columns: minmax(0, 672px) 320px;
    gap: 32px;
    align-items: start;
    justify-content: center;
  }

  .feed-main {
    min-width: 0;
    max-width: 672px;
    width: 100%;
  }

  .feed-sidebar {
    position: sticky;
    top: 88px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  .side-card {
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 14px 16px;
    box-shadow: var(--shadow-soft);
  }

  .side-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .side-head h2 {
    font-size: 13px;
    font-weight: 700;
    margin: 0;
    color: var(--text);
  }

  .side-head a {
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
    text-decoration: none;
  }

  .side-empty {
    margin: 0;
    font-size: 12px;
    color: var(--text-dim);
  }

  .event-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .event-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .date-chip {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 42px;
    padding: 4px 6px;
    border-radius: 8px;
    background: var(--accent-bg);
    color: var(--accent);
    line-height: 1.1;
  }

  .date-chip strong {
    font-size: 14px;
  }

  .date-chip span {
    font-size: 9px;
    opacity: 0.8;
  }

  .event-title {
    font-size: 12px;
    font-weight: 500;
    color: var(--text);
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .event-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .event-location {
    font-size: 11px;
    color: var(--text-dim);
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .event-tag {
    font-size: 9px;
    font-weight: 700;
    color: #1d4ed8;
    background: #eff6ff;
    border-radius: 999px;
    padding: 1px 6px;
    align-self: flex-start;
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 12px;
  }

  .stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 10px 6px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .stat strong {
    font-size: 18px;
    font-weight: 700;
    color: var(--text);
  }

  .stat span {
    font-size: 10px;
    color: var(--text-dim);
  }

  .side-link {
    display: block;
    text-align: center;
    font-size: 12px;
    font-weight: 600;
    color: var(--accent);
    text-decoration: none;
    padding: 8px;
    border-radius: 8px;
    background: var(--accent-bg);
  }

  .side-link:hover {
    background: color-mix(in srgb, var(--accent-bg) 70%, white);
  }

  .feed-header {
    margin-bottom: 24px;
  }

  .feed-header h1 {
    font-size: 1.75rem;
    font-weight: 700;
    margin: 0;
    letter-spacing: -0.5px;
  }

  .alert {
    padding: 12px 16px;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 0.9rem;
    line-height: 1.4;
  }

  .alert.error {
    background: #ffebee;
    color: #d32f2f;
    border: 1px solid #ffcdd2;
  }

  .posts-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .empty {
    text-align: center;
    color: #6b7280;
    font-size: 0.9rem;
    padding: 32px 16px;
  }

  .load-more-wrap {
    text-align: center;
    padding: 16px;
  }

  .load-more-btn {
    background: var(--accent);
    color: #fff;
    border: none;
    border-radius: 20px;
    padding: 8px 24px;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, transform 0.1s;
  }

  .load-more-btn:hover {
    background: #b01440;
    transform: translateY(-1px);
  }

  @media (max-width: 1023px) {
    .feed-grid {
      grid-template-columns: minmax(0, 672px);
    }


    .feed-sidebar {
      display: none;
    }
  }

  /* match profile .fb-wrap side padding so post cards line up */
  @media (max-width: 760px) {
    /* match profile .fb-wrap: 16px side padding so post cards line up */
    .feed-page {
      max-width: 100%;
      padding: 0 1rem;
    }

    .feed-page-head {
      padding: 0;
    }

    .feed-page h1 {
      font-size: 20px;
    }

    .feed-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .load-more-btn:disabled {
    background: #d1d5db;
    cursor: not-allowed;
  }
</style>
