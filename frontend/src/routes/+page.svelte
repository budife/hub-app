<script lang="ts">
  import type { PageData } from './$types';
  import PageContainer from '#lib/components/PageContainer.svelte';
  import FeedPostForm from '#lib/components/FeedPostForm.svelte';
  import FeedPost from '#lib/components/FeedPost.svelte';
  import { feed } from '#lib/api';
  import { onRealtime } from '#lib/realtime';
  import { onMount } from 'svelte';

  let { data }: { data: PageData } = $props();

  let posts = $state(data.posts || []);
  let reactions = $state(data.reactions || {});
  let pagination = $state(data.pagination || {});
  let loading = $state(false);
  let error = $state(data.error || '');

  function refreshTop() {
    if (loading) return;
    (async () => {
      try {
        const result = await feed.list(5, 0);
        const fresh: any[] = result.posts || [];
        const ids = new Set(fresh.map((p: any) => p.id));
        posts = [...fresh, ...posts.filter((p: any) => !ids.has(p.id))];
        reactions = { ...result.reactions, ...reactions };
        if (result.pagination?.count != null) {
          pagination = { ...pagination, count: result.pagination.count };
        }
      } catch {
        /* transient */
      }
    })();
  }

  onMount(() => onRealtime('feed', refreshTop));

  async function handlePostCreated(post: any) {
    posts = [post, ...posts];
    pagination.count = (pagination.count || 0) + 1;
  }

  async function handleReact(postId: string, emoji: string) {
    try {
      await feed.react(postId, emoji);
      if (!reactions[postId]) reactions[postId] = {};
      reactions[postId][emoji] = (reactions[postId][emoji] || 0) + 1;
    } catch (e: any) {
      error = `Failed to react: ${e.message}`;
    }
  }

  async function handleUnreact(postId: string, emoji: string) {
    try {
      await feed.unreact(postId, emoji);
      if (reactions[postId] && reactions[postId][emoji] > 0) {
        reactions[postId][emoji]--;
      }
    } catch (e: any) {
      error = `Failed to remove reaction: ${e.message}`;
    }
  }

  async function handleReply(postId: string, replyText: string) {
    try {
      const result = await feed.reply(postId, replyText);
      if (result && result.data) {
        const updated = await feed.getReplies(postId);
        const postIdx = posts.findIndex((p: any) => p.id === postId);
        if (postIdx >= 0) {
          posts[postIdx] = { ...posts[postIdx], _replyRefresh: (posts[postIdx]._replyRefresh || 0) + 1 };
        }
      }
    } catch (e: any) {
      error = `Failed to reply: ${e.message}`;
    }
  }

  async function handleDelete(postId: string) {
    if (!confirm('Delete this post?')) return;
    try {
      await feed.remove(postId);
      posts = posts.filter((p: any) => p.id !== postId);
      pagination.count = Math.max(0, (pagination.count || 0) - 1);
    } catch (e: any) {
      error = `Failed to delete: ${e.message}`;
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
      pagination = result.pagination;
    } catch (e: any) {
      error = `Failed to load more: ${e.message}`;
    } finally {
      loading = false;
    }
  }
</script>

{#if data.isLanding}
  <!-- Landing Page -->
  <div class="landing">
    <div class="landing-hero">
      <div class="hero-content">
        <h1 class="hero-title">Hub App</h1>
        <p class="hero-tagline">Connect. Share. Discover.</p>
        <p class="hero-desc">Your personal hub for sharing moments, tracking time, and exploring the world.</p>
        <div class="hero-buttons">
          <a href="/login" class="btn-primary">Masuk</a>
          <a href="/register" class="btn-secondary">Daftar</a>
        </div>
      </div>
    </div>

    <div class="landing-features">
      <div class="feature-grid">
        <div class="feature-card animate-in">
          <div class="feature-icon">📸</div>
          <h3>Share & Explore</h3>
          <p>Post your thoughts, photos, and moments. Discover what others are up to.</p>
        </div>
        <div class="feature-card animate-in">
          <div class="feature-icon">📅</div>
          <h3>Track Time</h3>
          <p>Keep track of your calendar events and memories in one place.</p>
        </div>
        <div class="feature-card animate-in">
          <div class="feature-icon">🗺️</div>
          <h3>Journey Map</h3>
          <p>Map out your adventures and see where life takes you.</p>
        </div>
      </div>
    </div>

    <div class="landing-cta">
      <h2>Join Hub App Today</h2>
      <p>Start sharing and exploring with our community.</p>
      <a href="/register" class="btn-primary btn-large">Get Started</a>
    </div>

    <footer class="landing-footer">
      <div class="footer-inner">
        <span class="footer-brand">Hub App</span>
        <span class="footer-copy">© {new Date().getFullYear()} · Personal hub &amp; journal</span>
        <div class="footer-links">
          <a href="/login">Masuk</a>
          <a href="/register">Daftar</a>
        </div>
      </div>
    </footer>
  </div>
{:else}
  <!-- Feed Page -->
  <div class="feed-container">
    <PageContainer title="Feed" class="feed-wrapper">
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
              userReactions={reactions[post.id] ? Object.keys(reactions[post.id]).filter((emoji) => reactions[post.id][emoji] > 0) : []}
              reactions={reactions[post.id] || {}}
              onReact={(emoji) => handleReact(post.id, emoji)}
              onUnreact={(emoji) => handleUnreact(post.id, emoji)}
              onDelete={() => handleDelete(post.id)}
              onReply={(text) => handleReply(post.id, text)}
              isOwner={post.userId === data.user?.id}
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
    </PageContainer>
  </div>
{/if}

<style>
  /* Landing Page */
  .landing {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    background: var(--bg);
  }

  .landing-hero {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 3rem 2rem;
    text-align: center;
    max-width: 800px;
    margin: 0 auto;
  }

  .hero-content h1 {
    font-size: clamp(2.5rem, 6vw, 3.5rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--text);
    margin: 0 0 0.5rem;
    background: linear-gradient(135deg, var(--text), var(--accent-soft));
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .hero-tagline {
    font-size: 1.5rem;
    font-weight: 600;
    color: var(--accent);
    margin: 0 0 1rem;
  }

  .hero-desc {
    font-size: 1rem;
    color: var(--text-muted);
    line-height: 1.7;
    margin: 0 0 2rem;
  }

  .hero-buttons {
    display: flex;
    gap: 1rem;
    justify-content: center;
    flex-wrap: wrap;
  }

  .btn-primary,
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.75rem 2rem;
    border-radius: 12px;
    font-weight: 600;
    font-size: 1rem;
    text-decoration: none;
    transition: all var(--dur) var(--ease);
    border: 2px solid transparent;
  }

  .btn-primary {
    background: var(--accent);
    color: #ffffff;
  }

  .btn-primary:hover {
    background: var(--accent-hover);
    transform: translateY(-2px);
    box-shadow: 0 8px 24px rgba(var(--accent-rgb), 0.3);
  }

  .btn-secondary {
    background: transparent;
    color: var(--accent);
    border-color: var(--accent);
  }

  .btn-secondary:hover {
    background: var(--accent-bg);
    border-color: var(--accent-hover);
  }

  .btn-large {
    padding: 1rem 2.5rem;
    font-size: 1.1rem;
  }

  .landing-features {
    padding: 4rem 2rem;
    background: var(--bg-elevated);
  }

  .feature-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 2rem;
    max-width: 1000px;
    margin: 0 auto;
  }

  .feature-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 2rem;
    text-align: center;
    box-shadow: var(--shadow-soft);
    transition: transform var(--dur) var(--ease), box-shadow var(--dur) var(--ease);
  }

  .feature-card:hover {
    transform: translateY(-4px);
    box-shadow: var(--shadow-strong);
  }

  .feature-icon {
    font-size: 3rem;
    margin-bottom: 1rem;
  }

  .feature-card h3 {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--text);
    margin: 0 0 0.75rem;
  }

  .feature-card p {
    color: var(--text-muted);
    font-size: 0.95rem;
    line-height: 1.6;
    margin: 0;
  }

  .landing-cta {
    padding: 4rem 2rem;
    text-align: center;
    background: linear-gradient(135deg, var(--accent-bg), var(--accent-bg-strong));
  }

  .landing-cta h2 {
    font-size: 2rem;
    font-weight: 700;
    color: var(--text);
    margin: 0 0 0.5rem;
  }

  .landing-cta p {
    color: var(--text-muted);
    font-size: 1.05rem;
    margin: 0 0 2rem;
  }

  .landing-footer {
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 1.5rem 2rem;
  }

  .footer-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    max-width: 1000px;
    margin: 0 auto;
    font-size: 0.85rem;
    color: var(--text-muted);
  }

  .footer-brand {
    font-weight: 700;
    color: var(--text);
  }

  .footer-links {
    display: flex;
    gap: 1.25rem;
  }

  .footer-links a {
    color: var(--text-muted);
    text-decoration: none;
    transition: color var(--dur-fast) var(--ease);
  }

  .footer-links a:hover {
    color: var(--accent);
  }

  /* Feed Page */
  .feed-container {
    max-width: 800px;
    margin: 0 auto;
    padding: 16px;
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
    background: var(--accent-hover);
    transform: translateY(-1px);
  }

  .load-more-btn:disabled {
    background: #d1d5db;
    cursor: not-allowed;
  }

  @media (max-width: 768px) {
    .landing-hero {
      padding: 2rem 1.5rem;
    }

    .hero-content h1 {
      font-size: 2rem;
    }

    .hero-tagline {
      font-size: 1.25rem;
    }

    .landing-features,
    .landing-cta {
      padding: 2rem 1.5rem;
    }
  }
</style>
