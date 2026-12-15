<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title?: string;
    class?: string;
    maxWidth?: string;
    children: Snippet;
  }

  let { title, class: className = '', maxWidth = '1000px', children }: Props = $props();
</script>

<div class="page-container" style="--max-width: {maxWidth}">
  {#if title}
    <h1 class="page-title">{title}</h1>
  {/if}
  <div class="page-content {className}">
    {@render children()}
  </div>
</div>

<style>
  .page-container {
    width: 100%;
    max-width: var(--max-width);
    margin: 0 auto;
    padding: 20px;
  }

  @media (max-width: 768px) {
    .page-container {
      padding: 16px;
    }
  }

  @media (max-width: 480px) {
    .page-container {
      padding: 12px;
    }
  }

  .page-title {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.25;
    margin-bottom: 20px;
    color: var(--accent);
    text-align: left;
  }

  .page-content {
    width: 100%;
  }
</style>
