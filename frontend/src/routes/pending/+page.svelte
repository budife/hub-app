<script lang="ts">
  import { goto } from '$app/navigation';
  import AuthShell from '../../lib/components/AuthShell.svelte';
  import Brand from '../../lib/components/Brand.svelte';

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      goto('/landing');
    }
  }
</script>

<svelte:head>
  <title>Menunggu Persetujuan - Hub App</title>
</svelte:head>

<AuthShell hideMobileBrand>
      <Brand variant="lg" />
  <div class="mode-copy center">
    <div class="icon-wrap">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <circle cx="12" cy="12" r="9" />
        <path stroke-linecap="round" d="M12 7v5l3 2" />
      </svg>
    </div>
    <h2 class="auth-title">Pending Approval</h2>
    <p class="auth-sub">
      Akun Anda telah dibuat dan sedang menunggu persetujuan admin. Admin akan meninjau permintaan
      Anda segera. Silakan periksa kembali nanti.
    </p>
  </div>

  <button class="btn-primary" type="button" onclick={logout}>Kembali ke Beranda</button>
</AuthShell>

<style>
  .mode-copy {
    text-align: left;
  }

  .mode-copy.center {
    text-align: center;
  }

  .icon-wrap {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    margin: 0 auto 16px;
    border-radius: 16px;
    background: var(--accent-bg);
    color: var(--accent);
  }

  .icon-wrap svg {
    width: 28px;
    height: 28px;
  }

  .auth-title {
    color: var(--accent);
    font-size: 24px;
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }

  .auth-sub {
    margin-top: 6px;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .btn-primary {
    width: 100%;
    margin-top: 24px;
    padding: 12px;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    color: #ffffff;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 1px 2px rgba(var(--accent-rgb), 0.3);
    transition: background 0.15s ease, transform 0.1s ease;
  }

  .btn-primary:hover {
    background: var(--accent-hover);
  }

  .btn-primary:active {
    transform: scale(0.99);
  }
</style>
