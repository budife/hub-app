<script lang="ts">
  import favicon from '#lib/assets/favicon.svg';
  import { getCurrentSeason, applySeason } from '#lib/theme';
  import type { LayoutProps } from './$types';
  import { page } from '$app/state';
  import { getUser, userStore, resetUser } from '../lib/auth';
  import { onMount } from 'svelte';

  let { children, data }: LayoutProps = $props();

  let user = $state(data.user);
  let profileOpen = $state(false);
  let loginOpen = $state(false);

  let isFullBleed = $derived(data.isFullBleed);
  let isMiniProject = $derived(page.url.pathname.startsWith('/mini-projects/') && page.url.pathname !== '/mini-projects');
  let showNav = $derived(true);

  onMount(() => {
    // Apply seasonal theme
    const season = getCurrentSeason();
    applySeason(season);

    getUser().then((u) => {
      user = u;
    });
    const unsubscribe = userStore.subscribe((u) => {
      user = u;
    });
    return unsubscribe;
  });

  const links = [
    { href: '/', label: 'Dashboard' },
    { href: '/feed', label: 'Feed' },
    { href: '/calendar', label: 'Calendar' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/review', label: 'Review' },
    { href: '/map', label: 'Journey' },
    { href: '/mini-projects', label: 'Mini Projects' },
    { href: '/scrap-book', label: 'Scrap Book Digital' },
    { href: '/admin/approvals', label: 'Approvals', adminOnly: true },
  ];

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      resetUser();
      user = null;
    }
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
  }
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<div class="app-shell">
  {#if showNav}
  <nav class="navbar">
    <div class="nav-brand">
      <a class="brand" href="/">Hub App</a>
    </div>

    <div class="links">
      {#each links as l}
        {#if !l.adminOnly || user?.role === 'admin'}
          <a href={l.href} class:active={page.url.pathname === l.href}>{l.label}</a>
        {/if}
      {/each}

      {#if user}
        <div class="dropdown" class:open={profileOpen}>
          <button class="nav-btn dropdown-toggle" onclick={toggleProfile}>
            Profil
            <span class="caret"></span>
          </button>
          <div class="dropdown-menu">
            <a href="/profile" class="dropdown-item" onclick={toggleProfile}>
              <span class="dropdown-icon">⚙️</span>
              Pengaturan
            </a>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" onclick={logout}>
              <span class="dropdown-icon">🚪</span>
              Logout ({user.username})
            </button>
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

  <main class:full-screen={isFullBleed} class:mini-project={isMiniProject} class:content-container={!isFullBleed && !isMiniProject}>
    {@render children()}
  </main>
</div>

<style>
  :global(body) {
    margin: 0;
    background: var(--bg);
    color: var(--text);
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
    background: rgba(15, 20, 25, 0.75);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border-bottom: 1px solid var(--border);
    color: var(--text);
    flex-shrink: 0;
    gap: 1.5rem;
  }

  .nav-brand {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
  }

  .brand {
    font-size: 1.1rem;
    font-weight: 800;
    background: linear-gradient(120deg, var(--text) 0%, var(--accent-soft) 100%);
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    text-decoration: none;
    letter-spacing: 0.3px;
  }

  .links {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    align-items: center;
    flex: 1;
  }

  .links a {
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.8rem;
    font-weight: 500;
    padding: 0.4rem 0.65rem;
    border-radius: 8px;
    transition: all 0.15s ease;
  }

  .links a:hover {
    color: var(--accent);
    background: var(--accent-bg);
  }

  .links a.active {
    color: var(--accent);
    background: var(--accent-bg-strong);
    font-weight: 600;
  }

  .nav-btn {
    background: transparent;
    border: 1px solid var(--border-strong);
    color: var(--text);
    border-radius: 8px;
    padding: 0.35rem 0.8rem;
    font-size: 0.8rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    white-space: nowrap;
  }

  .nav-btn:hover {
    background: var(--accent-bg);
    color: var(--accent);
    border-color: var(--accent);
  }

  /* Dropdown */
  .dropdown {
    position: relative;
  }

  .dropdown.open .dropdown-toggle {
    background: var(--accent-bg);
    color: var(--accent);
    border-color: var(--accent);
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
    border-top: 4px solid var(--text-muted);
    transition: transform 0.2s ease;
  }

  .dropdown.open .caret {
    transform: rotate(180deg);
  }

  .dropdown-menu {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    min-width: 180px;
    background: var(--surface-solid);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: 0 10px 32px rgba(0, 0, 0, 0.42);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    display: none;
    z-index: 1000;
    padding: 0.4rem;
    overflow: hidden;
  }

  .dropdown.open .dropdown-menu {
    display: block;
    animation: slideDown 0.15s ease;
  }

  @keyframes slideDown {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 0.85rem;
    color: var(--text);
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
    background: var(--accent-bg);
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
    background: var(--border);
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

  @media (max-width: 768px) {
    main.full-screen { height: calc(100dvh - 49px); }
  }
</style>
