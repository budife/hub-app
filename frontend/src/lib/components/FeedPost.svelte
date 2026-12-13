<script lang="ts">
  import ReactionPicker from './ReactionPicker.svelte';

  interface Post {
    id: string;
    userId: string;
    userName?: string;
    avatarUrl?: string | null;
    content: string;
    photos?: string[];
    placeId?: string;
    placeName?: string;
    createdAt: string;
    replyCount?: number;
  }

  interface Reply {
    id: string;
    postId: string;
    userId: string;
    userName?: string;
    avatarUrl?: string | null;
    content: string;
    photos?: string[];
    createdAt: string;
    updatedAt: string;
  }

  interface Props {
    post: Post;
    reactions: Record<string, number>;
    userReactions: string[];
    onReact?: (emoji: string) => void;
    onUnreact?: (emoji: string) => void;
    onDelete?: () => void;
    onReply?: (text: string) => void;
    isOwner?: boolean;
  }

  let {
    post,
    reactions = {},
    userReactions = [],
    onReact,
    onUnreact,
    onDelete,
    onReply,
    isOwner = false,
  }: Props = $props();

  let replyText = $state('');
  let showReplyInput = $state(false);
  let replies = $state<Reply[]>([]);
  let loadingReplies = $state(false);
  let showReplies = $state(false);
  let replyPhotos = $state<string[]>([]);
  let uploadingReply = $state(false);
  let replyError = $state('');
  let replyFileInput = $state<HTMLInputElement | null>(null);

  // carousel
  const MAX_VISIBLE_PHOTOS = 5;
  let trackEl = $state<HTMLDivElement | null>(null);
  let slideIndex = $state(0);
  let visiblePhotos = $derived((post.photos || []).slice(0, MAX_VISIBLE_PHOTOS));
  let extraCount = $derived(Math.max(0, (post.photos?.length || 0) - MAX_VISIBLE_PHOTOS));

  // lightbox
  interface LightboxState {
    photos: string[];
    index: number;
    authorName: string;
    avatarUrl?: string | null;
    createdAt: string;
    content: string;
    placeName?: string;
    reactionsLabel?: string;
    repliesCount?: number;
    isReply?: boolean;
  }
  let lightbox = $state<LightboxState | null>(null);

  const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];
  const MAX_REPLY_PHOTOS = 3;
  const MAX_REPLY_MB = 10;

  let initials = $derived(
    (post.userName || '?')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
  );

  let reactionSummary = $derived(
    EMOJIS.filter((e) => (reactions[e] || 0) > 0)
      .map((e) => `${e} ${reactions[e]}`)
      .join(' · ')
  );

  function openReplyBox() {
    showReplyInput = true;
    if (!replyText.trim()) {
      replyText = `@${post.userName || 'user'} `;
    }
    if (!showReplies) {
      showReplies = true;
      loadReplies();
    }
  }

  async function loadReplies() {
    loadingReplies = true;
    try {
      const res = await fetch(`/api/feed/${post.id}/replies`);
      if (res.ok) {
        const data = await res.json();
        replies = data.data || [];
      }
    } catch (err) {
      console.error('Failed to load replies:', err);
    } finally {
      loadingReplies = false;
    }
  }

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

  function formatFullDate(date: string) {
    return new Date(date).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function handleReactionClick(emoji: string) {
    if (userReactions.includes(emoji)) {
      onUnreact?.(emoji);
    } else {
      onReact?.(emoji);
    }
  }

  async function compressImage(file: File, maxDim = 1200): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });

    if (file.type === 'image/gif') return dataUrl;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = dataUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  async function onReplyFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;
    const files = Array.from(input.files);
    input.value = '';
    if (replyPhotos.length + files.length > MAX_REPLY_PHOTOS) {
      replyError = `Max ${MAX_REPLY_PHOTOS} photos per reply`;
      return;
    }
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        replyError = 'Only images/GIFs allowed';
        continue;
      }
      if (file.size > MAX_REPLY_MB * 1024 * 1024) {
        replyError = 'Photo max 10MB';
        continue;
      }
      try {
        uploadingReply = true;
        const compressed = await compressImage(file);
        replyPhotos = [...replyPhotos, compressed];
      } catch {
        replyError = 'Failed to process image';
      } finally {
        uploadingReply = false;
      }
    }
  }

  function removeReplyPhoto(index: number) {
    replyPhotos = replyPhotos.filter((_, i) => i !== index);
  }

  async function sendReply() {
    if (uploadingReply) return;

    const mention = `@${post.userName || 'user'}`;
    const text = replyText.trim() || (replyPhotos.length ? mention : '');
    if (!text && replyPhotos.length === 0) return;

    const photos = [...replyPhotos];
    replyText = '';
    replyPhotos = [];
    replyError = '';

    try {
      const res = await fetch(`/api/feed/${post.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: text, photos }),
      });
      if (res.ok) {
        await loadReplies();
        onReply?.(text);
      } else {
        // restore draft so user doesn't lose their reply
        replyText = text;
        replyPhotos = photos;
        let msg = 'Failed to send reply';
        try {
          const body = await res.json();
          msg = body?.error?.message || msg;
        } catch {}
        replyError = msg;
      }
    } catch (err) {
      console.error('Failed to send reply:', err);
      replyText = text;
      replyPhotos = photos;
      replyError = 'Failed to send reply (network)';
    }
  }

  // ---- carousel ----
  function scrollToSlide(i: number) {
    if (!trackEl || !visiblePhotos.length) return;
    const clamped = Math.max(0, Math.min(i, visiblePhotos.length - 1));
    trackEl.scrollTo({ left: clamped * trackEl.clientWidth, behavior: 'smooth' });
    slideIndex = clamped;
  }

  function onTrackScroll() {
    if (!trackEl) return;
    const idx = Math.round(trackEl.scrollLeft / Math.max(1, trackEl.clientWidth));
    slideIndex = Math.max(0, Math.min(idx, visiblePhotos.length - 1));
  }

  // ---- lightbox ----
  function openLightbox(state: LightboxState) {
    lightbox = state;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox = null;
    document.body.style.overflow = '';
  }

  function stepLightbox(delta: number) {
    if (!lightbox) return;
    const lb = lightbox;
    const n = lb.photos.length;
    lightbox = { ...lb, index: (lb.index + delta + n) % n };
  }

  function openPostPhoto(index: number) {
    if (!post.photos?.length) return;
    openLightbox({
      photos: [...post.photos],
      index,
      authorName: post.userName || 'Unknown',
      avatarUrl: post.avatarUrl,
      createdAt: post.createdAt,
      content: post.content,
      placeName: post.placeName,
      reactionsLabel: reactionSummary || undefined,
      repliesCount: replies.length,
    });
  }

  function openReplyPhoto(reply: Reply, index: number) {
    if (!reply.photos?.length) return;
    openLightbox({
      photos: [...reply.photos],
      index,
      authorName: reply.userName || 'Unknown',
      avatarUrl: reply.avatarUrl,
      createdAt: reply.createdAt,
      content: reply.content || 'Foto balasan',
      reactionsLabel: undefined,
      repliesCount: undefined,
      isReply: true,
    });
  }

  $effect(() => {
    if (!lightbox) return;
    const handler = (e: KeyboardEvent) => {
      if (!lightbox) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
</script>

<article class="feed-post">
  <header class="post-header">
    <div class="author-info">
      {#if post.avatarUrl}
        <img class="avatar avatar-img" src={post.avatarUrl} alt={post.userName || 'author'} />
      {:else}
        <div class="avatar">{initials}</div>
      {/if}
      <div class="author-meta">
        {#if post.userName}
          <a class="author" href={`/${post.userName}`}>{post.userName}</a>
        {:else}
          <div class="author">Unknown</div>
        {/if}
        <div class="timestamp">{formatDate(post.createdAt)}</div>
      </div>
    </div>
    {#if isOwner}
      <button class="delete-btn" onclick={onDelete} aria-label="Delete post" title="Hapus">×</button>
    {/if}
  </header>

  <div class="post-content">{post.content}</div>

  {#if post.photos && post.photos.length > 0}
    <div class="carousel" class:single={post.photos.length === 1}>
      <div
        class="track"
        bind:this={trackEl}
        onscroll={onTrackScroll}
        role="region"
        aria-roledescription="carousel"
        aria-label="Post photos"
      >
        {#each visiblePhotos as photo, i}
          <button class="slide" onclick={() => openPostPhoto(i)} type="button" aria-label={`Photo ${i + 1}`}>
            <img src={photo} alt="post" loading="lazy" />
          </button>
        {/each}
      </div>

      {#if post.photos.length > 1}
        <button
          class="nav-arrow left"
          onclick={() => scrollToSlide(slideIndex - 1)}
          disabled={slideIndex === 0}
          type="button"
          aria-label="Previous photo"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button
          class="nav-arrow right"
          onclick={() => scrollToSlide(slideIndex + 1)}
          disabled={slideIndex === visiblePhotos.length - 1}
          type="button"
          aria-label="Next photo"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>

        <div class="carousel-footer">
          <div class="dots">
            {#each visiblePhotos as _, i}
              <button
                class="dot"
                class:on={i === slideIndex}
                onclick={() => scrollToSlide(i)}
                type="button"
                aria-label={`Go to photo ${i + 1}`}
              ></button>
            {/each}
          </div>
          <div class="counter">{slideIndex + 1}/{post.photos.length}</div>
        </div>
      {/if}

      {#if extraCount > 0}
        <button
          class="more-badge"
          onclick={() => openLightbox({ photos: [...(post.photos || [])], index: MAX_VISIBLE_PHOTOS, authorName: post.userName || 'Unknown', avatarUrl: post.avatarUrl, createdAt: post.createdAt, content: post.content, placeName: post.placeName, reactionsLabel: reactionSummary || undefined, repliesCount: replies.length })}
          type="button"
          aria-label={`${extraCount} foto lainnya`}
        >
          +{extraCount}
        </button>
      {/if}
    </div>
  {/if}

  {#if post.placeName}
    <div class="place-tag">
      <span class="place-pin">📍</span>
      <a href="/map?place_id={post.placeId}">{post.placeName}</a>
    </div>
  {/if}

  <footer class="post-actions">
    <div class="reactions">
      {#each EMOJIS as emoji}
        {#if reactions[emoji] > 0 || userReactions.includes(emoji)}
          <button
            class="reaction-btn"
            class:active={userReactions.includes(emoji)}
            onclick={() => handleReactionClick(emoji)}
          >
            <span class="emoji">{emoji}</span>
            <span class="count">{reactions[emoji]}</span>
          </button>
        {/if}
      {/each}

      <ReactionPicker
        onReact={(emoji) => onReact?.(emoji)}
        onUnreact={(emoji) => onUnreact?.(emoji)}
        {userReactions}
        {reactions}
      />

      <button
        class="reply-btn"
        class:open={showReplies || showReplyInput}
        onclick={() => {
          if (showReplyInput) {
            showReplyInput = false;
            replyText = '';
            replyPhotos = [];
            replyError = '';
          } else {
            openReplyBox();
          }
        }}
      >
        <svg class="reply-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m21 11.5-8-8.5L3 14" />
          <path d="M21 14v7h-7" />
          <path d="M3 14h9" />
        </svg>
        <span>Reply</span>
        {#if replies.length > 0}<span class="reply-count">{replies.length}</span>{/if}
      </button>
    </div>
  </footer>

  {#if showReplies}
    {#if replies.length > 0}
      <div class="replies-section">
        {#each replies as reply}
          <div class="reply-item">
            <div class="reply-header">
              {#if reply.avatarUrl}
                <img class="reply-avatar avatar-img" src={reply.avatarUrl} alt={reply.userName || 'author'} />
              {/if}
              <div class="reply-author">{reply.userName || 'Unknown'}</div>
              <div class="reply-time">{formatDate(reply.createdAt)}</div>
            </div>
            {#if reply.content}<div class="reply-content">{reply.content}</div>{/if}
            {#if reply.photos && reply.photos.length > 0}
              <div class="reply-photos">
                {#each reply.photos as photo, i}
                  <button class="photo-btn" onclick={() => openReplyPhoto(reply, i)} type="button">
                    <img src={photo} alt="reply" class="photo" loading="lazy" />
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}

    {#if showReplyInput}
      <div class="reply-input-box">
        <textarea
          placeholder="Write a reply... (photo-only replies are fine)"
          bind:value={replyText}
          class="reply-textarea"
          rows={2}
        />
        {#if replyPhotos.length > 0}
          <div class="reply-previews">
            {#each replyPhotos as photo, i}
              <div class="reply-preview">
                <img src={photo} alt="reply preview" />
                <button class="reply-preview-remove" onclick={() => removeReplyPhoto(i)} aria-label="Remove photo">×</button>
              </div>
            {/each}
          </div>
        {/if}
        {#if replyError}<div class="reply-error">{replyError}</div>{/if}
        <div class="reply-actions">
          <button
            class="reply-attach-btn"
            onclick={() => replyFileInput?.click()}
            title="Add photo/GIF"
            type="button"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <input
            bind:this={replyFileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onchange={onReplyFilesSelected}
          />
          <button
            class="reply-send-btn"
            disabled={uploadingReply || (!replyText.trim() && replyPhotos.length === 0)}
            onclick={sendReply}
          >
            Send
          </button>
          <button
            class="reply-cancel-btn"
            onclick={() => {
              showReplyInput = false;
              replyText = '';
              replyPhotos = [];
              replyError = '';
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    {/if}
  {/if}
</article>

{#if lightbox}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="lightbox" onclick={closeLightbox} role="dialog" aria-modal="true" aria-label="Photo viewer">
    <div class="lightbox-card" onclick={(e) => e.stopPropagation()}>
      <button class="lb-close" onclick={closeLightbox} aria-label="Close">×</button>

      <div class="lb-photo">
        <img src={lightbox.photos[lightbox.index]} alt="photo" />
        {#if lightbox.photos.length > 1}
          <button
            class="nav-arrow lb-arrow left"
            onclick={() => stepLightbox(-1)}
            type="button"
            aria-label="Previous photo"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <button
            class="nav-arrow lb-arrow right"
            onclick={() => stepLightbox(1)}
            type="button"
            aria-label="Next photo"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        {/if}
        <div class="lb-counter">{lightbox.index + 1} / {lightbox.photos.length}</div>
      </div>

      <aside class="lb-panel">
        <div class="lb-author">
          {#if lightbox.avatarUrl}
            <img class="lb-avatar avatar-img" src={lightbox.avatarUrl} alt={lightbox.authorName} />
          {:else}
            <div class="lb-avatar avatar-fallback">{(lightbox.authorName || '?').slice(0, 2).toUpperCase()}</div>
          {/if}
          <div>
            <div class="lb-name">{lightbox.authorName}</div>
            <div class="lb-time">{formatFullDate(lightbox.createdAt)} · {formatDate(lightbox.createdAt)}</div>
          </div>
        </div>

        <div class="lb-status-label">{lightbox.isReply ? 'Balasan' : 'Status'}</div>
        <p class="lb-content">{lightbox.content}</p>

        {#if lightbox.placeName}
          <div class="lb-row">
            <span class="lb-row-icon">📍</span>
            <span>{lightbox.placeName}</span>
          </div>
        {/if}

        {#if lightbox.reactionsLabel}
          <div class="lb-row">
            <span class="lb-row-icon">♥</span>
            <span>{lightbox.reactionsLabel}</span>
          </div>
        {/if}

        {#if lightbox.repliesCount !== undefined}
          <div class="lb-row">
            <span class="lb-row-icon">💬</span>
            <span>{lightbox.repliesCount} replies</span>
          </div>
        {/if}

      </aside>
    </div>
  </div>
{/if}

<style>
  .feed-post {
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    background: linear-gradient(135deg, var(--bg-elevated) 0%, rgba(var(--accent-rgb), 0.015) 100%);
    box-shadow: 0 1px 2px rgba(var(--accent-rgb), 0.08), var(--shadow-soft);
    transition: box-shadow var(--dur) var(--ease), border-color var(--dur) var(--ease);
  }

  .feed-post:hover {
    box-shadow: 0 2px 6px rgba(var(--accent-rgb), 0.12), var(--shadow-strong);
    border-color: rgba(var(--accent-rgb), 0.3);
  }

  .post-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
  }

  .author-info {
    display: flex;
    gap: 12px;
    align-items: center;
    min-width: 0;
  }

  .avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: #ffffff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    flex-shrink: 0;
    user-select: none;
  }

  .avatar-img {
    object-fit: cover;
    border: 1px solid var(--border);
  }

  .author-meta {
    min-width: 0;
  }

  .author {
    font-weight: 600;
    font-size: 14px;
    color: var(--text);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-decoration: none;
  }

  .author:hover {
    text-decoration: underline;
  }

  .timestamp {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.3;
  }

  .delete-btn {
    background: none;
    border: none;
    font-size: 18px;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    line-height: 1;
    cursor: pointer;
    color: var(--text-dim);
    opacity: 0;
    transition: opacity var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
    flex-shrink: 0;
  }

  .feed-post:hover .delete-btn,
  .delete-btn:focus-visible {
    opacity: 1;
  }

  .delete-btn:hover {
    background: #fee2e2;
    color: #dc2626;
  }

  .post-content {
    margin-bottom: 14px;
    font-size: 15px;
    line-height: 1.6;
    color: var(--text);
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  /* carousel */
  .carousel {
    position: relative;
    margin-bottom: 14px;
  }

  .track {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-behavior: smooth;
    scrollbar-width: none;
    border-radius: 12px;
  }

  .track::-webkit-scrollbar {
    display: none;
  }

  .slide {
    flex: 0 0 100%;
    scroll-snap-align: start;
    padding: 0;
    border: none;
    background: var(--border);
    cursor: zoom-in;
    display: block;
  }

  .slide img {
    width: 100%;
    aspect-ratio: 16 / 11;
    object-fit: cover;
    display: block;
  }

  .carousel.single .slide img {
    aspect-ratio: 16 / 10;
  }

  .nav-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--bg-elevated);
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: var(--shadow-soft);
    opacity: 0.9;
    z-index: 2;
    transition: opacity var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
  }

  .nav-arrow:hover:not(:disabled) {
    opacity: 1;
    background: var(--accent-bg);
  }

  .nav-arrow:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .nav-arrow.left {
    left: 10px;
  }

  .nav-arrow.right {
    right: 10px;
  }

  .more-badge {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 3;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    border: none;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease);
  }

  .more-badge:hover {
    background: rgba(0, 0, 0, 0.8);
  }

  .carousel-footer {
    position: absolute;
    bottom: 10px;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    pointer-events: none;
  }

  .dots {
    display: flex;
    gap: 6px;
    pointer-events: auto;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: none;
    background: rgba(255, 255, 255, 0.55);
    padding: 0;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }

  .dot.on {
    background: #fff;
    transform: scale(1.25);
  }

  .counter {
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    background: rgba(0, 0, 0, 0.45);
    border-radius: 999px;
    padding: 2px 8px;
  }

  .place-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 500;
    color: var(--text-muted);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 10px;
    margin-bottom: 14px;
  }

  .place-pin {
    font-size: 11px;
  }

  .place-tag a {
    color: var(--accent);
    text-decoration: none;
  }

  .place-tag a:hover {
    text-decoration: underline;
  }

  .post-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .reactions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }

  .reaction-btn {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--text-muted);
    transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .reaction-btn:hover {
    background: var(--bg);
    border-color: var(--border-strong);
  }

  .reaction-btn.active {
    background: var(--accent-bg);
    border-color: var(--accent);
    color: var(--accent);
  }

  .emoji {
    font-size: 14px;
    line-height: 1;
  }

  .count {
    font-size: 12px;
    font-weight: 600;
  }

  .reply-btn {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 5px 12px;
    font-size: 13px;
    cursor: pointer;
    color: var(--text-muted);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .reply-btn:hover {
    background: var(--bg);
    border-color: var(--border-strong);
    color: var(--text);
  }

  .reply-btn.open {
    background: var(--accent-bg);
    border-color: var(--accent);
    color: var(--accent);
  }

  .reply-icon {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
  }

  .reply-count {
    font-size: 11px;
    font-weight: 700;
    background: var(--border);
    border-radius: 999px;
    padding: 1px 6px;
  }

  .reply-btn.open .reply-count {
    background: rgba(var(--accent-rgb), 0.14);
  }

  .reply-input-box {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    margin-top: 10px;
  }

  .reply-textarea {
    width: 100%;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 13px;
    font-family: inherit;
    color: var(--text);
    background: var(--bg-elevated);
    resize: vertical;
    min-height: 56px;
    box-sizing: border-box;
    transition: border-color var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
  }

  .reply-textarea:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.12);
  }

  .reply-previews {
    display: flex;
    gap: 6px;
    margin-top: 8px;
    flex-wrap: wrap;
  }

  .reply-preview {
    position: relative;
    width: 64px;
    height: 64px;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .reply-preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .reply-preview-remove {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: none;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .reply-error {
    margin-top: 6px;
    font-size: 12px;
    color: #dc2626;
  }

  .reply-actions {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }

  .reply-attach-btn {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 8px;
    width: 32px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .reply-attach-btn:hover {
    background: var(--bg-elevated);
    color: var(--text);
  }

  .reply-send-btn {
    background: var(--accent);
    color: #ffffff;
    border: none;
    border-radius: 8px;
    padding: 6px 14px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease);
  }

  .reply-send-btn:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .reply-send-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .reply-cancel-btn {
    background: transparent;
    color: var(--text-muted);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .reply-cancel-btn:hover {
    background: var(--bg-elevated);
    color: var(--text);
  }

  .replies-section {
    border-top: 1px solid var(--border);
    margin-top: 14px;
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .reply-item {
    padding-left: 12px;
    border-left: 2px solid var(--border);
  }

  .reply-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 3px;
    gap: 6px;
  }

  .reply-avatar {
    width: 22px;
    height: 22px;
    border-radius: 50%;
  }

  .reply-author {
    font-weight: 600;
    font-size: 13px;
    color: var(--text);
    margin-right: auto;
  }

  .reply-time {
    font-size: 11px;
    color: var(--text-dim);
  }

  .reply-content {
    font-size: 13px;
    color: var(--text-muted);
    line-height: 1.5;
    overflow-wrap: break-word;
    white-space: pre-wrap;
  }

  .reply-photos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
    gap: 6px;
    margin-top: 6px;
  }

  .photo-btn {
    padding: 0;
    border: none;
    background: none;
    cursor: zoom-in;
    display: block;
    width: 100%;
  }

  .photo {
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    border-radius: 12px;
    display: block;
    background: var(--border);
    transition: transform var(--dur) var(--ease);
  }

  .photo:hover {
    transform: scale(1.01);
  }

  /* lightbox with status panel */
  .lightbox {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.78);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .lightbox-card {
    position: relative;
    display: flex;
    gap: 0;
    width: min(1100px, 100%);
    max-height: 90dvh;
    background: var(--bg-elevated);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
  }

  .lb-close {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 3;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: none;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .lb-close:hover {
    background: rgba(0, 0, 0, 0.75);
  }

  .lb-photo {
    position: relative;
    flex: 1 1 auto;
    background: #000;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }

  .lb-photo img {
    max-width: 100%;
    max-height: 90dvh;
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .lb-arrow.left {
    left: 12px;
  }

  .lb-arrow.right {
    right: 12px;
  }

  .lb-counter {
    position: absolute;
    bottom: 12px;
    right: 12px;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: rgba(0, 0, 0, 0.5);
    border-radius: 999px;
    padding: 4px 10px;
  }

  .lb-panel {
    flex: 0 0 320px;
    max-width: 320px;
    padding: 20px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: var(--bg-elevated);
  }

  .lb-author {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .lb-avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    user-select: none;
  }

  .lb-name {
    font-weight: 700;
    font-size: 14px;
    color: var(--text);
    line-height: 1.3;
  }

  .lb-time {
    font-size: 12px;
    color: var(--text-muted);
  }

  .lb-status-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-dim);
  }

  .lb-content {
    font-size: 14px;
    line-height: 1.55;
    color: var(--text);
    white-space: pre-wrap;
    overflow-wrap: break-word;
    margin: 0;
  }

  .lb-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-muted);
  }

  .lb-row-icon {
    font-size: 14px;
    width: 20px;
    text-align: center;
  }

  .lb-thumbs {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: auto;
    padding-top: 10px;
    border-top: 1px solid var(--border);
  }

  .lb-thumb {
    padding: 0;
    border: 2px solid transparent;
    border-radius: 8px;
    overflow: hidden;
    width: 56px;
    height: 56px;
    cursor: pointer;
    background: var(--bg);
  }

  .lb-thumb.on {
    border-color: var(--accent);
  }

  .lb-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  @media (max-width: 760px) {
    .lightbox-card {
      flex-direction: column;
      max-height: 92dvh;
      overflow-y: auto;
    }

    .lb-photo img {
      max-height: 55dvh;
    }

    .lb-panel {
      flex: none;
      max-width: none;
      width: 100%;
      box-sizing: border-box;
    }
  }
</style>