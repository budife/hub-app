<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import FeedPostForm from '#lib/components/FeedPostForm.svelte';
  import FeedPost from '#lib/components/FeedPost.svelte';
  import { feed } from '#lib/api';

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

<div class="feed-container">
  <div class="feed-header">
    <h1>Feed</h1>
  </div>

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
</div>

<style>
  .feed-container {
    max-width: 600px;
    margin: 0 auto;
    padding: 16px;
  }
  .feed-header {
    margin-bottom: 24px;
  }
  .feed-header h1 {
    font-size: 24px;
    font-weight: 700;
    margin: 0;
  }
  .alert {
    padding: 12px 16px;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 14px;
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
    color: #999;
    font-size: 14px;
    padding: 32px 16px;
  }
  .load-more-wrap {
    text-align: center;
    padding: 16px;
  }
  .load-more-btn {
    background: #0066cc;
    color: white;
    border: none;
    border-radius: 20px;
    padding: 8px 24px;
    font-size: 14px;
    cursor: pointer;
    font-weight: 600;
  }
  .load-more-btn:disabled {
    background: #ccc;
    cursor: not-allowed;
  }
</style>
