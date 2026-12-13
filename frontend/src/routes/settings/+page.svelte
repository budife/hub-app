<script lang="ts">
  import { onMount } from 'svelte';
  import { admin, auth } from '../../lib/api';

  type TabId = 'profil' | 'keamanan' | 'persetujuan';

  let user = $state<any>(null);
  let checked = $state(false);
  let tab = $state<TabId>('profil');

  let approvals = $state<any[]>([]);
  let approvalsLoading = $state(false);
  let approvalsError = $state('');

  let displayName = $state('');
  let email = $state('');
  let bio = $state('');
  let avatarUrl = $state('');

  let profileMsg = $state('');
  let profileErr = $state('');
  let loading = $state(false);
  let avatarInput = $state<HTMLInputElement | null>(null);
  let avatarBusy = $state(false);

  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');
  let passMsg = $state('');
  let passErr = $state('');

  let tabs = $derived(
    user?.role === 'admin'
      ? [
          { id: 'profil' as TabId, label: 'Profil' },
          { id: 'keamanan' as TabId, label: 'Keamanan' },
          { id: 'persetujuan' as TabId, label: 'Persetujuan' },
        ]
      : [
          { id: 'profil' as TabId, label: 'Profil' },
          { id: 'keamanan' as TabId, label: 'Keamanan' },
        ]
  );

  function fill(u: any) {
    user = u;
    displayName = u?.displayName || '';
    email = u?.email || '';
    bio = u?.bio || '';
    avatarUrl = u?.avatarUrl || '';
  }

  async function loadApprovals() {
    if (!user || user.role !== 'admin') return;
    approvalsLoading = true;
    approvalsError = '';
    try {
      const res = await admin.pendingApprovals();
      approvals = res.data || [];
    } catch (e: any) {
      approvalsError = e.message || 'Gagal memuat persetujuan';
    } finally {
      approvalsLoading = false;
    }
  }

  onMount(async () => {
    try {
      const res = await auth.me();
      fill(res?.data);
      await loadApprovals();
    } catch {
      user = null;
    } finally {
      checked = true;
    }
  });

  async function onAvatarFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { profileErr = 'File harus berupa gambar'; return; }
    if (file.size > 10 * 1024 * 1024) { profileErr = 'Gambar maks 10MB'; return; }
    profileErr = '';
    avatarBusy = true;
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result as string);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = dataUrl;
      });
      const S = Math.min(img.width, img.height);
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak didukung');
      ctx.drawImage(img, (img.width - S) / 2, (img.height - S) / 2, S, S, 0, 0, size, size);
      const out = canvas.toDataURL('image/jpeg', 0.85);
      const res = await auth.updateProfile({ avatarUrl: out });
      fill(res?.data);
      profileMsg = 'Foto profil diganti.';
      setTimeout(() => (profileMsg = ''), 3000);
    } catch (err: any) {
      profileErr = err.message || 'Gagal mengganti foto profil';
    } finally {
      avatarBusy = false;
    }
  }

  async function removeAvatar() {
    profileErr = '';
    avatarBusy = true;
    try {
      const res = await auth.updateProfile({ avatarUrl: null });
      fill(res?.data);
      profileMsg = 'Foto profil dihapus.';
      setTimeout(() => (profileMsg = ''), 3000);
    } catch (err: any) {
      profileErr = err.message || 'Gagal menghapus foto profil';
    } finally {
      avatarBusy = false;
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

  async function handleApprove(id: string) {
    try {
      await admin.approve(id);
      approvals = approvals.filter((a) => a.id !== id);
    } catch (e: any) {
      approvalsError = e.message || 'Gagal menyetujui';
    }
  }

  async function handleReject(id: string) {
    const reason = prompt('Alasan penolakan (opsional):');
    if (reason === null) return;
    try {
      await admin.reject(id, reason || undefined);
      approvals = approvals.filter((a) => a.id !== id);
    } catch (e: any) {
      approvalsError = e.message || 'Gagal menolak';
    }
  }
</script>

<svelte:head>
  <title>Pengaturan - Hub App</title>
</svelte:head>

<div class="wrap">
  <h1>Pengaturan</h1>

  {#if !checked}
    <p class="muted">Memuat…</p>
  {:else if !user}
    <div class="card">
      <p>Login dulu untuk mengubah pengaturan.</p>
      <p><a href="/login">Login</a></p>
    </div>
  {:else}
    <div class="tabs" role="tablist">
      {#each tabs as t (t.id)}
        <button
          class="tab"
          class:active={tab === t.id}
          role="tab"
          aria-selected={tab === t.id}
          type="button"
          onclick={() => (tab = t.id)}
        >
          {t.label}
        </button>
      {/each}
    </div>

    {#if tab === 'profil'}
      <div class="card">
        <div class="head">
          {#if user.avatarUrl}
            <img class="avatar" src={user.avatarUrl} alt="avatar" />
          {:else}
            <div class="avatar avatar-fallback">
              {(user.displayName || user.username || '?').slice(0, 1).toUpperCase()}
            </div>
          {/if}
          <div>
            <h2>{user.displayName || user.username}</h2>
            <p class="muted">@{user.username} · {user.role}</p>
            <div class="avatar-actions">
              <button class="btn btn-small" type="button" disabled={avatarBusy} onclick={() => avatarInput?.click()}>
                {avatarBusy ? 'Memproses…' : user.avatarUrl ? 'Ganti foto profil' : 'Unggah foto profil'}
              </button>
              {#if user.avatarUrl}
                <button class="btn btn-small btn-ghost" type="button" disabled={avatarBusy} onclick={removeAvatar}>Hapus</button>
              {/if}
              <input bind:this={avatarInput} type="file" accept="image/*" hidden onchange={onAvatarFile} />
            </div>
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

          <label for="bio">Bio</label>
          <textarea id="bio" bind:value={bio} rows="3" placeholder="Cerita singkat…" maxlength="1000"></textarea>

          <details class="advanced">
            <summary>Avatar dari URL</summary>
            <label for="avatarUrl">Avatar URL (http atau data URL)</label>
            <input id="avatarUrl" bind:value={avatarUrl} placeholder="https://..." />
          </details>

          <button class="btn" type="submit" disabled={loading}>Simpan profil</button>
        </form>
      </div>
    {/if}

    {#if tab === 'keamanan'}
      <div class="card">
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
    {/if}

    {#if tab === 'persetujuan' && user.role === 'admin'}
      <div class="card">
        <h3>Persetujuan Pengguna</h3>
        {#if approvalsError}
          <p class="error">{approvalsError}</p>
        {/if}

        {#if approvalsLoading}
          <p class="muted">Memuat…</p>
        {:else if approvals.length === 0}
          <p class="muted">✓ Tidak ada persetujuan tertunda</p>
        {:else}
          <div class="approvals-list">
            {#each approvals as approval (approval.id)}
              <div class="approval-item">
                <div class="approval-info">
                  <strong>{approval.user?.username || 'Unknown'}</strong>
                  <span class="email">{approval.user?.email}</span>
                  {#if approval.user?.displayName}
                    <span class="name">{approval.user.displayName}</span>
                  {/if}
                </div>
                <div class="approval-actions">
                  <button class="btn btn-sm btn-approve" onclick={() => handleApprove(approval.id)}>✓</button>
                  <button class="btn btn-sm btn-reject" onclick={() => handleReject(approval.id)}>✕</button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  :global(html, body) {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    font-size: 16px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .wrap {
    max-width: 680px;
    margin: 1rem auto 3rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  h1 {
    font-size: 1.75rem;
    font-weight: 700;
    margin: 0 0 0.5rem 0;
    letter-spacing: -0.5px;
  }

  .tabs {
    display: flex;
    gap: 0.25rem;
    border-bottom: 1px solid #e5e7eb;
  }

  .tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0.55rem 0.9rem;
    margin-bottom: -1px;
    font-size: 0.85rem;
    font-weight: 600;
    color: #6b7280;
    cursor: pointer;
    transition: color 0.15s ease, border-color 0.15s ease;
  }

  .tab:hover {
    color: #1f2937;
  }

  .tab.active {
    color: var(--accent);
    border-bottom-color: var(--accent);
  }

  .card {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 0.5rem;
  }

  .head h2 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: #1f2937;
  }

  .head p {
    margin: 0;
    color: #6b7280;
    font-size: 0.85rem;
  }

  .avatar-actions { display: flex; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
  .btn-small { padding: 0.35rem 0.9rem; font-size: 0.8rem; margin-top: 0; }
  .btn-ghost { background: transparent; color: var(--text-muted); border-color: var(--border); }
  .avatar {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid #e5e7eb;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f3f4f6;
    color: var(--accent);
    font-weight: 800;
    font-size: 1.2rem;
    border-radius: 50%;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  h3 {
    margin: 0.5rem 0 0 0;
    font-size: 1rem;
    font-weight: 700;
    color: #1f2937;
  }

  label {
    font-size: 0.8rem;
    color: #6b7280;
    font-weight: 500;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  input,
  textarea {
    border: 1px solid #d1d5db;
    border-radius: 8px;
    padding: 8px 12px;
    background: #ffffff;
    color: #1f2937;
    font: inherit;
    font-size: 0.9rem;
    transition: border-color 0.15s, box-shadow 0.15s;
  }

  input:focus,
  textarea:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
  }

  .advanced summary {
    font-size: 0.8rem;
    color: #6b7280;
    cursor: pointer;
    margin-bottom: 0.4rem;
  }

  .advanced[open] summary {
    margin-bottom: 0.5rem;
  }

  .btn {
    background: var(--accent);
    color: #fff;
    border: 1px solid var(--accent);
    border-radius: 8px;
    padding: 0.5rem 1rem;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    align-self: flex-start;
    transition: background 0.15s, transform 0.1s;
  }

  .btn:hover {
    background: #b01440;
    transform: translateY(-1px);
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-sm {
    padding: 0.4rem 0.8rem;
    font-size: 0.8rem;
  }

  .btn-approve {
    background: #22c55e;
    border-color: #22c55e;
  }

  .btn-approve:hover {
    background: #16a34a;
  }

  .btn-reject {
    background: #ef4444;
    border-color: #ef4444;
  }

  .btn-reject:hover {
    background: #dc2626;
  }

  .ok {
    color: #22c55e;
    font-weight: 600;
    font-size: 0.85rem;
  }

  .error {
    color: var(--accent);
    font-weight: 600;
    font-size: 0.85rem;
  }

  .muted {
    color: #6b7280;
    font-size: 0.85rem;
  }

  a {
    color: var(--accent);
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }

  .approvals-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .approval-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    background: #f9fafb;
    border-radius: 8px;
    gap: 1rem;
    border: 1px solid #e5e7eb;
  }

  .approval-info {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    flex: 1;
  }

  .approval-info strong {
    font-size: 0.9rem;
    font-weight: 600;
    color: #1f2937;
  }

  .email {
    font-size: 0.8rem;
    color: #6b7280;
  }

  .name {
    font-size: 0.8rem;
    color: #1f2937;
  }

  .approval-actions {
    display: flex;
    gap: 0.5rem;
  }
</style>
