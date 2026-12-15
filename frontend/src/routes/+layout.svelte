<script lang="ts">
  import Brand from '#lib/components/Brand.svelte';
  import favicon from '#lib/assets/favicon.svg';
  import { getCurrentSeason, applySeason } from '#lib/theme';
  import type { LayoutProps } from './$types';
  import { page } from '$app/state';
  import { getUser, userStore, resetUser } from '../lib/auth';
  import {
    notifState,
    toastState,
    loadNotifications,
    subscribeNotifications,
    unsubscribeNotifications,
    markAllRead,
    hideToast,
    notifText,
    notifTimeAgo,
  } from '../lib/notifications.svelte';
  import { startRealtime, stopRealtime } from '../lib/realtime';
  import { onMount } from 'svelte';
import { goto } from '$app/navigation';

  let { children, data }: LayoutProps = $props();

  let user = $state(data.user);
  let profileOpen = $state(false);
  let loginOpen = $state(false);
  let notifOpen = $state(false);
  let notifExpanded = $state(false);
  let rtReady = $state(false);

  let linksEl = $state<HTMLDivElement | null>(null);
  let pill = $state({ left: 0, width: 0, ready: false });

  function measurePill() {
    if (!linksEl) return;
    const el = linksEl.querySelector(`a[data-href="${page.url.pathname}"]`) as HTMLElement | null;
    if (!el) {
      pill = { ...pill, ready: false };
      return;
    }
    pill = { left: el.offsetLeft, width: el.offsetWidth, ready: true };
  }

  $effect(() => {
    // Recompute on navigation
    const _path = page.url.pathname;
    requestAnimationFrame(measurePill);
  });

  let isFullBleed = $derived(data.isFullBleed);
  let isMiniProject = $derived(page.url.pathname.startsWith('/mini-projects/') && page.url.pathname !== '/mini-projects');
  let showNav = $derived(Boolean(user) && !(data as any).isAuthPage);

  onMount(() => {
    // Apply seasonal theme
    const season = getCurrentSeason();
    applySeason(season);

    // Server load already resolved the session (including silent refresh);
    // only hit the API on the client when SSR had no user yet.
    if (data.user) {
      // Seed the store so the immediate subscription value is not null.
      userStore.set(data.user);
    } else {
      getUser().then((u) => {
        user = u;
      });
    }
    const unsubscribe = userStore.subscribe((u) => {
      user = u;
    });
    return unsubscribe;
  });

  // Live: realtime feed + notifications, only while signed in.
  $effect(() => {
    if (user) {
      if (!rtReady) {
        rtReady = true;
        startRealtime();
        subscribeNotifications();
        loadNotifications();
      }
    } else if (rtReady) {
      rtReady = false;
      stopRealtime();
      unsubscribeNotifications();
      notifOpen = false;
    }
  });

  // Auto-dismiss toast.
  $effect(() => {
    if (!toastState.visible) return;
    const t = setTimeout(() => hideToast(), 7000);
    return () => clearTimeout(t);
  });

  const links = [
    { href: '/', label: 'Beranda', icon: 'M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z' },
    { href: '/calendar', label: 'Calendar', icon: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
    { href: '/timeline', label: 'Timeline', icon: 'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
    { href: '/review', label: 'Review', icon: 'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 17l-5.3 2.6 1-5.8L3.5 9.7l5.9-.9z' },
    { href: '/map', label: 'Journey', icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14' },
    { href: '/mini-projects', label: 'Mini Projects', icon: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
    { href: '/scrap-book', label: 'Scrap Book Digital', icon: 'M6 4h12v17l-6-3.5L6 21z' },
  ];

  function isActive(link: { href: string }): boolean {
    if (link.href === '/') {
      return page.url.pathname === '/' || page.url.pathname === '/feed';
    }
    return page.url.pathname === link.href;
  }

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      resetUser();
      user = null;
      profileOpen = false;
      notifOpen = false;
      goto('/login');
    }
  }


  const NOTIF_LIMIT = 10;
  const visibleNotifs = $derived(notifExpanded ? notifState.items : notifState.items.slice(0, NOTIF_LIMIT));
  const notifHiddenMore = $derived(notifState.items.length > NOTIF_LIMIT);

  function notifTarget(n: any): string {
    if (n.postId) return `/post/${n.postId}`;
    if (n.type === 'mention' && n.postId) return `/post/${n.postId}`;
    return '/feed';
  }

  function toggleProfile() {
    profileOpen = !profileOpen;
  }

  function toggleLogin() {
    loginOpen = !loginOpen;
  }

  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.dropdown')) {
      profileOpen = false;
      loginOpen = false;
    }
    if (!target.closest('.notif-wrap')) {
      notifOpen = false;
    }
  }
async function respondRelationship(n: any, action: 'accept' | 'reject') {
  try {
    const actor = n.actor?.username || '';
    const res = await fetch(`/api/users/${actor}/relationship/${action}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: actor }),
    });
    if (!res.ok) return;
    await loadNotifications();
    await markAllRead();
  } catch { /* ignore */ }
}

</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<svelte:window onclick={handleClickOutside} />

<div class="app-shell">
  {#if showNav}
  <nav class="navbar">
    <div class="nav-brand">
      <a class="nav-brand-link" href="/"><Brand variant="sm" /></a>
    </div>

    <div class="links">
      {#each links as l}
        <a href={l.href} class:active={isActive(l)} aria-label={l.label} title={l.label}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={l.icon} /></svg>
          <span class="link-label">{l.label}</span>
        </a>
      {/each}
    </div>

    <div class="nav-actions">
      {#if user}
        <div class="notif-wrap">
          <button class="nav-btn bell-btn" class:open={notifOpen} type="button" onclick={() => (notifOpen = !notifOpen)} aria-label="Notifikasi" aria-expanded={notifOpen}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none">
              <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </svg>
            {#if notifState.unread > 0}<span class="notif-badge">{notifState.unread > 9 ? '9+' : notifState.unread}</span>{/if}
          </button>
          {#if notifOpen}
            <div class="notif-panel">
              <div class="notif-head">
                <span>Notifikasi</span>
                {#if notifState.unread > 0}
                  <button class="notif-read" type="button" onclick={markAllRead}>Tandai dibaca</button>
                {/if}
              </div>
              {#if notifState.items.length === 0}
                <p class="notif-empty">Belum ada notifikasi</p>
              {:else}
                {#each visibleNotifs as n (n.id)}
                  {#if n.type === 'relationship_request' && n.actor}
                    <div class="notif-item notif-rel" class:unread={!n.read}>
                      <span class="notif-text">{notifText(n)}</span>
                      <span class="notif-time">{notifTimeAgo(n.createdAt)}</span>
                      <span class="notif-rel-actions">
                        <button class="rel-btn rel-btn-accept" type="button" onclick={() => respondRelationship(n, 'accept')}>Terima</button>
                        <button class="rel-btn rel-btn-reject" type="button" onclick={() => respondRelationship(n, 'reject')}>Tolak</button>
                      </span>
                    </div>
                  {:else}
                    <button
                      class="notif-item"
                      class:unread={!n.read}
                      type="button"
                      onclick={() => {
                        notifOpen = false;
                        notifExpanded = false;
                        markAllRead();
                        goto(notifTarget(n));
                      }}
                    >
                      <span class="notif-text">{notifText(n)}</span>
                      <span class="notif-time">{notifTimeAgo(n.createdAt)}</span>
                    </button>
                  {/if}
                {/each}
                {#if notifHiddenMore}
                  <button
                    class="notif-more"
                    type="button"
                    onclick={() => (notifExpanded = !notifExpanded)}
                    aria-expanded={notifExpanded}
                  >
                    {notifExpanded ? 'Tutup' : `Lihat semua (${notifState.items.length})`}
                  </button>
                {/if}
              {/if}
            </div>
          {/if}
        </div>
        <div class="dropdown" class:open={profileOpen}>
          <button class="nav-btn profile-trigger" class:open={profileOpen} type="button" onclick={toggleProfile} aria-expanded={profileOpen} aria-label="Menu akun">
            <span class="dropdown-avatar">
              {#if user.avatarUrl}
                <img src={user.avatarUrl} alt="" />
              {:else}
                {(user.displayName || user.username).slice(0, 2).toUpperCase()}
              {/if}
            </span>
            <span class="profile-chevron" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </button>
          <div class="dropdown-menu">
            <a class="dropdown-head" href={`/${user.username}`} onclick={toggleProfile}>
              <span class="dropdown-avatar-lg">
                {#if user.avatarUrl}
                  <img src={user.avatarUrl} alt="" />
                {:else}
                  {(user.displayName || user.username).slice(0, 2).toUpperCase()}
                {/if}
              </span>
              <span class="dropdown-head-name">
                <span class="dropdown-head-display">{user.displayName || user.username}</span>
                <span class="dropdown-head-email">{user.email || '-'}</span>
              </span>
            </a>

            <div class="dropdown-divider"></div>

            <a href="/settings" class="dropdown-item" onclick={toggleProfile}>Settings</a>

            <div class="dropdown-divider"></div>

            <button class="dropdown-item logout-item" onclick={logout}>Logout</button>
          </div>
        </div>
      {:else}
        <div class="dropdown" class:open={loginOpen}>
          <button class="nav-btn dropdown-toggle" onclick={toggleLogin}>
            Login
            <span class="caret"></span>
          </button>
          <div class="dropdown-menu">
            <a href="/login" class="dropdown-item" onclick={toggleLogin}>
              <span class="dropdown-icon">🔓</span>
              Masuk
            </a>
            <a href="/register" class="dropdown-item" onclick={toggleLogin}>
              <span class="dropdown-icon">📝</span>
              Daftar
            </a>
          </div>
        </div>
      {/if}
    </div>
  </nav>
  {/if}

  <main class:full-screen={isFullBleed} class:mini-project={isMiniProject} class:landing-mode={!showNav} class:content-container={!isFullBleed && !isMiniProject && showNav}>
    {@render children()}
  </main>

  {#if toastState.visible}
    <button class="toast" type="button" onclick={() => { hideToast(); goto('/feed'); }}>
      {toastState.text}
      <span class="toast-action">Buka</span>
    </button>
  {/if}
</div>

<style>
  :global(body) {
    margin: 0;
    background: #ffffff;
    color: #1f2937;
    font-family: "Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }

  .navbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.65rem 1.5rem;
    position: sticky;
    top: 0;
    z-index: 100;
    background: #ffffff;
    border-bottom: 1px solid #e5e7eb;
    color: #1f2937;
    flex-shrink: 0;
    gap: 1.5rem;
  }

  .nav-brand-link {
    display: inline-flex;
    text-decoration: none;
    color: inherit;
  }

  .nav-brand {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
  }

  .links {
    display: flex;
    gap: 0.15rem;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    flex: 1;
  }

  .links a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .links a {
    color: #6b7280;
    text-decoration: none;
    font-size: 0.8rem;
    font-weight: 500;
    padding: 0.4rem 0.65rem;
    border-radius: 8px;
    transition: all 0.15s ease;
  }

  .links a:hover {
    color: var(--accent);
    background: #f3f4f6;
  }

  .links a.active {
    color: var(--accent);
    background: var(--accent-bg);
    font-weight: 600;
  }

  .nav-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: auto;
  }

  .nav-btn {
    background: transparent;
    border: 1px solid #d1d5db;
    color: #1f2937;
    border-radius: 8px;
    padding: 0.35rem 0.8rem;
    font-size: 0.8rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    white-space: nowrap;
  }

  .nav-btn:hover {
    background: #f3f4f6;
    color: var(--accent);
    border-color: var(--accent);
  }

  .bell-btn {
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .bell-btn svg {
    width: 18px;
    height: 18px;
    flex: none;
  }

  .bell-btn.open {
    background: #f3f4f6;
    color: var(--accent);
    border-color: var(--accent);
  }

  .profile-trigger {
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 50%;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: visible;
  }

  .profile-trigger .dropdown-avatar {
    width: 100%;
    height: 100%;
    border-radius: 50%;
  }

  .profile-trigger.open {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-bg);
  }

  .profile-chevron {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    border: 1px solid #d1d5db;
    color: #6b7280;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px;
    box-sizing: border-box;
    pointer-events: none;
  }

  /* Dropdown */
  .dropdown {
    position: relative;
  }

  .dropdown.open .profile-trigger {
    background: #f3f4f6;
    color: var(--accent);
  }

  .dropdown-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    justify-content: space-between;
    white-space: nowrap;
  }

  .caret {
    display: inline-block;
    width: 0;
    height: 0;
    margin-left: 4px;
    vertical-align: middle;
    border-left: 4px solid transparent;
    border-right: 4px solid transparent;
    border-top: 4px solid #6b7280;
    transition: transform 0.2s ease;
  }

  .dropdown.open .caret {
    transform: rotate(180deg);
  }

  .dropdown-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    width: 236px;
    min-width: 0;
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12);
    display: none;
    z-index: 1000;
    padding: 0.4rem;
    overflow: hidden;
  }

  .dropdown.open .dropdown-menu {
    display: block;
  }

  .dropdown-head {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 0.65rem 0.7rem;
    text-decoration: none;
    color: inherit;
  }

  .dropdown-head:hover .dropdown-head-display {
    text-decoration: underline;
  }

  .dropdown-avatar-lg {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
  }

  .dropdown-avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
  }

  .dropdown-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .dropdown-avatar-lg {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
  }

  .dropdown-avatar-lg img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .dropdown-head-name {
    min-width: 0;
  }

  .dropdown-head-display {
    font-size: 0.85rem;
    font-weight: 600;
    color: #1f2937;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dropdown-head-email {
    font-size: 0.72rem;
    color: #6b7280;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dropdown-badge {
    margin-left: auto;
    min-width: 20px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    text-align: center;
  }

  .logout-item {
    color: #b91c1c !important;
  }

  .logout-item:hover {
    background: #fef2f2 !important;
    color: #991b1b !important;
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 0.85rem;
    color: #1f2937;
    text-decoration: none;
    font-size: 0.8rem;
    font-weight: 500;
    border-radius: 7px;
    cursor: pointer;
    transition: all 0.12s ease;
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
  }

  .dropdown-item:hover {
    background: #f3f4f6;
    color: var(--accent);
  }

  .dropdown-icon {
    font-size: 0.95rem;
    width: 1.3rem;
    text-align: center;
    flex-shrink: 0;
  }

  .dropdown-divider {
    height: 1px;
    background: #e5e7eb;
    margin: 0.3rem 0;
  }

  /* Layout Main Containers */
  main.content-container {
    flex: 1;
    width: 100%;
    max-width: 1140px;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    box-sizing: border-box;
  }

  main.full-screen {
    flex: 1;
    display: flex;
    flex-direction: column;
    height: calc(100dvh - 60px);
    overflow: hidden;
    padding: 0;
    box-sizing: border-box;
  }

  main.mini-project {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 0;
    box-sizing: border-box;
  }

  main.landing-mode {
    flex: 1;
    padding: 0;
    box-sizing: border-box;
  }

  /* Mini Projects Nav */
  .mini-projects-nav {
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 0.5rem 1.25rem;
    z-index: 99;
  }

  .mini-projects-container {
    max-width: 1100px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
  }

  /* Notifications */
  .notif-wrap {
    position: relative;
  }

  .bell-btn {
    position: relative;
    padding-right: 0;
  }

  .notif-badge {
    position: absolute;
    top: -7px;
    right: -5px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: #ef4444;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
    pointer-events: none;
  }

  .notif-panel {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    width: min(340px, calc(100vw - 2rem));
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
    z-index: 1001;
    overflow: hidden;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.6rem 0.8rem;
    font-size: 0.8rem;
    font-weight: 700;
    border-bottom: 1px solid #e5e7eb;
  }

  .notif-read {
    background: none;
    border: none;
    color: var(--accent);
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }

  .notif-empty {
    margin: 0;
    padding: 1rem 0.8rem;
    font-size: 0.8rem;
    color: #6b7280;
  }

  .notif-item {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    border-bottom: 1px solid #f1f2f4;
    padding: 0.6rem 0.8rem;
    font-size: 0.8rem;
    color: #1f2937;
    cursor: pointer;
  }

  .notif-item:last-child {
    border-bottom: none;
  }

  .notif-item:hover {
    background: #f9fafb;
  }

  .notif-item.unread {
    background: #f0f7ff;
  }

  .notif-text {
    flex: 1;
    line-height: 1.4;
  }

  .notif-time {
    font-size: 0.7rem;
    color: #6b7280;
    white-space: nowrap;
  }

  .notif-more {
    display: block;
    width: 100%;
    text-align: center;
    background: #f8fafc;
    border: none;
    border-top: 1px solid #f1f2f4;
    padding: 0.6rem 0.8rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--accent);
    cursor: pointer;
  }

  .notif-more:hover {
    background: #f0f7ff;
  }

  .notif-text {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 1.25rem;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    background: #111827;
    color: #fff;
    border: none;
    border-radius: 10px;
    padding: 0.65rem 1rem;
    font-size: 0.8rem;
    cursor: pointer;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.25);
    z-index: 2000;
  }

  .toast-action {
    font-weight: 700;
    color: #93c5fd;
  }

  /* ===== Mobile navbar (below md / < 768px): single row, icon-only ===== */
  @media (max-width: 767px) {
    .navbar {
      height: 56px;
      padding: 0 10px;
      gap: 4px;
    }

    /* Left: logo mark only, brand text hidden */
    .nav-brand :global(.brand-text) {
      display: none;
    }
    .nav-brand :global(.brand-mark) {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      font-size: 14px;
      box-shadow: none;
    }

    /* Center: 7 icon-only buttons on one row */
    .links {
      flex-wrap: nowrap;
      gap: 2px;
    }
    .links a {
      width: 32px;
      height: 32px;
      padding: 0;
      gap: 0;
      justify-content: center;
      border-radius: 8px;
      color: #64748b;
    }
    .links a .link-label {
      display: none;
    }
    .links a:hover {
      background: #f1f5f9;
      color: #2563eb;
    }
    .links a.active {
      background: #eff6ff;
      color: #2563eb;
      font-weight: 500;
    }

    /* Right: notification + profile, compact */
    .nav-actions {
      gap: 6px;
    }
    .bell-btn,
    .profile-trigger {
      width: 32px;
      height: 32px;
    }
    .bell-btn svg {
      width: 16px;
      height: 16px;
    }

    main.full-screen { height: calc(100dvh - 56px); }

    /* tighter gutters on phones; profile pages are full-bleed and use 16px */
    main.content-container {
      padding: 1.25rem 1rem;
    }
  }

  /* sm (>= 640px) still below md: a touch more room between icons */
  @media (min-width: 640px) and (max-width: 767px) {
    .links { gap: 4px; }
  }

  /* Very narrow: keep the single row intact down to 320px */
  @media (max-width: 359px) {
    .navbar { gap: 2px; padding: 0 6px; }
    .nav-brand :global(.brand-mark) { width: 28px; height: 28px; }
    .links a { width: 28px; height: 28px; }
    .bell-btn,
    .profile-trigger { width: 28px; height: 28px; }
    .nav-actions { gap: 4px; }
  }

  .notif-rel {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: stretch;
    cursor: default;
  }
  .notif-rel-actions {
    display: flex;
    gap: 6px;
  }
  .rel-btn {
    border: none;
    border-radius: 8px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  .rel-btn-accept { background: var(--accent, #2563eb); color: #fff; }
  .rel-btn-reject { background: var(--bg, #f3f4f6); color: var(--text-muted); border: 1px solid var(--border); }

</style>
