<script lang="ts">
  import { onMount } from 'svelte';
  import { auth, invites } from '../../lib/api';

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

  // Invite state
  let inviteLoading = $state(false);
  let inviteError = $state('');
  let inviteLink = $state('');
  let inviteExpiresAt = $state('');
  let inviteCopied = $state(false);
  let inviteRows = $state<any[]>([]);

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
      if (user?.role === 'admin') await loadInvites();
    } catch {
      user = null;
    } finally {
      checked = true;
    }
  });

  async function loadInvites() {
    try {
      const res = await invites.list();
      inviteRows = res?.data || [];
    } catch {
      inviteRows = [];
    }
  }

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

  async function generateInvite() {
    inviteError = '';
    inviteLoading = true;
    inviteCopied = false;
    try {
      const res = await invites.create(7 * 24);
      inviteLink = res?.data?.url || '';
      inviteExpiresAt = res?.data?.expiresAt ? new Date(res.data.expiresAt).toLocaleString('id-ID') : '';
      await loadInvites();
    } catch (err: any) {
      inviteError = err.message || 'Gagal membuat undangan';
    } finally {
      inviteLoading = false;
    }
  }

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      inviteCopied = true;
      setTimeout(() => (inviteCopied = false), 2000);
    } catch {
      inviteCopied = false;
    }
  }

  async function revokeInvite(id: string) {
    try {
      await invites.remove(id);
      await loadInvites();
    } catch (err: any) {
      inviteError = err.message || 'Gagal mencabut undangan';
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
          <p class="muted">@{user.username} · {user.role}{user.isActive ? '' : ' · nonaktif'}</p>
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
        <input id="avatarUrl" bind:value={avatarUrl} placeholder="https://...\" maxlength="500" />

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
        <h3>Undangan</h3>
        <p class="muted">Buat link undangan sekali pakai. Orang yang punya link ini bisa membuka halaman registrasi.</p>

        {#if inviteError}<p class="error">{inviteError}</p>{/if}

        <button class="btn" onclick={generateInvite} disabled={inviteLoading}>
          {inviteLoading ? 'Membuat…' : 'Buat link undangan'}
        </button>

        {#if inviteLink}
          <div class="result">
            <label>Link undangan</label>
            <div class="row">
              <input readonly value={inviteLink} />
              <button class="btn btn-small" onclick={copyInviteLink}>{inviteCopied ? 'Tersalin' : 'Copy'}</button>
            </div>
            <p class="muted">Berlaku sampai: {inviteExpiresAt} • sekali pakai</p>
          </div>
        {/if}

        <h4>Riwayat undangan</h4>
        {#if inviteRows.length === 0}
          <p class="muted">Belum ada undangan.</p>
        {:else}
          <table class="invite-table">
            <thead>
              <tr><th>Dibuat</th><th>Catatan</th><th>Status</th><th>Kedaluwarsa</th><th></th></tr>
            </thead>
            <tbody>
              {#each inviteRows as r}
                <tr>
                  <td>{r.createdAt ? new Date(r.createdAt).toLocaleString('id-ID') : '-'}</td>
                  <td>{r.note || '-'}</td>
                  <td class:active.status={r.status === 'active'} class:used.status={r.status === 'used'} class:expired.status={r.status === 'expired'}>{r.status}</td>
                  <td>{r.expiresAt ? new Date(r.expiresAt).toLocaleString('id-ID') : '-'}</td>
                  <td>{#if r.status === 'active'}<button class="btn-ghost-link" onclick={() => revokeInvite(r.id)}>cabut</button>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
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
  h3, h4 { margin: 0.25rem 0; font-size: 1.1rem; font-weight: 700; color: var(--accent); }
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
  .btn-small {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.45rem 1rem;
    border-radius: 8px;
    border: 1px solid var(--accent);
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
    background: var(--accent);
    color: #fff;
  }
  .btn-small:hover { background: #b01440; }
  .ok { color: #2a9d8f; font-weight: 600; font-size: 0.9rem; }
  .error { color: var(--accent); font-weight: 600; font-size: 0.9rem; }
  .muted { color: var(--text-muted); font-size: 0.85rem; }

  .result { margin-top: 1rem; display: flex; flex-direction: column; gap: 0.4rem; }
  .row { display: flex; gap: 0.5rem; }
  .row input { flex: 1; }

  table.invite-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-top: 0.5rem; }
  th, td { text-align: left; padding: 0.55rem 0.5rem; border-bottom: 1px solid var(--border); }
  th { color: var(--text-muted); font-weight: 600; }
  .active.status { color: #2a9d8f; font-weight: 600; }
  .used.status { color: var(--text-muted); }
  .expired.status { color: var(--accent); }
  .btn-ghost-link {
    background: transparent;
    border: none;
    color: var(--accent);
    font-size: 0.85rem;
    text-decoration: underline;
    cursor: pointer;
    padding: 0;
    font-weight: 500;
  }
  .btn-ghost-link:hover {
    color: #b01440;
  }

  a { color: var(--accent); }
</style>
