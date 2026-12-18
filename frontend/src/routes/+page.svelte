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
    </PageContainer>
  </div>

<style>
  /* Landing Page */
</style>
