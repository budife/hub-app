<script lang="ts">
  import favicon from '#lib/assets/favicon.svg';
  import type { LayoutProps } from './$types';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getUser, resetUser } from '../lib/auth';

  let { children }: LayoutProps = $props();

  let user = $state<any>(null);
  let checked = $state(false);
  let profileOpen = $state(false);
  let loginOpen = $state(false);

  let isFullBleed = $derived(page.url.pathname === '/calendar' || page.url.pathname === '/map');

  const links = [
    { href: '/', label: 'Dashboard' },
    { href: '/calendar', label: 'Calendar' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/review', label: 'Review' },
    { href: '/map', label: 'Journey' },
    { href: '/tracking', label: 'Tracking' },
  ];

  async function checkAuth() {
    user = await getUser();
    checked = true;
  }

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      resetUser();
      user = null;
      goto('/login');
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

  onMount(() => {
    checkAuth();
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  });
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<div class="app-shell">
  <nav class="navbar">
    <div class="nav-brand">
      <a class="brand" href="/">Hub</a>
    </div>

    <div class="links">
      {#each links as l}
        <a href={l.href} class:active={page.url.pathname === l.href}>{l.label}</a>
      {/each}

      {#if checked}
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
      {/if}
    </div>
  </nav>

  <main class:full-screen={isFullBleed} class:content-container={!isFullBleed}>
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
    padding: 0.5rem 1.25rem;
    position: sticky;
    top: 0;
    z-index: 100;
    background: var(--surface);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
    color: var(--text);
    flex-shrink: 0;
  }

  .nav-brand {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .brand {
    font-size: 1.15rem;
    font-weight: 800;
    color: var(--accent);
    text-decoration: none;
    letter-spacing: 0.5px;
  }

  .links {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
    align-items: center;
  }

  .links a {
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.85rem;
    padding: 0.35rem 0.7rem;
    border-radius: 8px;
    transition: background 0.15s, color 0.15s;
  }

  .links a:hover {
    color: var(--accent);
    background: rgba(201, 160, 174, 0.10);
  }

  .links a.active {
    color: var(--accent);
    background: rgba(201, 160, 174, 0.16);
    font-weight: 600;
  }

  .nav-btn {
    background: var(--surface);
    border: 1px solid var(--border-strong);
    color: var(--text);
    border-radius: 8px;
    padding: 0.32rem 0.85rem;
    font-size: 0.82rem;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;
  }

  .nav-btn:hover {
    background: rgba(201, 160, 174, 0.12);
    color: var(--accent);
  }

  /* Dropdown */
  .dropdown {
    position: relative;
  }

  .dropdown.open .dropdown-toggle {
    background: rgba(201, 160, 174, 0.12);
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
    transition: transform 0.2s;
  }

  .dropdown.open .caret {
    transform: rotate(180deg);
  }

  .dropdown-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    min-width: 190px;
    background: var(--surface-solid);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(201, 24, 74, 0.12);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    display: none;
    z-index: 1000;
    padding: 0.3rem;
  }

  .dropdown.open .dropdown-menu {
    display: block;
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 0.9rem;
    color: var(--text);
    text-decoration: none;
    font-size: 0.85rem;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.15s;
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
  }

  .dropdown-item:hover {
    background: rgba(201, 160, 174, 0.10);
    color: var(--accent);
  }

  .dropdown-icon {
    font-size: 1rem;
    width: 1.4rem;
    text-align: center;
  }

  .dropdown-divider {
    height: 1px;
    background: var(--border);
    margin: 0.25rem 0;
  }

  /* Layout Main Containers */
  main.content-container {
    flex: 1;
    width: 100%;
    max-width: 1100px;
    margin: 0 auto;
    padding: 1.5rem 1rem;
    box-sizing: border-box;
  }

  main.full-screen {
    flex: 1;
    display: flex;
    flex-direction: column;
    height: calc(100dvh - 49px);
    overflow: hidden;
    padding: 0;
    box-sizing: border-box;
  }
</style>
