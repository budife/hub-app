<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  type Repo = {
    name: string; path: string; branch: string; commit: string;
    date: string; message: string; dirty: boolean; changedFiles: number;
  };

  let repos = $state<Repo[]>([]);
  let generatedAt = $state<string | null>(null);
  let loading = $state(true);
  let error = $state('');
  let search = $state('');
  let statusFilter = $state<'all' | 'clean' | 'dirty'>('all');
  let dateFrom = $state('');
  let dateTo = $state('');

  async function guard() {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (!res.ok) { goto('/login'); return false; }
      return true;
    } catch {
      goto('/login');
      return false;
    }
  }

  async function load() {
    loading = true; error = '';
    const ok = await guard();
    if (!ok) return;
    try {
      const res = await fetch('/api/git-status', { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      repos = json.repos || [];
      generatedAt = json.generatedAt || null;
      if (json.error) error = json.error;
    } catch (e: any) {
      error = e?.message || 'Gagal memuat';
    } finally {
      loading = false;
    }
  }

  onMount(load);

  const filtered = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return repos.filter((r) => {
      if (statusFilter === 'clean' && r.dirty) return false;
      if (statusFilter === 'dirty' && !r.dirty) return false;
      if (q && !r.name.toLowerCase().includes(q) && !(r.message || '').toLowerCase().includes(q)) return false;
      if (dateFrom) {
        const d = r.date ? new Date(r.date) : null;
        if (!d || d < new Date(dateFrom)) return false;
      }
      if (dateTo) {
        const d = r.date ? new Date(r.date) : null;
        if (!d || d > new Date(dateTo + 'T23:59:59')) return false;
      }
      return true;
    });
  });

  const dirtyCount = $derived(repos.filter((r) => r.dirty).length);
  const cleanCount = $derived(repos.length - dirtyCount);
  const latestDate = $derived(repos.length ? repos.reduce((a, b) => (new Date(a.date) > new Date(b.date) ? a : b)).date : null);

  function fmtDate(s: string) {
    if (!s) return '—';
    try { return new Date(s).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return s; }
  }
</script>

<svelte:head>
  <title>Tracking - Hub</title>
</svelte:head>

<div class="bento">
  <!-- Header card -->
  <header class="card header-card">
    <div>
      <h1>Commit Tracker</h1>
      <p class="subtitle">Status git semua project. {generatedAt ? `Update terakhir ${fmtDate(generatedAt)}` : 'Memuat...'}</p>
    </div>
    <button class="btn" onclick={() => load()} disabled={loading}>{loading ? 'Memuat...' : 'Refresh'}</button>
  </header>

  <!-- Stats bento -->
  <section class="stats">
    <div class="card stat">
      <div class="stat-label">Total Repo</div>
      <div class="stat-value">{repos.length}</div>
    </div>
    <div class="card stat">
      <div class="stat-label">Clean</div>
      <div class="stat-value clean">{cleanCount}</div>
    </div>
    <div class="card stat">
      <div class="stat-label">Dirty</div>
      <div class="stat-value dirty">{dirtyCount}</div>
    </div>
    <div class="card stat">
      <div class="stat-label">Commit Terbaru</div>
      <div class="stat-value small">{latestDate ? fmtDate(latestDate) : '—'}</div>
    </div>
  </section>

  <!-- Filter bento -->
  <section class="card filter-card">
    <div class="filter-grid">
      <input class="input" placeholder="Cari project / commit message..." bind:value={search} />
      <select class="input" bind:value={statusFilter}>
        <option value="all">Semua status</option>
        <option value="clean">Clean saja</option>
        <option value="dirty">Dirty saja</option>
      </select>
      <input type="date" class="input" bind:value={dateFrom} />
      <input type="date" class="input" bind:value={dateTo} />
    </div>
  </section>

  {#if error}
    <p class="error">{error}</p>
  {/if}

  {#if loading}
    <p class="muted">Memuat status git...</p>
  {:else if filtered.length === 0}
    <p class="muted">Tidak ada repo yang cocok.</p>
  {:else}
    <section class="repo-grid">
      {#each filtered as r (r.path)}
        <article class="card repo">
          <div class="repo-head">
            <h3>{r.name}</h3>
            <span class="badge" class:dirty={r.dirty} class:clean={!r.dirty}>{r.dirty ? 'Dirty' : 'Clean'}</span>
          </div>
          <div class="repo-meta">
            <span class="chip">branch: {r.branch}</span>
            <span class="chip">commit: {r.commit || '—'}</span>
            <span class="chip">{fmtDate(r.date)}</span>
            {#if r.dirty}<span class="chip warn">{r.changedFiles} changed</span>{/if}
          </div>
          <p class="repo-msg">{r.message || '—'}</p>
          <div class="repo-path">{r.path}</div>
        </article>
      {/each}
    </section>
  {/if}
</div>

<style>
  .bento { max-width: 1240px; margin: 0 auto; padding: 1.5rem 1rem 3rem; display: grid; gap: 1rem; }
  .card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 18px;
    backdrop-filter: blur(var(--frost)); -webkit-backdrop-filter: blur(var(--frost));
    box-shadow: 0 8px 24px rgba(201, 24, 74, 0.06); padding: 1.25rem;
  }
  .header-card { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
  .header-card h1 { font-size: 1.7rem; font-weight: 800; color: var(--accent); margin: 0; }
  .subtitle { color: var(--text-muted); font-size: 0.9rem; margin: 0.25rem 0 0; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem;
    padding: 0.6rem 1.2rem; border-radius: 999px; border: 1px solid var(--accent);
    background: var(--accent); color: #fff; font-weight: 600; font-size: 0.9rem;
    cursor: pointer; transition: background 0.2s, transform 0.1s;
  }
  .btn:hover { background: #b01440; }
  .btn:disabled { opacity: 0.6; cursor: not-allowed; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 1rem; }
  .stat { text-align: center; padding: 1.25rem; }
  .stat-label { font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .stat-value { font-size: 2rem; font-weight: 800; color: var(--accent); margin-top: 0.25rem; }
  .stat-value.clean { color: #2e7d32; }
  .stat-value.dirty { color: #c62828; }
  .stat-value.small { font-size: 1rem; }
  .filter-card { padding: 1rem; }
  .filter-grid { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 0.5rem; }
  @media (max-width: 720px) { .filter-grid { grid-template-columns: 1fr; } }
  .input {
    width: 100%; padding: 0.6rem 0.85rem; border: 1px solid var(--border-strong);
    border-radius: 12px; background: rgba(255,255,255,0.7); color: var(--text);
    font-size: 0.9rem; font-family: inherit; transition: border 0.2s, box-shadow 0.2s;
  }
  .input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(201,24,74,0.15); background: #fff; }
  .repo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1rem; }
  .repo { display: flex; flex-direction: column; gap: 0.5rem; }
  .repo-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .repo-head h3 { font-size: 1.05rem; font-weight: 700; color: var(--text); margin: 0; }
  .badge { font-size: 0.72rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
  .badge.clean { background: rgba(46,125,50,0.12); color: #2e7d32; border: 1px solid rgba(46,125,50,0.3); }
  .badge.dirty { background: rgba(198,40,40,0.12); color: #c62828; border: 1px solid rgba(198,40,40,0.3); }
  .repo-meta { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .chip { font-size: 0.72rem; padding: 0.15rem 0.5rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); color: var(--text-muted); }
  .chip.warn { background: rgba(198,40,40,0.1); color: #c62828; border-color: rgba(198,40,40,0.3); }
  .repo-msg { font-size: 0.88rem; color: var(--text); }
  .repo-path { font-size: 0.72rem; color: var(--text-muted); opacity: 0.7; word-break: break-all; }
  .muted { color: var(--text-muted); }
  .error { color: var(--accent); font-weight: 600; }
</style>
