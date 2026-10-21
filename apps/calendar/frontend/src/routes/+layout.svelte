<script lang="ts">
  import favicon from '#lib/assets/favicon.svg';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<nav class="navbar">
  <a href="/">Calendar</a>
  <a href="/timeline">Timeline</a>
  <a href="/review">Review</a>
  <a href="/login">Login</a>
</nav>

<main>
  {@render children()}
</main>

<style>
  .navbar { display: flex; gap: 1rem; padding: 1rem; background: #1f2937; color: #fff; }
  .navbar a { color: #fff; text-decoration: none; }
  main { padding: 1rem; }
</style>
