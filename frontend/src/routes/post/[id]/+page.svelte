<script lang="ts">
  import type { PageData } from './$types';
    import FeedPost from '#lib/components/FeedPost.svelte';
  import { feed } from '#lib/api';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  let { data }: { data: PageData } = $props();

  let post = $state(data.post);
  let postId = $derived(post.id);
  let reactions = $state<Record<string, any>>({ [post.id]: data.post.reactionCounts || {} });
  let userReactions = $state<Record<string, string[]>>({});
  let reactionTotals = $state<Record<string, number>>({ [post.id]: data.post.totalReactions ?? 0 });
  const error = $state('');

  // Reset when navigating from one post to another via a notification.
  $effect(() => {
    const pid = data.post.id;
    if (pid !== post.id) {
      post = data.post;
      reactions = { [pid]: data.post.reactionCounts || {} };
      userReactions = {};
      reactionTotals = { [pid]: data.post.totalReactions ?? 0 };
    }
  });

  const mid = data.post.replyId;
  let replied = $state(false);

  async function handleReact(emoji: string) {
    try {
      const result = await feed.react(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        userReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      console.error('Failed to react', e);
    }
  }

  async function handleUnreact(emoji: string) {
    try {
      const result = await feed.unreact(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        userReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      console.error('Failed to remove reaction', e);
    }
  }

  async function handleDelete() {
    try {
      await feed.remove(postId);
      await goto('/feed');
    } catch (e: any) {
      console.error('Failed to delete post', e);
    }
  }

  function handleReply() {
    replied = !replied;
  }

  onMount(() => {
    if (mid) {
      document.getElementById(`reply-${mid}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  });
</script>

<div class="post-page">
  <h1 class="visually-hidden">Post</h1>
  <a class="back-link" href="/feed">← Kembali ke feed</a>

  {#if error}
    <p class="error-banner">{error}</p>
  {/if}

  <div class="post-single">
      <FeedPost
        {post}
        userReactions={userReactions[postId] || []}
        reactions={reactions[postId] || {}}
        totalReactionCount={reactionTotals[postId]}
        onReact={handleReact}
        onUnreact={handleUnreact}
        onDelete={handleDelete}
        onReply={handleReply}
        isOwner={data.post.userId === data.user?.id}
        currentUser={data.user}
        onEdit={(updated) => {
          post = { ...post, ...updated };
        }}
      />
  </div>
</div>

<style>
  .post-page {
    width: 100%;
    max-width: 960px;
    margin: 0 auto;
    padding: 0 1rem 3rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--accent);
    font-size: 0.85rem;
    font-weight: 600;
    text-decoration: none;
  }

  .back-link:hover {
    text-decoration: underline;
  }

  .error-banner {
    margin: 0;
    padding: 0.7rem 1rem;
    border-radius: 8px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
    font-size: 0.85rem;
  }

  .post-single {
    width: 100%;
    max-width: 672px;
    margin: 0 auto;
  }
</style>
