<script lang="ts">
  type Variant = 'sm' | 'md' | 'lg';

  let {
    variant = 'md',
    href,
  }: {
    variant?: Variant;
    href?: string;
  } = $props();
</script>

{#if href}
  <a class="brand brand-{variant}" href={href}>
    <span class="brand-mark">H</span>
    <span class="brand-text">
      <span class="brand-name">Hub App</span>
      <span class="brand-url">hub.budd.my.id</span>
    </span>
  </a>
{:else}
  <div class="brand brand-{variant}">
    <span class="brand-mark">H</span>
    <span class="brand-text">
      <span class="brand-name">Hub App</span>
      <span class="brand-url">hub.budd.my.id</span>
    </span>
  </div>
{/if}

<style>
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: #0f172a;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    border-radius: 12px;
    background: var(--accent);
    color: #ffffff;
    font-weight: 700;
    box-shadow: 0 6px 16px rgba(var(--accent-rgb), 0.28);
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
  }

  .brand-name {
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  .brand-url {
    margin-top: 2px;
    font-weight: 500;
    color: #64748b;
  }

  .brand-sm {
    gap: 8px;
  }

  .brand-sm .brand-mark {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    font-size: 13px;
  }

  .brand-sm .brand-name {
    font-size: 14px;
  }

  .brand-sm .brand-url {
    font-size: 10px;
  }

  .brand-md {
    gap: 10px;
  }

  .brand-md .brand-mark {
    width: 36px;
    height: 36px;
    border-radius: 12px;
    font-size: 16px;
  }

  .brand-md .brand-name {
    font-size: 17px;
  }

  .brand-md .brand-url {
    font-size: 11px;
  }

  .brand-lg {
    gap: 12px;
  }

  .brand-lg .brand-mark {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    font-size: 17px;
  }

  .brand-lg .brand-name {
    font-size: 17px;
  }

  .brand-lg .brand-url {
    font-size: 11px;
  }
</style>
