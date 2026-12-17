<script lang="ts">
  interface CollectionItem {
    name: string;
    description: string;
    href: string;
    type: string;
    year?: number;
  }

  // Dummy data dulu. Nanti kamu kasih link — tinggal tambah di sini
  // (name, description, href, type, year).
  const items: CollectionItem[] = [
    { name: 'hub-app', description: 'Personal social hub — feed, calendar, timeline, review, map, scrap book, collection', href: 'https://hub.budd.my.id/', type: 'Web App', year: 2026 },
    { name: 'reqord', description: 'Request & campaign tracker with Google Drive scan + Supabase sync', href: 'https://reqord.budd.my.id/', type: 'Web App', year: 2026 },
    { name: 'easy-absen', description: 'Attendance sheet with SheetJS + localStorage, no backend', href: 'https://easy-absen.budd.my.id/', type: 'Static App', year: 2026 },
    { name: 'mkt-toolkit', description: 'Marketing toolkit — GitHub-only repo, no VPS deploy', href: 'https://github.com/budife/mkt-toolkit', type: 'Repo', year: 2026 },
  ];
</script>

<svelte:head>
  <title>Collection - Hub App</title>
  <meta name="description" content="Koleksi project & link eksternal" />
</svelte:head>

<div class="collection-page">
  <header class="page-header">
    <h1>Collection</h1>
    <p class="subtitle">Koleksi project & link eksternal — dibuka di tab baru</p>
  </header>

  <div class="table-wrap">
    <table class="collection-table">
      <thead>
        <tr>
          <th class="col-name">Nama</th>
          <th class="col-desc">Deskripsi</th>
          <th class="col-type">Tipe</th>
          <th class="col-year">Tahun</th>
        </tr>
      </thead>
      <tbody>
        {#each items as item}
          <tr class="item-row" onclick={() => window.open(item.href, '_blank', 'noopener')}>
            <td class="col-name">
              <span class="item-name">{item.name}</span>
              <span class="arrow">↗</span>
            </td>
            <td class="col-desc">{item.description}</td>
            <td class="col-type"><span class="badge">{item.type}</span></td>
            <td class="col-year">{item.year ?? '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .collection-page {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    box-sizing: border-box;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  }

  .page-header {
    text-align: left;
    margin-bottom: 1.5rem;
  }

  .page-header h1 {
    font-size: 1.9rem;
    font-weight: 800;
    margin: 0 0 0.35rem;
    color: var(--text);
  }

  .subtitle {
    color: var(--text-muted);
    font-size: 0.95rem;
    margin: 0;
  }

  .table-wrap {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow-x: auto;
  }

  .collection-table {
    width: 100%;
    border-collapse: collapse;
    min-width: 720px;
  }

  .collection-table th {
    text-align: left;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-dim);
    background: var(--bg-elevated);
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
    white-space: nowrap;
  }

  .collection-table td {
    padding: 14px 16px;
    font-size: 14px;
    color: var(--text);
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }

  .collection-table tbody tr:last-child td {
    border-bottom: none;
  }

  .item-row {
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .item-row:hover {
    background: var(--surface-hover);
  }

  .col-name { width: 200px; }
  .col-desc { min-width: 320px; }
  .col-type { width: 140px; }
  .col-year { width: 100px; text-align: right; }

  .item-name {
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .arrow {
    color: var(--accent);
    font-size: 0.9em;
  }

  .badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
    background: rgba(37, 99, 235, 0.08);
    padding: 2px 8px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .col-year {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 640px) {
    .collection-page {
      padding: 1.5rem 1rem;
    }

    .page-header h1 {
      font-size: 1.5rem;
    }
  }
</style>