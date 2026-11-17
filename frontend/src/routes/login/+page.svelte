<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';
  import { setUser, getUser } from '../../lib/auth';

  let username = $state('');
  let password = $state('');
  let error = $state('');
  let loading = $state(false);

  const redirectTo = page.url.searchParams.get('redirect') || '/';

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    loading = true;
    try {
      const res = await auth.login(username, password);
      await getUser(true); // force refresh user
      goto(redirectTo);
    } catch (err: any) {
      error = err.message || 'Login failed';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Login - Hub App</title>
</svelte:head>

<div class="auth-card glass-card">
  <form onsubmit={submit}>
    <h1>Masuk ke Hub App</h1>
    {#if error}<p class="error">{error}</p>{/if}
    <input bind:value={username} placeholder="Username" required autocomplete="username" />
    <input bind:value={password} type="password" placeholder="Password" required autocomplete="current-password" />
    <button type="submit" disabled={loading}>{loading ? 'Memproses...' : 'Login'}</button>
    <div class="auth-footer">
      <span>Belum punya akun?</span>
      <a href="/register">Daftar di sini</a>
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
    background: rgba(201, 24, 74, 0.08);
    border-radius: 8px;
    border: 1px solid var(--border-strong);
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
