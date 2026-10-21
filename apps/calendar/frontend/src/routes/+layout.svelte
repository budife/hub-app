<script lang="ts">
  import favicon from '#lib/assets/favicon.svg';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();

  const links = [
    { href: '/', label: 'Dashboard' },
    { href: '/calendar', label: 'Calendar' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/review', label: 'Review' },
    { href: '/map', label: 'Journey' },
    { href: '/login', label: 'Login' },
  ];
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<nav class="navbar">
  <span class="brand">Budd &amp; Eca</span>
  <div class="links">
    {#each links as l}
      <a href={l.href}>{l.label}</a>
    {/each}
  </div>
</nav>

<main>
  {@render children()}
</main>

<style>
  :global(body) { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #fff0f5; color: #4a4a4a; }
  .navbar { display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1.25rem; background: #a8738b; color: #fff; position: sticky; top: 0; z-index: 100; }
  .brand { font-size: 1.1rem; letter-spacing: 1px; }
  .links { display: flex; gap: 1rem; flex-wrap: wrap; }
  .links a { color: #fff; text-decoration: none; font-size: 0.9rem; opacity: 0.9; }
  .links a:hover { opacity: 1; text-decoration: underline; }
  main { padding: 1.25rem; }
</style>
