<script lang="ts">
  import favicon from '#lib/assets/favicon.svg';
  import type { LayoutProps } from './$types';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let { children }: LayoutProps = $props();

  let user = $state<any>(null);
  let checked = $state(false);

  const links = [
    { href: '/', label: 'Dashboard' },
    { href: '/calendar', label: 'Calendar' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/review', label: 'Review' },
    { href: '/map', label: 'Journey' },
  ];

  async function checkAuth() {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      user = res.ok ? (await res.json()).data : null;
    } catch { user = null; }
    finally { checked = true; }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    user = null;
    goto('/login');
  }

  onMount(checkAuth);
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<nav class="navbar">
  <a class="brand" href="/">Budd &amp; Eca</a>
  <div class="links">
    {#each links as l}
      <a href={l.href}>{l.label}</a>
    {/each}
    {#if checked}
      {#if user}
        <button class="nav-btn" onclick={logout}>Logout ({user.username})</button>
      {:else}
        <a href="/login">Login</a>
      {/if}
    {/if}
  </div>
</nav>

<main>
  {@render children()}
</main>

<style>
  :global(body) { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #fff0f5; color: #4a4a4a; }
  .navbar { display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1.25rem; background: #a8738b; color: #fff; position: sticky; top: 0; z-index: 100; }
  .brand { font-size: 1.1rem; letter-spacing: 1px; color: #fff; text-decoration: none; }
  .links { display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; }
  .links a { color: #fff; text-decoration: none; font-size: 0.9rem; opacity: 0.9; }
  .links a:hover { opacity: 1; text-decoration: underline; }
  .nav-btn { background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.45); color: #fff; border-radius: 999px; padding: 0.28rem 0.8rem; font-size: 0.8rem; cursor: pointer; }
  .nav-btn:hover { background: rgba(255, 255, 255, 0.28); }
  main { padding: 1.25rem; }
</style>
