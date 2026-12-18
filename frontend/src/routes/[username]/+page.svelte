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
  // Per-post emoji lists for the current user (Like button active state).
  let myReactions = $state<Record<string, string[]>>({});
  // Server-computed unique-user totals.
  let reactionTotals = $state<Record<string, number>>({});
  let pagination = $state<any>({ limit: 20, offset: 0, count: 0 });
  let loading = $state(true);
  let loadingMore = $state(false);
  let avatarViewer = $state(false);
  let coverMenuOpen = $state(false);
  let coverInput = $state<HTMLInputElement | null>(null);
  let coverBusy = $state(false);
  let coverErr = $state('');
  const COVER_COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#111827', '#e11d48'];
  let tab = $state<'posts' | 'about'>('posts');
  let error = $state('');

  const username = $derived(profile?.username || '');
  const isOwn = $derived(Boolean(me && me.username === profile?.username));
  const REL_LABEL: Record<string, string> = {
    in_relationship: 'Berpacaran',
    engaged: 'Bertunangan',
    married: 'Menikah',
    complicated: 'Rumit',
    single: 'Lajang',
    pending_partner: 'Menunggu konfirmasi',
  };
  function relLabel(status: string | undefined): string {
    return (status && REL_LABEL[status]) || '';
  }
  function fmtSince(iso: string | null | undefined): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /** Partner shown on this profile; for a pending request the receiver sees the requester (self on own profile). */
  const relView = $derived.by(() => {
    const r: any = profile?.relationship;
    if (!r) return null;
    if (r.status === 'pending_partner') {
      // Owner sees the chosen partner; the receiver sees the requester (self-profile partner).
      if (isOwn && r.partner) {
        return { status: r.status, partner: r.partner, since: null, pending: true };
      }
      if (r.partner?.username === profile!.username) {
        return { status: r.status, partner: { username: profile!.username, displayName: profile!.displayName, avatarUrl: profile!.avatarUrl }, since: null, pending: true };
      }
      return { status: 'pending_partner', partner: null, since: null, pending: true };
    }
    return { status: r.status, partner: r.partner, since: r.since, pending: false };
  });

  function fmtDate(iso: string | null | undefined) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function saveCover(patch: { coverUrl?: string | null; coverColor?: string | null }) {
    if (coverBusy) return;
    coverBusy = true;
    coverErr = '';
    try {
      const res = await auth.updateProfile(patch);
      const d = (res as any)?.data;
      if (d) {
        me = d;
        profile = { ...profile, coverUrl: d.coverUrl, coverColor: d.coverColor };
      }
    } catch (e: any) {
      coverErr = e.message || 'Gagal menyimpan sampul';
    } finally {
      coverBusy = false;
    }
  }

  async function onCoverFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { coverErr = 'File harus berupa gambar'; return; }
    if (file.size > 10 * 1024 * 1024) { coverErr = 'Gambar maks 10MB'; return; }
    coverErr = '';
    coverBusy = true;
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result as string);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = dataUrl;
      });
      const W = 1280, H = 400;
      const scale = Math.max(W / img.width, H / img.height);
      const sw = img.width * scale, sh = img.height * scale;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak didukung');
      ctx.drawImage(img, (W - sw) / 2, (H - sh) / 2, sw, sh);
      let out = canvas.toDataURL('image/jpeg', 0.85);
      // downscale quality if data URL still too large for backend (approx 400k limit)
      const maxLen = 380_000;
      let q = 0.85;
      while (out.length > maxLen && q > 0.3) {
        q -= 0.1;
        out = canvas.toDataURL('image/jpeg', q);
      }
      if (out.length > maxLen) throw new Error('Cover image too large after compression');
      coverMenuOpen = false;
      await saveCover({ coverUrl: out, coverColor: null });
    } catch (e: any) {
      coverErr = e.message || 'Gagal mengunggah sampul';
    } finally {
      coverBusy = false;
    }
  }

  function onProfileKey(e: KeyboardEvent) {
    if (e.key === 'Escape') avatarViewer = false;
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
      myReactions = data.userReactions || {};
      reactionTotals = data.totals || {};
    } else {
      posts = [...posts, ...(data.posts || [])];
      reactions = { ...reactions, ...(data.reactions || {}) };
      myReactions = { ...myReactions, ...(data.userReactions || {}) };
      reactionTotals = { ...reactionTotals, ...(data.totals || {}) };
    }
    pagination = data.pagination || pagination;
  }

  async function handleReact(postId: string, emoji: string) {
    try {
      const result = await feed.react(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        myReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      error = `Gagal react: ${e.message}`;
    }
  }

  async function handleUnreact(postId: string, emoji: string) {
    try {
      const result = await feed.unreact(postId, emoji);
      const d = result?.data;
      if (d) {
        reactions[postId] = d.counts || reactions[postId] || {};
        myReactions[postId] = d.userReactions || [];
        reactionTotals[postId] = d.total ?? reactionTotals[postId] ?? 0;
      }
    } catch (e: any) {
      error = `Gagal unreact: ${e.message}`;
    }
  }

  async function handleDelete(postId: string) {
    try {
      await feed.remove(postId);
      posts = posts.filter((p: any) => p.id !== postId);
      pagination = { ...pagination, count: Math.max(0, (pagination.count || 0) - 1) };
    } catch (e: any) {
      error = `Gagal hapus post: ${e.message}`;
      throw e;
    }
  }

  async function handleReply(postId: string, text: string) {
    // FeedPost already POSTs the reply; just bump a refresh flag locally.
    const idx = posts.findIndex((p: any) => p.id === postId);
    if (idx >= 0) {
      posts[idx] = { ...posts[idx], _replyRefresh: (posts[idx]._replyRefresh || 0) + 1 };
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

<svelte:window onkeydown={onProfileKey} />

<div class="fb-wrap">
  {#if loading}
    <p class="muted center">Memuat profil…</p>
  {:else if !profile}
    <div class="card center">
      <p>Profil tidak ditemukan.</p>
      <p><a href="/">Beranda</a></p>
    </div>
  {:else}
    <div class="cover">
      {#if profile.coverUrl}
        <img class="cover-img" src={profile.coverUrl} alt="Sampul profil" />
      {:else if profile.coverColor}
        <div class="cover-color" style={`background:${profile.coverColor}`}></div>
      {/if}

      {#if isOwn}
        <div class="cover-tools">
          <button
            class="btn cover-btn"
            type="button"
            aria-expanded={coverMenuOpen}
            disabled={coverBusy}
            onclick={() => (coverMenuOpen = !coverMenuOpen)}
          >📷 Edit sampul</button>

          {#if coverMenuOpen}
            <div class="cover-menu">
              <button type="button" onclick={() => coverInput?.click()}>Unggah foto</button>
              <div class="cover-colors">
                {#each COVER_COLORS as c (c)}
                  <button
                    class="swatch"
                    style={`background:${c}`}
                    type="button"
                    aria-label={`Warna sampul ${c}`}
                    onclick={() => { coverMenuOpen = false; saveCover({ coverUrl: null, coverColor: c }); }}
                  ></button>
                {/each}
              </div>
              <button type="button" class="danger-link" onclick={() => { coverMenuOpen = false; saveCover({ coverUrl: null, coverColor: null }); }}>Hapus sampul</button>
            </div>
          {/if}

          <input bind:this={coverInput} type="file" accept="image/*" hidden onchange={onCoverFile} />
        </div>
      {/if}
    </div>

    {#if coverErr}<p class="cover-err">{coverErr}</p>{/if}

    <div class="header-card">
      <div class="header-flex">
        {#if profile.avatarUrl}
          <button
            class="avatar-view-btn"
            type="button"
            aria-label="Lihat foto profil"
            onclick={() => (avatarViewer = true)}
          >
            <img class="big-avatar" src={profile.avatarUrl} alt="Foto profil" />
          </button>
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
          {#if relView && (relView.status === 'in_relationship' || relView.status === 'engaged' || relView.status === 'married' || relView.status === 'complicated' || (relView.status === 'pending_partner' && !isOwn))}
            <p class="rel-line">
              <span class="rel-heart" aria-hidden="true">❤️</span>
              <span>{relLabel(relView.status)}</span>
              {#if relView.partner}
                <span>dengan</span>
                <a class="rel-link" href={`/${relView.partner.username}`}>@{relView.partner.username}</a>
                {#if relView.since}
                  <span class="rel-since">· Sejak {fmtSince(relView.since)}</span>
                {/if}
              {:else if relView.status === 'pending_partner'}
                <span class="muted">· menunggu persetujuan</span>
              {/if}
            </p>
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

    {#if isOwn && tab === 'posts'}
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
    {/if}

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
              userReactions={myReactions[post.id] || []}
              reactions={reactions[post.id] || {}}
              totalReactionCount={reactionTotals[post.id]}
              onReact={(emoji) => handleReact(post.id, emoji)}
              onUnreact={(emoji) => handleUnreact(post.id, emoji)}
              onDelete={() => handleDelete(post.id)}
              onReply={(text) => handleReply(post.id, text)}
              isOwner={post.userId === me.id}
              currentUser={me}
              onEdit={(updated) => {
                posts = posts.map((p: any) => (p.id === updated.id ? { ...p, ...updated } : p));
              }}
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

        {#if relView && (relView.status !== 'none' && relView.status !== 'single')}
          <div class="rel-card-about">
            <div class="rel-card-head">
              <span class="rel-heart" aria-hidden="true">❤️</span>
              <h3>Hubungan</h3>
            </div>
            <div class="rel-card-main">
              {#if relView.partner?.avatarUrl}
                <img class="rel-about-avatar" src={relView.partner.avatarUrl} alt="" />
              {:else if relView.partner}
                <div class="rel-about-avatar rel-about-fallback">{(relView.partner.displayName || relView.partner.username).slice(0, 2).toUpperCase()}</div>
              {/if}
              <div class="rel-card-meta">
                <strong>{relLabel(relView.status)}</strong>
                {#if relView.partner}
                  <span>
                    <a class="rel-link" href={`/${relView.partner.username}`}>@{relView.partner.username}</a>
                    {#if relView.partner.displayName}<span class="muted">· {relView.partner.displayName}</span>{/if}
                  </span>
                  {#if relView.since}
                    <span class="muted">Sejak {fmtSince(relView.since)}</span>
                  {/if}
                {:else if relView.status === 'pending_partner'}
                  <span class="muted">Menunggu persetujuan pasangan</span>
                {/if}
              </div>
            </div>
          </div>
        {/if}

        <div class="about-stats">
          <div class="stat">
            <strong>{pagination.count || posts.length}</strong>
            <span>Postingan</span>
          </div>
          <div class="stat">
            <strong>—</strong>
            <span>Reaksi</span>
          </div>
        </div>

        <dl>
          {#if profile.bio}
            <div class="bio-row">
              <dt>Bio</dt>
              <dd>{profile.bio}</dd>
            </div>
          {/if}
          <div>
            <dt>Nama</dt>
            <dd>{profile.displayName || '-'}</dd>
          </div>
          <div>
            <dt>Username</dt>
            <dd>@{profile.username}</dd>
          </div>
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

{#if avatarViewer && profile?.avatarUrl}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="avatar-viewer" onclick={() => (avatarViewer = false)} role="dialog" aria-modal="true" aria-label="Foto profil besar">
    <div class="avatar-viewer-card" onclick={(e) => e.stopPropagation()}>
      <button class="avatar-viewer-close" type="button" aria-label="Tutup" onclick={() => (avatarViewer = false)}>×</button>
      <img src={profile.avatarUrl} alt="Foto profil" />
    </div>
  </div>
{/if}

<style>
  .fb-wrap {
    width: 100%;
    max-width: 960px;
    margin: 0 auto 3rem;
    padding: 0 1rem;
    scrollbar-gutter: stable;  /* keep width stable when scrollbar appears/disappears */
  }

  .cover {
    position: relative;
    height: 280px;
    border-radius: 0 0 12px 12px;
    background: linear-gradient(135deg, var(--accent) 0%, #1e40af 60%, #111827 100%);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
    overflow: hidden;
    scrollbar-gutter: stable;
  }

  .cover-img,
  .cover-color {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .cover-img {
    object-fit: cover;
    display: block;
  }

  .cover-tools {
    position: absolute;
    right: 12px;
    bottom: 12px;
    z-index: 3;
  }

  .cover-btn {
    padding: 0.4rem 0.8rem;
    font-size: 0.8rem;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
  }

  .cover-menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    width: 240px;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.16);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .cover-menu > button {
    width: 100%;
    text-align: left;
    padding: 0.55rem 0.7rem;
    font-size: 0.82rem;
    font-weight: 600;
    border-radius: 8px;
    background: transparent;
    border: none;
    cursor: pointer;
  }

  .cover-menu > button:hover {
    background: #f3f4f6;
  }

  .cover-menu .danger-link {
    color: #dc2626;
  }

  .cover-colors {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    padding: 0.35rem;
  }

  .swatch {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 8px;
    border: none;
    cursor: pointer;
    transition: transform 0.12s ease;
  }

  .swatch:hover {
    transform: scale(1.08);
  }

  .cover-err {
    color: #b91c1c;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    padding: 0.55rem 0.8rem;
    font-size: 0.82rem;
    margin: 0.75rem 0 0;
  }

  .avatar-view-btn {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    flex-shrink: 0;
    border-radius: 50%;
  }

  .avatar-view-btn:hover .big-avatar {
    transform: scale(1.02);
  }

  .avatar-viewer {
    position: fixed;
    inset: 0;
    z-index: 1200;
    background: rgba(0, 0, 0, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .avatar-viewer-card {
    position: relative;
    max-width: min(520px, 100%);
    max-height: 88dvh;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .avatar-viewer-card img {
    max-width: 100%;
    max-height: 88dvh;
    border-radius: 16px;
    display: block;
  }

  .avatar-viewer-close {
    position: absolute;
    top: -52px;
    right: 0;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: none;
    background: rgba(255, 255, 255, 0.15);
    color: #fff;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .avatar-viewer-close:hover {
    background: rgba(255, 255, 255, 0.3);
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

  .about-stats {
    display: flex;
    gap: 1.5rem;
    margin-bottom: 1.25rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid #f1f2f4;
  }

  .about-stats .stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    flex: 1;
  }

  .about-stats .stat strong {
    font-size: 1.4rem;
    font-weight: 700;
    color: var(--text);
    line-height: 1;
  }

  .about-stats .stat span {
    font-size: 0.75rem;
    color: #6b7280;
    margin-top: 2px;
  }

  .about dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.5rem 1rem;
    align-items: start;
    margin: 0;
    font-size: 0.9rem;
  }

  .about dl > div {
    display: contents;
  }

  .about dt {
    font-weight: 600;
    color: #374151;
    white-space: nowrap;
  }

  .about dd {
    margin: 0;
    color: var(--text);
    word-break: break-word;
  }

  .about .bio-row dd {
    white-space: pre-wrap;
    line-height: 1.5;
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
    background: #ffffff;
    color: var(--text);
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    padding: 0.45rem 0.95rem;
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition: background 0.15s ease, box-shadow 0.15s ease;
  }

  .btn:hover {
    background: var(--accent-bg);
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.18);
  }

  .btn.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #ffffff;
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

    .cover-tools {
      right: 8px;
      bottom: 8px;
    }

    .cover-menu {
      width: 220px;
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

  .rel-line {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 6px;
    font-size: 14px;
  }
  .rel-heart { font-size: 13px; }
  .rel-link {
    color: var(--accent, #2563eb);
    font-weight: 600;
    text-decoration: none;
  }
  .rel-link:hover { text-decoration: underline; }
  .rel-since { color: var(--text-muted); }
  .rel-card-about {
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 14px 16px;
    margin-bottom: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--bg);
  }
  .rel-card-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .rel-card-head h3 {
    margin: 0;
    font-size: 15px;
  }
  .rel-card-main {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .rel-about-avatar {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
  }
  .rel-about-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent, #2563eb), var(--accent-hover, #1d4ed8));
  }
  .rel-card-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

</style>
