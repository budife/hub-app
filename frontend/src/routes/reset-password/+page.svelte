<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';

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

<div class="auth-card glass-card">
  <form onsubmit={submit}>
    <h1>Reset Password</h1>
    {#if error}<p class="error">{error}</p>{/if}
    {#if success}<p class="success">{success}</p>{/if}
    {#if !token}<p class="error">Token tidak valid atau sudah kadaluarsa</p>{/if}
    <input 
      bind:value={password} 
      type="password" 
      placeholder="Password Baru" 
      required 
      autocomplete="new-password"
      disabled={!token || loading}
    />
    <input 
      bind:value={confirmPassword} 
      type="password" 
      placeholder="Konfirmasi Password" 
      required 
      autocomplete="new-password"
      disabled={!token || loading}
    />
    <button type="submit" disabled={!token || loading}>{loading ? 'Memproses...' : 'Reset Password'}</button>
    <div class="auth-footer">
      <span>Sudah bisa login?</span>
      <a href="/login">Ke login</a>
    </div>
  </form>
</div>

<style>
  .auth-card {
    max-width: 380px;
    margin: 3.5rem auto;
    padding: 2.2rem 2rem;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  h1 {
    color: var(--accent);
    font-weight: 800;
    font-size: 1.6rem;
    letter-spacing: -0.5px;
    text-align: center;
    margin: 0 0 0.5rem;
  }
  .error {
    color: var(--accent);
    font-weight: 600;
    font-size: 0.85rem;
    margin: 0;
    padding: 0.6rem 0.8rem;
    background: var(--accent-bg);
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    text-align: center;
  }
  .success {
    color: #22c55e;
    font-weight: 600;
    font-size: 0.85rem;
    margin: 0;
    padding: 0.6rem 0.8rem;
    background: rgba(34, 197, 94, 0.1);
    border-radius: 8px;
    border: 1px solid rgba(34, 197, 94, 0.3);
    text-align: center;
  }
  input {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 14px;
    background: var(--surface-solid);
    color: var(--text);
    font: inherit;
    font-size: 0.95rem;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  input:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-glow);
  }
  input:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  button[type="submit"] {
    background: var(--accent);
    color: #fff;
    border: 1px solid var(--accent);
    border-radius: 999px;
    padding: 0.65rem 1.4rem;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    margin-top: 0.5rem;
    transition: background 0.15s, transform 0.1s;
  }
  button[type="submit"]:hover:not(:disabled) {
    background: #b01440;
    transform: translateY(-1px);
  }
  button[type="submit"]:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .auth-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    margin-top: 0.6rem;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .auth-footer a {
    color: var(--accent);
    text-decoration: none;
    font-weight: 600;
  }
  .auth-footer a:hover {
    text-decoration: underline;
  }
</style>
