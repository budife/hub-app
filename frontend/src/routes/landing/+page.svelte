<script lang="ts">
  import { oauth } from '#lib/api';
  import AuthShell from '../../lib/components/AuthShell.svelte';
  import Brand from '../../lib/components/Brand.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const googleEnabled = data.googleEnabled;

  let loading = $state(false);
  let error = $state('');

  async function startGoogleOAuth() {
    loading = true;
    error = '';
    try {
      const result = await oauth.start();
      window.location.href = result.authUrl;
    } catch (e: any) {
      error = e.message || 'Failed to start OAuth';
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Hub App — Masuk &amp; Daftar</title>
</svelte:head>

<AuthShell hideMobileBrand>
      <Brand variant="lg" />
  <div class="mode-copy">
    <h2 class="auth-title">Selamat Datang</h2>
    <p class="auth-sub">Share moments, track places, stay connected</p>
  </div>

  {#if error}
    <div class="feedback error" role="alert">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
        />
      </svg>
      <span>{error}</span>
    </div>
  {/if}

  <div class="auth-methods">
    {#if googleEnabled}
    <button class="btn-google" onclick={startGoogleOAuth} disabled={loading}>
      {#if loading}
        Connecting...
      {:else}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 01-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.86-3c-1.08.72-2.45 1.16-4.08 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0012 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29A7.2 7.2 0 014.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 000 10.76l3.98-3.09z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.99 11.99 0 0012 0 11.99 11.99 0 001.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
          />
        </svg>
        Continue with Google
      {/if}
    </button>

    <div class="divider">or</div>
    {/if}

    <a href="/login" class="btn btn-secondary">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      </svg>
      Sign in with Email
    </a>

    <a href="/login?mode=register" class="btn btn-secondary">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
        />
      </svg>
      Create Account
    </a>
  </div>

  <p class="form-note">
    This app requires admin approval to join. After signup, your request will be reviewed by an
    admin.
  </p>
</AuthShell>

<style>
  .mode-copy {
    text-align: left;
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

  .feedback {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 16px;
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
  }

  .feedback svg {
    width: 16px;
    height: 16px;
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .feedback.error {
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #b91c1c;
  }

  .auth-methods {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 24px;
  }

  .btn-google {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    padding: 12px;
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: #ffffff;
    color: var(--text);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, box-shadow 0.15s ease;
  }

  .btn-google:hover:not(:disabled) {
    background: var(--accent-bg);
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.18);
  }

  .btn-google:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .divider {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--text-dim);
    font-size: 12px;
    font-weight: 500;
  }

  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border-strong);
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    padding: 12px;
    border-radius: 999px;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition: background 0.15s ease, transform 0.1s ease;
  }

  .btn svg {
    width: 18px;
    height: 18px;
  }

  .btn-secondary {
    border: 1px solid var(--border-strong);
    background: var(--accent-bg);
    color: var(--text);
  }

  .btn-secondary:hover {
    background: #ffffff;
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.18);
  }

  .form-note {
    margin-top: 16px;
    color: var(--text-dim);
    font-size: 11px;
    line-height: 1.5;
    text-align: center;
  }
</style>
