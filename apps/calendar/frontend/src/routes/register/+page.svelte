<script lang="ts">
  import { auth } from '../../lib/api';
  import { goto } from '$app/navigation';

  let username = $state('');
  let password = $state('');
  let displayName = $state('');
  let error = $state('');
  let loading = $state(false);

  async function submit(e: Event) {
    e.preventDefault();
    error = '';
    loading = true;
    try {
      await auth.register(username, password, displayName || username);
      await auth.login(username, password);
      goto('/');
    } catch (err: any) {
      error = err.message || 'Registration failed';
    } finally {
      loading = false;
    }
  }
</script>

<form onsubmit={submit}>
  <h1>Register</h1>
  {#if error}<p class="error">{error}</p>{/if}
  <input bind:value={username} placeholder="Username" required />
  <input bind:value={password} type="password" placeholder="Password" required />
  <input bind:value={displayName} placeholder="Display name (optional)" />
  <button type="submit" disabled={loading}>{loading ? '...' : 'Register'}</button>
  <p><a href="/login">Login</a></p>
</form>

<style>
  form { max-width: 320px; margin: 2rem auto; display: flex; flex-direction: column; gap: 0.5rem; }
  .error { color: red; }
</style>
