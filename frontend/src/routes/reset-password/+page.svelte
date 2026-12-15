<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';
  import AuthShell from '../../lib/components/AuthShell.svelte';
  import Brand from '../../lib/components/Brand.svelte';

  let password = $state('');
  let confirmPassword = $state('');
  let error = $state('');
  let success = $state('');
  let loading = $state(false);

  const token = page.url.searchParams.get('token') || '';

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    success = '';

    if (!token) {
      error = 'Token reset tidak ditemukan';
      return;
    }

    if (password.length < 8) {
      error = 'Password minimal 8 karakter';
      return;
    }

    if (password !== confirmPassword) {
      error = 'Password tidak cocok';
      return;
    }

    loading = true;
    try {
      await auth.resetPassword(token, password);
      success = 'Password berhasil direset. Mengarahkan ke login...';
      setTimeout(() => goto('/login'), 2000);
    } catch (err: any) {
      error = err.message || 'Gagal reset password';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Reset Password - Hub App</title>
</svelte:head>

<AuthShell hideMobileBrand>
      <Brand variant="lg" />
  <div class="mode-copy">
    <h2 class="auth-title">Reset Password</h2>
    <p class="auth-sub">Masukkan password baru Anda.</p>
  </div>

  {#if !token}
    <div class="feedback error" role="alert">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
        />
      </svg>
      <span>Token tidak valid atau sudah kadaluarsa</span>
    </div>
  {:else if error}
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
  {:else if success}
    <div class="feedback success" role="status">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <span>{success}</span>
    </div>
  {/if}

  <form class="auth-form" onsubmit={submit}>
    <div class="field">
      <input
        bind:value={password}
        type="password"
        placeholder="Password Baru"
        required
        autocomplete="new-password"
        disabled={!token || loading}
      />
    </div>
    <div class="field">
      <input
        bind:value={confirmPassword}
        type="password"
        placeholder="Konfirmasi Password"
        required
        autocomplete="new-password"
        disabled={!token || loading}
      />
    </div>
    <button class="btn-primary" type="submit" disabled={!token || loading}>
      {loading ? 'Memproses...' : 'Reset Password'}
    </button>
    <p class="auth-footer">Sudah bisa login? <a href="/login">Ke login</a></p>
  </form>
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

  .feedback.success {
    border: 1px solid #bbf7d0;
    background: #f0fdf4;
    color: #15803d;
  }

  .feedback.error {
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #b91c1c;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 24px;
  }

  .field input {
    width: 100%;
    padding: 12px 16px;
    border: none;
    border-radius: 12px;
    background: var(--accent-bg);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    transition: background 0.15s ease, box-shadow 0.15s ease;
  }

  .field input::placeholder {
    color: var(--text-dim);
  }

  .field input:focus {
    outline: none;
    background: #ffffff;
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.22);
  }

  .field input:disabled {
    opacity: 0.6;
  }

  .btn-primary {
    width: 100%;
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

  .btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .btn-primary:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .auth-footer {
    margin-top: 4px;
    text-align: center;
    font-size: 12px;
    color: var(--text-muted);
  }

  .auth-footer a {
    font-weight: 600;
    color: var(--accent);
    text-decoration: none;
  }

  .auth-footer a:hover {
    text-decoration: underline;
  }
</style>
