<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';

  let username = $state('');
  let password = $state('');
  let displayName = $state('');
  let error = $state('');
  let loading = $state(false);

  const redirectTo = page.url.searchParams.get('redirect') || '/feed';

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    loading = true;
    try {
      await auth.register(username, password, displayName || undefined);
      error = ''; // Clear error on success
      // Show success message
      const msg = `Akun ${username} berhasil dibuat. Silakan tunggu persetujuan admin.`;
      alert(msg);
      goto('/login');
    } catch (err: any) {
      error = err.message || 'Registrasi gagal';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Daftar Akun - Hub App</title>
</svelte:head>

<div class="auth-card glass-card">
  <h1>Daftar Akun</h1>
  <p class="subtitle">Daftar untuk mendapatkan akses. Admin akan menyetujui dalam waktu singkat.</p>

  <form onsubmit={submit}>
    {#if error}<p class="error-msg">{error}</p>{/if}
    <input 
      bind:value={username} 
      placeholder="Username" 
      required 
      autocomplete="username"
      disabled={loading}
    />
    <input 
      bind:value={password} 
      type="password" 
      placeholder="Password (min. 8 karakter)" 
      required 
      autocomplete="new-password"
      disabled={loading}
    />
    <input 
      bind:value={displayName} 
      placeholder="Nama Tampilan (opsional)" 
      disabled={loading}
    />
    <button type="submit" disabled={loading}>
      {loading ? 'Mendaftarkan...' : 'Daftar'}
    </button>
    <div class="auth-footer">
      <span>Sudah punya akun?</span>
      <a href="/login">Masuk</a>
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
    margin: 0 0 0.3rem;
  }
  .subtitle {
    text-align: center;
    color: var(--text-muted);
    font-size: 0.9rem;
    margin: 0 0 1.2rem;
  }
  .error-msg {
    color: var(--accent);
    font-weight: 600;
    font-size: 0.9rem;
    margin: 0 0 0.6rem;
    padding: 0.8rem 1rem;
    background: rgba(201, 24, 74, 0.08);
    border-radius: 8px;
    border: 1px solid var(--border-strong);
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
    box-shadow: 0 0 0 3px rgba(201, 24, 74, 0.12);
  }
  input:disabled {
    opacity: 0.6;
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
