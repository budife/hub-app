<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { auth, invites } from '../../lib/api';

  let username = $state('');
  let password = $state('');
  let displayName = $state('');
  let error = $state('');
  let loading = $state(false);

  let inviteToken = $state('');
  let gate = $state<'checking' | 'ok' | 'invalid'>('checking');
  let gateMessage = $state('');

  const redirectTo = page.url.searchParams.get('redirect') || '/';

  onMount(async () => {
    const token = new URLSearchParams(window.location.search).get('invite') || '';
    inviteToken = token;

    if (!token) {
      gateMessage = 'Registrasi hanya bisa lewat link undangan dari admin.';
      gate = 'invalid';
      return;
    }

    try {
      const res = await invites.verify(token);
      if (res?.valid) {
        gate = 'ok';
      } else {
        gateMessage = 'Link undangan tidak valid, sudah dipakai, atau kedaluwarsa.';
        gate = 'invalid';
      }
    } catch {
      gateMessage = 'Gagal memeriksa link undangan. Coba lagi nanti.';
      gate = 'invalid';
    }
  });

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    loading = true;
    try {
      await auth.register(username, password, displayName || username, inviteToken);
      await auth.login(username, password);
      goto(redirectTo);
    } catch (err: any) {
      error = err.message || 'Registration failed';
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

  {#if gate === 'checking'}
    <p class="muted info-box">Memeriksa link undangan…</p>
  {:else if gate === 'invalid'}
    <div class="error-box">
      <p class="error-msg">{gateMessage}</p>
      <p class="muted">Minta link undangan baru ke admin untuk bisa mendaftar.</p>
    </div>
    <div class="auth-footer">
      <span>Sudah punya akun?</span>
      <a href="/login">Masuk</a>
    </div>
  {:else}
    <form onsubmit={submit}>
      {#if error}<p class="error-msg">{error}</p>{/if}
      <input bind:value={username} placeholder="Username" required autocomplete="username" />
      <input bind:value={password} type="password" placeholder="Password (min. 8 karakter)" required autocomplete="new-password" />
      <input bind:value={displayName} placeholder="Nama Tampilan (opsional)" />
      <button type="submit" disabled={loading}>{loading ? 'Mendaftarkan...' : 'Daftar'}</button>
      <div class="auth-footer">
        <span>Sudah punya akun?</span>
        <a href="/login">Masuk</a>
      </div>
    </form>
  {/if}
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
    margin: 0 0 1rem;
  }
  .info-box {
    text-align: center;
    padding: 1.5rem 1rem;
    color: var(--text-muted);
  }
  .error-box {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    text-align: center;
    padding: 1rem;
    background: rgba(201, 24, 74, 0.08);
    border-radius: 12px;
    border: 1px solid var(--border-strong);
    margin-bottom: 1rem;
  }
  .error-msg {
    color: var(--accent);
    font-weight: 600;
    font-size: 0.9rem;
    margin: 0;
  }
  .muted {
    font-size: 0.85rem;
    color: var(--text-muted);
    margin: 0;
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
