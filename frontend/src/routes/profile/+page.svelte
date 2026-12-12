<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '../../lib/api';

  let user = $state<any>(null);
  let checked = $state(false);
  let loading = $state(false);

  let displayName = $state('');
  let email = $state('');
  let bio = $state('');
  let avatarUrl = $state('');

  let profileMsg = $state('');
  let profileErr = $state('');

  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');
  let passMsg = $state('');
  let passErr = $state('');

  function fill(u: any) {
    user = u;
    displayName = u?.displayName || '';
    email = u?.email || '';
    bio = u?.bio || '';
    avatarUrl = u?.avatarUrl || '';
  }

  onMount(async () => {
    try {
      const res = await auth.me();
      fill(res?.data);
    } catch {
      user = null;
    } finally {
      checked = true;
    }
  });

  async function saveProfile(e: Event) {
    e.preventDefault();
    profileMsg = '';
    profileErr = '';
    loading = true;
    try {
      const res = await auth.updateProfile({
        displayName: displayName.trim() || undefined,
        email: email.trim() || null,
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
      });
      fill(res?.data);
      profileMsg = 'Profil tersimpan.';
      setTimeout(() => (profileMsg = ''), 3000);
    } catch (err: any) {
      profileErr = err.message || 'Gagal menyimpan profil';
    } finally {
      loading = false;
    }
  }

  async function savePassword(e: Event) {
    e.preventDefault();
    passMsg = '';
    passErr = '';
    if (newPassword !== confirmPassword) {
      passErr = 'Konfirmasi password tidak sama';
      return;
    }
    loading = true;
    try {
      await auth.changePassword(currentPassword, newPassword);
      passMsg = 'Password berhasil diganti.';
      currentPassword = '';
      newPassword = '';
      confirmPassword = '';
      setTimeout(() => (passMsg = ''), 3000);
    } catch (err: any) {
      passErr = err.message || 'Gagal mengganti password';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Profil - Hub App</title>
</svelte:head>

<div class="wrap">
  <h1>Profil</h1>

  {#if !checked}
    <p class="muted">Memuat…</p>
  {:else if !user}
    <div class="glass-card">
      <p>Login dulu untuk mengubah profil.</p>
      <p><a href="/login">Login</a></p>
    </div>
  {:else}
    <div class="glass-card">
      <div class="head">
        {#if user.avatarUrl}
          <img class="avatar" src={user.avatarUrl} alt="avatar" />
        {:else}
          <div class="avatar avatar-fallback">{(user.displayName || user.username || '?').slice(0, 1).toUpperCase()}</div>
        {/if}
        <div>
          <h2>{user.displayName || user.username}</h2>
          <p class="muted">@{user.username} · {user.role}</p>
        </div>
      </div>

      <form onsubmit={saveProfile}>
        <h3>Data diri</h3>
        {#if profileMsg}<p class="ok">{profileMsg}</p>{/if}
        {#if profileErr}<p class="error">{profileErr}</p>{/if}

        <label for="displayName">Nama tampilan</label>
        <input id="displayName" bind:value={displayName} placeholder="Nama tampilan" maxlength="100" required />

        <label for="email">Email</label>
        <input id="email" type="email" bind:value={email} placeholder="email@contoh.com" maxlength="255" />

        <label for="avatarUrl">Avatar URL</label>
        <input id="avatarUrl" bind:value={avatarUrl} placeholder="https://..." maxlength="500" />

        <label for="bio">Bio</label>
        <textarea id="bio" bind:value={bio} rows="3" placeholder="Cerita singkat…" maxlength="1000"></textarea>

        <button class="btn" type="submit" disabled={loading}>Simpan profil</button>
      </form>
    </div>

    <div class="glass-card">
      <form onsubmit={savePassword}>
        <h3>Ganti password</h3>
        {#if passMsg}<p class="ok">{passMsg}</p>{/if}
        {#if passErr}<p class="error">{passErr}</p>{/if}

        <label for="currentPassword">Password sekarang</label>
        <input id="currentPassword" type="password" bind:value={currentPassword} required />

        <label for="newPassword">Password baru (min. 8 karakter)</label>
        <input id="newPassword" type="password" bind:value={newPassword} minlength="8" required />

        <label for="confirmPassword">Konfirmasi password baru</label>
        <input id="confirmPassword" type="password" bind:value={confirmPassword} minlength="8" required />

        <button class="btn" type="submit" disabled={loading}>Ganti password</button>
      </form>
    </div>

    {#if user.role === 'admin'}
      <div class="glass-card">
        <h3>Admin</h3>
        <p class="muted">Kelola persetujuan pengguna di halaman <a href="/admin/approvals">Admin - Persetujuan Pengguna</a>.</p>
      </div>
    {/if}
  {/if}
</div>

<style>
  .wrap { max-width: 680px; margin: 1rem auto 3rem; display: flex; flex-direction: column; gap: 1.25rem; }
  .glass-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 1.75rem;
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    box-shadow: 0 8px 24px rgba(201, 24, 74, 0.06);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .head { display: flex; align-items: center; gap: 1rem; }
  .head h2 { margin: 0; font-size: 1.25rem; font-weight: 700; color: var(--accent); }
  .head p { margin: 0; color: var(--text-muted); font-size: 0.9rem; }
  .avatar { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 2px solid var(--border-strong); }
  .avatar-fallback { display: flex; align-items: center; justify-content: center; background: var(--surface-solid); color: var(--accent); font-weight: 800; font-size: 1.4rem; border: 2px solid var(--border); border-radius: 50%; }
  form { display: flex; flex-direction: column; gap: 0.6rem; }
  h3 { margin: 0.25rem 0; font-size: 1.1rem; font-weight: 700; color: var(--accent); }
  label { font-size: 0.85rem; color: var(--text-muted); font-weight: 500; margin-top: 0.2rem; display: flex; flex-direction: column; gap: 4px; }
  input, textarea {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
    background: var(--surface-solid);
    color: var(--text);
    font: inherit;
    font-size: 0.9rem;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  input:focus, textarea:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(201, 24, 74, 0.12);
  }
  .btn {
    margin-top: 0.6rem;
    background: var(--accent);
    color: #fff;
    border: 1px solid var(--accent);
    border-radius: 999px;
    padding: 0.55rem 1.4rem;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    align-self: flex-start;
    transition: background 0.15s, transform 0.1s;
  }
  .btn:hover { background: #b01440; transform: translateY(-1px); }
  .ok { color: #2a9d8f; font-weight: 600; font-size: 0.9rem; }
  .error { color: var(--accent); font-weight: 600; font-size: 0.9rem; }
  .muted { color: var(--text-muted); font-size: 0.85rem; }

  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
</style>
