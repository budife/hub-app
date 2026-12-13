<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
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

  async function handlePostCreated(post: any) {
    posts = [post, ...posts];
    pagination.count = (pagination.count || 0) + 1;
  }

  async function handleReact(postId: string, emoji: string) {
    try {
      await feed.react(postId, emoji);
      // Optimistic update
      if (!reactions[postId]) reactions[postId] = {};
      reactions[postId][emoji] = (reactions[postId][emoji] || 0) + 1;
    } catch (e: any) {
      error = `Failed to react: ${e.message}`;
    }
  }

  async function handleUnreact(postId: string, emoji: string) {
    try {
      await feed.unreact(postId, emoji);
      // Optimistic update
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
      // Optimistic: append reply to post so it appears immediately
      if (result && result.data) {
        const reply = result.data;
        // Trigger reload to get updated replies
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

  // Someone else posted: prepend the new post immediately (no refresh needed).
  async function refreshTop() {
    if (loading) return;
    try {
      const result = await feed.list(5, 0);
      const fresh = result.posts || [];
      const ids = new Set(fresh.map((p: any) => p.id));
      posts = [...fresh, ...posts.filter((p: any) => !ids.has(p.id))];
      reactions = { ...result.reactions, ...reactions };
      if (result.pagination?.count != null) {
        pagination = { ...pagination, count: result.pagination.count };
      }
    } catch {
      /* transient; next event or poll picks it up */
    }
  }

  onMount(() => onRealtime('feed', () => refreshTop()));
</script>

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

<style>
  :global(html, body) {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    font-size: 16px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .feed-container {
    max-width: 600px;
    margin: 0 auto;
    padding: 16px;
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

  .load-more-btn:disabled {
    background: #d1d5db;
    cursor: not-allowed;
  }
</style>
