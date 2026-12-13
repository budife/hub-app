<script lang="ts">
  import { onMount } from 'svelte';
  import { auth, feed } from '../../lib/api';
  import FeedPost from '../../lib/components/FeedPost.svelte';
  import FeedPostForm from '../../lib/components/FeedPostForm.svelte';

  let { params } = $props();
  let me = $state<any>(null);       // current user (buat tombol Edit profil + email)
  let profile = $state<any>(null);  // profil yang ditampilkan
  let posts = $state<any[]>([]);
  let reactions = $state<Record<string, Record<string, number>>>({});
  let pagination = $state<any>({ limit: 20, offset: 0, count: 0 });
  let loading = $state(true);
  let loadingMore = $state(false);
  let tab = $state<'posts' | 'about'>('posts');
  let error = $state('');

  const username = $derived(profile?.username || '');
  const isOwn = $derived(Boolean(me && me.username === profile?.username));

  function fmtDate(iso: string | null | undefined) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function loadPosts(reset = false) {
    if (!username) return;
    const url = `/api/users/${encodeURIComponent(username)}/posts?limit=${pagination.limit || 20}&offset=${reset ? 0 : pagination.offset || 0}`;
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) throw new Error('Gagal memuat post');
    const data = await res.json();
    if (reset) {
      posts = data.posts || [];
      reactions = data.reactions || {};
    } else {
      posts = [...posts, ...(data.posts || [])];
      reactions = { ...reactions, ...(data.reactions || {}) };
    }
    pagination = data.pagination || pagination;
  }

  async function handleReact(postId: string, emoji: string) {
    try {
      await feed.react(postId, emoji);
      if (!reactions[postId]) reactions[postId] = {};
      reactions[postId][emoji] = (reactions[postId][emoji] || 0) + 1;
    } catch (e: any) {
      error = `Gagal react: ${e.message}`;
    }
  }

  async function handleUnreact(postId: string, emoji: string) {
    try {
      await feed.unreact(postId, emoji);
      if (reactions[postId] && reactions[postId][emoji] > 0) {
        reactions[postId][emoji]--;
      }
    } catch (e: any) {
      error = `Gagal unreact: ${e.message}`;
    }
  }

  async function handleDelete(postId: string) {
    if (!confirm('Hapus post ini?')) return;
    try {
      await feed.remove(postId);
      posts = posts.filter((p: any) => p.id !== postId);
      pagination = { ...pagination, count: Math.max(0, (pagination.count || 0) - 1) };
    } catch (e: any) {
      error = `Gagal hapus post: ${e.message}`;
    }
  }

  async function handleReply(postId: string, text: string) {
    try {
      await feed.reply(postId, text);
      const idx = posts.findIndex((p: any) => p.id === postId);
      if (idx >= 0) {
        posts[idx] = { ...posts[idx], _replyRefresh: (posts[idx]._replyRefresh || 0) + 1 };
      }
    } catch (e: any) {
      error = `Gagal reply: ${e.message}`;
    }
  }

  async function loadMore() {
    if (loadingMore) return;
    loadingMore = true;
    try {
      pagination = { ...pagination, offset: (pagination.offset || 0) + (pagination.limit || 20) };
      await loadPosts(false);
    } catch (e: any) {
      error = e.message;
    } finally {
      loadingMore = false;
    }
  }

  onMount(async () => {
    try {
      const meRes = await auth.me();
      me = meRes?.data ?? null;
      const res = await fetch(`/api/users/${encodeURIComponent(params.username)}`, { credentials: 'include' });
      if (res.ok) profile = (await res.json()).data;
      if (profile) await loadPosts(true);
    } catch {
      profile = null;
    } finally {
      loading = false;
    }
  });
</script>

<svelte:head>
  <title>{profile ? `${profile.displayName || profile.username} · Profil` : 'Profil'} - Hub App</title>
</svelte:head>

<div class="fb-wrap">
  {#if loading}
    <p class="muted center">Memuat profil…</p>
  {:else if !profile}
    <div class="card center">
      <p>Profil tidak ditemukan.</p>
      <p><a href="/">Beranda</a></p>
    </div>
  {:else}
    <div class="cover"></div>

    <div class="header-card">
      <div class="header-flex">
        {#if profile.avatarUrl}
          <img class="big-avatar" src={profile.avatarUrl} alt="Foto profil" />
        {:else}
          <div class="big-avatar fallback">
            {(profile.displayName || profile.username).slice(0, 2).toUpperCase()}
          </div>
        {/if}

        <div class="identity">
          <h1>{profile.displayName || profile.username}</h1>
          <p class="handle">@{profile.username}</p>
          {#if profile.bio}
            <p class="bio">{profile.bio}</p>
          {/if}
          <p class="stats">
            <span><strong>{pagination.count || posts.length}</strong> postingan</span>
            <span class="dot">·</span>
            <span>Bergabung {fmtDate(profile.createdAt)}</span>
          </p>
        </div>

        <div class="actions">
          {#if isOwn}
            <a class="btn primary" href="/settings">Edit profil</a>
          {/if}
          <a class="btn" href="/feed">Ke feed</a>
        </div>
      </div>

      <div class="tabs" role="tablist">
        <button class="tab" class:active={tab === 'posts'} type="button" role="tab" aria-selected={tab === 'posts'} onclick={() => (tab = 'posts')}>
          Postingan
        </button>
        <button class="tab" class:active={tab === 'about'} type="button" role="tab" aria-selected={tab === 'about'} onclick={() => (tab = 'about')}>
          Tentang
        </button>
      </div>
    </div>

    <div class="composer-wrap">
      <FeedPostForm
        onCreated={(post) => {
          if (post?.userId === me?.id) {
            posts = [post, ...posts];
            pagination.count = (pagination.count || 0) + 1;
          }
        }}
      />
    </div>

    {#if error}
      <p class="error-banner">{error}</p>
    {/if}

    {#if tab === 'posts'}
      <div class="posts-section">
        {#if posts.length === 0}
          <div class="card center">
            <p>Belum ada postingan.</p>
            <p class="muted">Bagikan momen pertamamu dari feed.</p>
            <a class="btn primary" href="/feed">Buat post</a>
          </div>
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
              isOwner={post.userId === me.id}
            />
          {/each}

          {#if (pagination.offset || 0) + (pagination.limit || 20) < (pagination.count || 0)}
            <button class="btn load-more" type="button" disabled={loadingMore} onclick={loadMore}>
              {loadingMore ? 'Memuat…' : 'Muat lebih banyak'}
            </button>
          {/if}
        {/if}
      </div>
    {:else}
      <div class="card about">
        <h2>Tentang</h2>
        <dl>
          <div>
            <dt>Nama</dt>
            <dd>{profile.displayName || '-'}</dd>
          </div>
          <div>
            <dt>Username</dt>
            <dd>@{profile.username}</dd>
          </div>
          {#if profile.bio}
            <div>
              <dt>Bio</dt>
              <dd>{profile.bio}</dd>
            </div>
          {/if}
          {#if isOwn && me?.email}
            <div>
              <dt>Email</dt>
              <dd>{me.email}</dd>
            </div>
          {/if}
          <div>
            <dt>Bergabung</dt>
            <dd>{fmtDate(profile.createdAt)}</dd>
          </div>
        </dl>
        <p class="muted">Kelola foto dan data dirimu di Pengaturan.</p>
        <a class="btn" href="/settings">Ke pengaturan</a>
      </div>
    {/if}
  {/if}
</div>

<style>
  .fb-wrap {
    max-width: 960px;
    margin: 0 auto 3rem;
    padding: 0 1rem;
  }

  .cover {
    height: 280px;
    border-radius: 0 0 12px 12px;
    background: linear-gradient(135deg, var(--accent) 0%, #1e40af 60%, #111827 100%);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  }

  .header-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    margin-top: -64px;
    padding: 0 1.25rem;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
    position: relative;
    z-index: 1;
  }

  .header-flex {
    display: flex;
    gap: 1.25rem;
    align-items: flex-end;
    padding: 1rem 0 0.75rem;
  }

  .big-avatar {
    width: 150px;
    height: 150px;
    border-radius: 50%;
    object-fit: cover;
    border: 4px solid #fff;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
    margin-top: -80px;
    flex-shrink: 0;
    background: #f3f4f6;
  }

  .big-avatar.fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 2.2rem;
    color: var(--accent);
  }

  .identity {
    flex: 1;
    min-width: 0;
    padding-bottom: 0.25rem;
  }

  .identity h1 {
    margin: 0;
    font-size: 1.6rem;
    font-weight: 800;
    color: #111827;
    letter-spacing: -0.02em;
  }

  .handle {
    margin: 0.15rem 0 0;
    font-size: 0.85rem;
    color: #6b7280;
  }

  .bio {
    margin: 0.5rem 0 0;
    font-size: 0.9rem;
    color: #374151;
    white-space: pre-wrap;
  }

  .composer-wrap :global(.feed-form) {
    margin: 20px 0 20px;
  }

  .stats {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    color: #6b7280;
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
  }

  .stats strong {
    color: #111827;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
    padding-bottom: 0.5rem;
    flex-shrink: 0;
  }

  .tabs {
    display: flex;
    gap: 0.25rem;
    border-top: 1px solid #e5e7eb;
    margin-top: 0.5rem;
  }

  .tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0.7rem 0.9rem;
    margin-bottom: -1px;
    font-size: 0.85rem;
    font-weight: 600;
    color: #6b7280;
    cursor: pointer;
  }

  .tab:hover {
    color: #111827;
  }

  .tab.active {
    color: var(--accent);
    border-bottom-color: var(--accent);
  }

  .card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 1.5rem;
  }

  .center {
    text-align: center;
  }

  .muted {
    color: #6b7280;
    font-size: 0.85rem;
  }

  .posts-section {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-top: 1.25rem;
  }

  .load-more {
    align-self: center;
    margin-top: 0.5rem;
  }

  .error-banner {
    color: #b91c1c;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    padding: 0.6rem 0.9rem;
    font-size: 0.85rem;
    margin: 1rem 0 0;
  }

  .about h2 {
    margin: 0 0 1rem;
    font-size: 1.1rem;
  }

  .about dl {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    margin: 0 0 1.25rem;
  }

  .about dt {
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6b7280;
  }

  .about dd {
    margin: 0.2rem 0 0;
    font-size: 0.95rem;
    color: #111827;
    white-space: pre-wrap;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #fff;
    color: #111827;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    padding: 0.45rem 0.9rem;
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }

  .btn:hover {
    background: #f3f4f6;
  }

  .btn.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .btn.primary:hover {
    background: var(--accent-hover);
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  a {
    color: var(--accent);
  }

  @media (max-width: 720px) {
    .cover {
      height: 180px;
    }

    .header-flex {
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .big-avatar {
      width: 110px;
      height: 110px;
      margin-top: -56px;
    }

    .identity {
      text-align: center;
    }

    .stats {
      justify-content: center;
    }

    .actions {
      justify-content: center;
      flex-wrap: wrap;
    }
  }
</style>
