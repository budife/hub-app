<script lang="ts">
  import ReactionPicker from './ReactionPicker.svelte';

  interface Post {
    id: string;
    userId: string;
    content: string;
    photos?: string[];
    placeId?: string;
    placeName?: string;
    createdAt: string;
  }

  interface Props {
    post: Post;
    reactions: Record<string, number>;
    userReactions: string[];
    onReact?: (emoji: string) => void;
    onUnreact?: (emoji: string) => void;
    onDelete?: () => void;
    isOwner?: boolean;
  }

  let {
    post,
    reactions = {},
    userReactions = [],
    onReact,
    onUnreact,
    onDelete,
    isOwner = false,
  }: Props = $props();

  const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

  function formatDate(date: string) {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  }

  function handleReactionClick(emoji: string) {
    if (userReactions.includes(emoji)) {
      onUnreact?.(emoji);
    } else {
      onReact?.(emoji);
    }
  }
</script>

<div class="feed-post">
  <div class="post-header">
    <div class="author-info">
      <div class="avatar" style="background: #aaa;" />
      <div>
        <div class="author">Unknown</div>
        <div class="timestamp">{formatDate(post.createdAt)}</div>
      </div>
    </div>
    {#if isOwner}
      <button class="delete-btn" onclick={onDelete}>×</button>
    {/if}
  </div>

  <div class="post-content">
    {post.content}
  </div>

  {#if post.photos && post.photos.length > 0}
    <div class="photos-grid">
      {#each post.photos as photo}
        <img src={photo} alt="post" class="photo" />
      {/each}
    </div>
  {/if}

  {#if post.placeName}
    <div class="place-tag">
      📍 <a href="/map?place_id={post.placeId}">{post.placeName}</a>
    </div>
  {/if}

  <div class="reactions">
    {#each EMOJIS as emoji}
      {#if reactions[emoji] > 0 || userReactions.includes(emoji)}
        <button
          class="reaction-btn"
          class:active={userReactions.includes(emoji)}
          onclick={() => handleReactionClick(emoji)}
        >
          {emoji} <span class="count">{reactions[emoji]}</span>
        </button>
      {/if}
    {/each}

    <ReactionPicker
      onReact={(emoji) => onReact?.(emoji)}
      onUnreact={(emoji) => onUnreact?.(emoji)}
      {userReactions}
      {reactions}
    />
  </div>
</div>

<style>
  .feed-post {
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 16px;
    background: #fff;
  }
  .post-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }
  .author-info {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
  }
  .author {
    font-weight: 600;
    font-size: 14px;
  }
  .timestamp {
    font-size: 12px;
    color: #666;
  }
  .delete-btn {
    background: none;
    border: none;
    font-size: 20px;
    cursor: pointer;
    color: #999;
  }
  .post-content {
    margin-bottom: 12px;
    font-size: 14px;
    line-height: 1.4;
  }
  .photos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .photo {
    width: 100%;
    height: 100px;
    object-fit: cover;
    border-radius: 4px;
  }
  .place-tag {
    font-size: 12px;
    color: #666;
    margin-bottom: 12px;
  }
  .place-tag a {
    color: #0066cc;
    text-decoration: none;
  }
  .reactions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .reaction-btn {
    background: #f0f0f0;
    border: 1px solid #ddd;
    border-radius: 20px;
    padding: 4px 8px;
    font-size: 14px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .reaction-btn.active {
    background: #e3f2fd;
    border-color: #2196f3;
  }
  .count {
    font-size: 12px;
    color: #666;
  }
</style>
