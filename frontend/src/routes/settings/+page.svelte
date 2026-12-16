<script lang="ts">
  import { onMount } from 'svelte';
  import { admin, auth } from '../../lib/api';

  type TabId = 'profil' | 'keamanan' | 'persetujuan' | 'kelola-user';

  let user = $state<any>(null);
  let checked = $state(false);
  let tab = $state<TabId>('profil');

  let approvals = $state<any[]>([]);
  let approvalsLoading = $state(false);
  let approvalsError = $state('');

  let allUsers = $state<any[]>([]);
  let usersLoading = $state(false);
  let usersError = $state('');
  let userActionMsg = $state('');

  let displayName = $state('');
  let email = $state('');
  let bio = $state('');
  let avatarUrl = $state('');

  let profileMsg = $state('');
  let profileErr = $state('');
  let loading = $state(false);

  // Relationship status
  let relStatus = $state('none');
  let partnerQuery = $state('');
  let partnerResults = $state<any[]>([]);
  let partnerId = $state<string | null>(null);
  let partnerSince = $state('');
  let relSearching = $state(false);
  let relMsg = $state('');
  let relErr = $state('');
  let incomingReq = $state<any>(null);
  let relBusy = $state(false);
  let relSearchTimer: any = null;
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
          { id: 'kelola-user' as TabId, label: 'Kelola User' },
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
    relStatus = u?.relationshipStatus || 'none';
    partnerId = u?.partnerUserId || null;
    partnerSince = u?.partnerSince || '';
    partnerQuery = u?.partnerUsername ? `@${u.partnerUsername}` : '';
    partnerResults = u?.partnerUsername ? [{ username: u.partnerUsername, displayName: u.partnerDisplayName, avatarUrl: u.partnerAvatarUrl }] : [];
  }

  async function loadIncomingRequests() {
    if (!user?.id) return;
    try {
      const res = await fetch('/api/notifications?limit=50', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      const reqs = (data.items || []).filter((n: any) => n.type === 'relationship_request');
      incomingReq = reqs[0] || null;
    } catch { /* ignore */ }
  }

  async function searchPartners(q: string) {
    partnerQuery = q;
    if (q.trim().length < 2) {
      partnerResults = [];
      return;
    }
    relSearching = true;
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(q.trim())}`, { credentials: 'include' });
      if (res.ok) partnerResults = (await res.json()).data || [];
    } catch {
      partnerResults = [];
    } finally {
      relSearching = false;
    }
  }

  function selectPartner(p: any) {
    partnerId = p.id;
    partnerQuery = `@${p.username}`;
    partnerResults = [];
    relMsg = '';
  }

  async function saveRelationship(e: Event) {
    e.preventDefault();
    relMsg = '';
    relErr = '';
    relBusy = true;
    try {
      const payload: any = { relationshipStatus: relStatus };
      if (['in_relationship', 'engaged', 'married'].includes(relStatus)) {
        payload.partnerUserId = partnerId;
        payload.partnerSince = partnerSince || null;
      } else {
        payload.partnerUserId = null;
        payload.partnerSince = null;
      }
      const res = await auth.updateProfile(payload);
      fill(res?.data);
      relMsg = 'Status hubungan disimpan.';
      setTimeout(() => (relMsg = ''), 3000);
      await loadIncomingRequests();
    } catch (err: any) {
      relErr = err.message || 'Gagal menyimpan status hubungan';
    } finally {
      relBusy = false;
    }
  }

  async function respondRequest(accept: boolean) {
    if (!incomingReq || relBusy) return;
    relBusy = true;
    relErr = '';
    try {
      const path = accept
        ? `/api/users/${incomingReq.actor.username}/relationship/accept`
        : `/api/users/${incomingReq.actor.username}/relationship/reject`;
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: incomingReq.actor.username }),
      });
      if (!res.ok) throw new Error('Gagal merespons permintaan hubungan');
      relMsg = accept ? 'Hubungan diterima.' : 'Permintaan ditolak.';
      await loadIncomingRequests();
      // refresh own profile + notifications
      const meRes = await auth.me();
      fill(meRes?.data);
      const notifRes = await fetch('/api/notifications?limit=50', { credentials: 'include' });
      if (notifRes.ok) {
        const data = await notifRes.json();
        incomingReq = (data.items || []).find((n: any) => n.type === 'relationship_request') || null;
      }
    } catch (err: any) {
      relErr = err.message || 'Gagal merespons permintaan hubungan';
    } finally {
      relBusy = false;
    }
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

  async function loadUsers() {
    if (!user || user.role !== 'admin') return;
    usersLoading = true;
    usersError = '';
    try {
      const res = await admin.users();
      allUsers = res.data || [];
    } catch (e: any) {
      usersError = e.message || 'Gagal memuat daftar user';
    } finally {
      usersLoading = false;
    }
  }

  function statusLabel(u: any): 'Aktif' | 'Pending' | 'Banned' {
    const st = (u.approval_status || 'active').toLowerCase();
    if (st === 'pending') return 'Pending';
    if (st === 'banned') return 'Banned';
    return 'Aktif';
  }

  function statusClass(u: any): string {
    return statusLabel(u).toLowerCase();
  }

  function fmtJoin(iso: string | null | undefined) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  async function handleBan(id: string) {
    userActionMsg = '';
    if (!window.confirm('Ban user ini? Semua sesi loginnya akan dicabut dan ia tidak bisa login lagi.')) return;
    try {
      await admin.banUser(id);
      allUsers = allUsers.map((u) => (u.id === id ? { ...u, approval_status: 'banned', is_active: false } : u));
    } catch (e: any) {
      usersError = e.message || 'Gagal ban user';
    }
  }

  async function handleUnban(id: string) {
    userActionMsg = '';
    try {
      await admin.unbanUser(id);
      allUsers = allUsers.map((u) => (u.id === id ? { ...u, approval_status: 'active', is_active: true } : u));
    } catch (e: any) {
      usersError = e.message || 'Gagal unban user';
    }
  }

  async function handleKick(id: string) {
    userActionMsg = '';
    if (!window.confirm('Kick user ini? Semua sesi loginnya akan diputus paksa (akun tetap aktif).')) return;
    try {
      await admin.kickUser(id);
      userActionMsg = 'Sesi user berhasil diputus.';
      setTimeout(() => (userActionMsg = ''), 3000);
    } catch (e: any) {
      usersError = e.message || 'Gagal kick user';
    }
  }

  async function handleDelete(id: string) {
    userActionMsg = '';
    if (!window.confirm('HAPUS AKUN ini beserta seluruh postingan, komentar, dan datanya? Tindakan ini tidak bisa dibatalkan.')) return;
    try {
      await admin.deleteUser(id);
      allUsers = allUsers.filter((u) => u.id !== id);
      userActionMsg = 'Akun beserta datanya telah dihapus.';
      setTimeout(() => (userActionMsg = ''), 3000);
    } catch (e: any) {
      usersError = e.message || 'Gagal menghapus akun';
    }
  }

  let resetUrlDialog = $state<{ visible: boolean; url: string; username: string }>({ visible: false, url: '', username: '' });

  async function handleResetPassword(id: string, username: string) {
    userActionMsg = '';
    try {
      const res = await admin.resetUserPassword(id);
      const url = res.data?.resetUrl;
      if (url) {
        resetUrlDialog = { visible: true, url, username };
      } else {
        usersError = 'Token dibuat tapi URL tidak dikembalikan.';
      }
    } catch (e: any) {
      usersError = e.message || 'Gagal membuat token reset';
    }
  }

  onMount(async () => {
    try {
      const res = await auth.me();
      fill(res?.data);
      await loadIncomingRequests();
      await loadApprovals();
      await loadUsers();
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
      await loadUsers();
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
      await loadUsers();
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

        <div class="card rel-card">
          <div class="head">
            <div>
              <h3>Status Hubungan</h3>
              <p class="muted">Tampilkan status hubungan di profilmu, seperti Facebook.</p>
            </div>
            {#if incomingReq}
              <span class="rel-pill">Permintaan baru</span>
            {/if}
          </div>

          {#if incomingReq}
            <div class="rel-request">
              <div class="rel-request-head">
                {#if incomingReq.actor?.avatarUrl}
                  <img class="rel-avatar" src={incomingReq.actor.avatarUrl} alt="" />
                {:else}
                  <div class="rel-avatar rel-avatar-fallback">{(incomingReq.actor?.displayName || '?').slice(0, 2).toUpperCase()}</div>
                {/if}
                <div>
                  <strong>{incomingReq.actor?.displayName || incomingReq.actor?.username}</strong>
                  <span class="muted">@{incomingReq.actor?.username} meminta untuk menjadi pasanganmu</span>
                </div>
              </div>
              <div class="rel-request-actions">
                <button class="btn btn-small" type="button" disabled={relBusy} onclick={() => respondRequest(true)}>Terima</button>
                <button class="btn btn-small btn-ghost" type="button" disabled={relBusy} onclick={() => respondRequest(false)}>Tolak</button>
              </div>
            </div>
          {/if}

          <label for="relStatus">Status</label>
          <select id="relStatus" bind:value={relStatus}>
            {#if relStatus === 'pending_partner'}
              <option value="pending_partner">Menunggu konfirmasi…</option>
            {/if}
            <option value="none">Tidak ditampilkan</option>
            <option value="single">Lajang (Single)</option>
            <option value="in_relationship">Berpacaran dengan...</option>
            <option value="engaged">Bertunangan dengan...</option>
            <option value="married">Menikah dengan...</option>
            <option value="complicated">Rumit (It's complicated)</option>
          </select>

          {#if ['in_relationship', 'engaged', 'married'].includes(relStatus)}
            <label for="partnerQuery">Pasangan (@username)</label>
            <input id="partnerQuery" type="text" bind:value={partnerQuery} placeholder="Cari username…" autocomplete="off" oninput={(e) => { clearTimeout(relSearchTimer); relSearchTimer = setTimeout(() => searchPartners((e.target as HTMLInputElement).value), 250); }} />
            {#if relSearching}
              <p class="muted">Mencari…</p>
            {:else if partnerResults.length > 0}
              <div class="rel-results">
                {#each partnerResults as p (p.id)}
                  <button type="button" class="rel-result" class:selected={p.id === partnerId} onclick={() => selectPartner(p)}>
                    {#if p.avatarUrl}
                      <img class="rel-avatar" src={p.avatarUrl} alt="" />
                    {:else}
                      <div class="rel-avatar rel-avatar-fallback">{(p.displayName || p.username).slice(0, 2).toUpperCase()}</div>
                    {/if}
                    <span class="rel-result-name"><strong>@{p.username}</strong><span class="muted">{p.displayName || ''}</span></span>
                    {#if p.id === partnerId}<span class="rel-check">✓</span>{/if}
                  </button>
                {/each}
              </div>
            {:else if partnerQuery.trim().length >= 2}
              <p class="muted">Tidak ada pengguna ditemukan.</p>
            {/if}

            {#if partnerId}
              <div class="rel-partner-selected">
                <span class="muted">Pasangan:</span>
                <strong>{partnerQuery.startsWith('@') ? partnerQuery : 'dipilih'}</strong>
              </div>
            {/if}

            <label for="partnerSince">Sejak (opsional)</label>
            <input id="partnerSince" type="date" bind:value={partnerSince} />
          {:else if relStatus === 'pending_partner'}
            <p class="muted">Menunggu konfirmasi dari pasangan. Hubungan belum muncul publik di profil.</p>
          {/if}

          {#if relMsg}<p class="ok">{relMsg}</p>{/if}
          {#if relErr}<p class="error">{relErr}</p>{/if}

          <div class="rel-actions">
            <button class="btn" type="button" disabled={relBusy} onclick={saveRelationship}>Simpan status</button>
            {#if relStatus === 'pending_partner'}
              <button class="btn btn-ghost" type="button" disabled={relBusy} onclick={() => (relStatus = 'single')}>Batalkan permintaan</button>
            {/if}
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
    {#if tab === 'kelola-user' && user.role === 'admin'}
      <div class="card">
        <h3>Kelola User</h3>
        {#if usersError}
          <p class="error">{usersError}</p>
        {/if}
        {#if userActionMsg}
          <p class="ok">{userActionMsg}</p>
        {/if}

        {#if usersLoading}
          <p class="muted">Memuat…</p>
        {:else if allUsers.length === 0}
          <p class="muted">Belum ada user.</p>
        {:else}
          <div class="user-list">
            {#each allUsers as u (u.id)}
              <div class="user-row">
                <div class="user-main">
                  {#if u.avatar_url}
                    <img class="user-avatar" src={u.avatar_url} alt={u.username} />
                  {:else}
                    <div class="user-avatar user-avatar-fallback">
                      {(u.display_name || u.username || '?').slice(0, 1).toUpperCase()}
                    </div>
                  {/if}
                  <div class="user-info">
                    <div class="user-name-line">
                      <strong>{u.display_name || u.username}</strong>
                      <span class="user-handle">@{u.username}</span>
                      <span class="badge badge-{statusClass(u)}">{statusLabel(u)}</span>
                      {#if u.role === 'admin'}<span class="badge badge-admin">Admin</span>{/if}
                    </div>
                    <div class="user-meta">
                      <span>{u.email || 'tanpa email'}</span>
                      <span>·</span>
                      <span>Bergabung {fmtJoin(u.created_at)}</span>
                    </div>
                  </div>
                </div>
                <div class="user-actions">
                  {#if u.id === user.id}
                    <span class="muted self-tag">Akun Anda</span>
                  {:else}
                    {#if statusLabel(u) === 'Banned'}
                      <button class="btn-mini btn-unban" type="button" onclick={() => handleUnban(u.id)}>Unban</button>
                    {:else}
                      <button class="btn-mini btn-ban" type="button" onclick={() => handleBan(u.id)}>Ban</button>
                    {/if}
                    <button class="btn-mini" type="button" onclick={() => handleKick(u.id)}>Kick</button>
                    <button class="btn-mini" type="button" onclick={() => handleResetPassword(u.id, u.username)}>Reset Password</button>
                    <button class="btn-mini btn-delete" type="button" onclick={() => handleDelete(u.id)}>Hapus</button>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      {#if resetUrlDialog.visible}
        <div class="card reset-dialog">
          <h3>Link Reset Password — @{resetUrlDialog.username}</h3>
          <p class="muted">Kirim link ini ke user. Berlaku 1 jam dan hanya bisa dipakai sekali.</p>
          <input class="reset-url" type="text" readonly value={resetUrlDialog.url} />
          <div class="reset-actions">
            <button
              class="btn btn-small"
              type="button"
              onclick={() => navigator.clipboard.writeText(resetUrlDialog.url)}
            >Salin</button>
            <button class="btn btn-small btn-ghost" type="button" onclick={() => (resetUrlDialog.visible = false)}>Tutup</button>
          </div>
        </div>
      {/if}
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

  .user-list {
    display: flex;
    flex-direction: column;
  }

  .user-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid #e5e7eb;
  }

  .user-row:last-child {
    border-bottom: none;
  }

  .user-main {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }

  .user-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
    border: 1px solid #e5e7eb;
  }

  .user-avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f3f4f6;
    color: var(--accent);
    font-weight: 700;
    font-size: 0.9rem;
  }

  .user-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .user-name-line {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 0.9rem;
  }

  .user-handle {
    color: #6b7280;
    font-size: 0.8rem;
  }

  .user-meta {
    font-size: 0.75rem;
    color: #6b7280;
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  .badge {
    font-size: 0.65rem;
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 999px;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    border: 1px solid transparent;
  }

  .badge-active,
  .badge-approved {
    background: #dcfce7;
    color: #15803d;
  }

  .badge-pending {
    background: #fef9c3;
    color: #a16207;
  }

  .badge-banned {
    background: #fee2e2;
    color: #b91c1c;
  }

  .badge-admin {
    background: #e0e7ff;
    color: #3730a3;
  }

  .user-actions {
    display: flex;
    gap: 0.4rem;
    flex-shrink: 0;
  }

  .self-tag {
    font-size: 0.75rem;
    white-space: nowrap;
  }

  .btn-mini {
    background: #f3f4f6;
    border: 1px solid #d1d5db;
    color: #1f2937;
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }

  .btn-mini:hover {
    background: #e5e7eb;
  }

  .btn-ban {
    background: #fee2e2;
    border-color: #fecaca;
    color: #b91c1c;
  }

  .btn-unban {
    background: #dcfce7;
    border-color: #bbf7d0;
    color: #15803d;
  }

  .btn-delete {
    background: transparent;
    color: var(--accent);
    border-color: #fecaca;
  }

  .reset-dialog {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .reset-url {
    width: 100%;
    font-size: 0.8rem;
    padding: 0.5rem 0.6rem;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    background: #f9fafb;
    word-break: break-all;
  }

  .reset-actions {
    display: flex;
    gap: 0.5rem;
  }

  /* Relationship status */
  .rel-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .rel-card > .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .rel-pill {
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    background: var(--accent);
    border-radius: 999px;
    padding: 3px 10px;
    white-space: nowrap;
  }
  .rel-card label {
    font-size: 13px;
    font-weight: 600;
  }
  .rel-card select,
  .rel-card input[type='text'],
  .rel-card input[type='date'] {
    width: 100%;
    box-sizing: border-box;
    padding: 9px 11px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg);
    color: var(--text);
    font-size: 14px;
  }
  .rel-results {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 180px;
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 4px;
  }
  .rel-result {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border: none;
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
    border-radius: 8px;
  }
  .rel-result:hover,
  .rel-result.selected {
    background: var(--bg);
  }
  .rel-result-name {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .rel-check {
    margin-left: auto;
    color: var(--accent);
    font-weight: 700;
  }
  .rel-partner-selected {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .rel-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .rel-request {
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--bg);
  }
  .rel-request-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .rel-request-head > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .rel-request-actions {
    display: flex;
    gap: 8px;
  }
  .rel-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
  }
  .rel-avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
  }
  .rel-card .ok,
  .rel-card .error {
    margin: 0;
  }

</style>
