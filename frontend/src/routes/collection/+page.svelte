<script lang="ts">
  interface CollectionItem {
    title: string;
    description: string;
    href: string;
    year?: number;
  }

  // Koleksi app/project di luar hub (separate project). Tambah item di sini —
  // isi sama tidak perlu diubah lagi, tinggal tambah link eksternal.
  const items: CollectionItem[] = [
    // { title: 'Contoh Project', description: 'Deskripsi singkat', href: 'https://...', year: 2026 },
  ];
</script>

<svelte:head>
  <title>Collection - Hub App</title>
  <meta name="description" content="Koleksi project terpisah di luar hub-app" />
</svelte:head>

<div class="collection-page">
  <header class="page-header">
    <h1>Collection</h1>
    <p class="subtitle">Koleksi project terpisah di luar hub-app — dibuka di tab baru</p>
  </header>

  {#if items.length === 0}
    <p class="empty">Belum ada item. Link koleksi akan ditambah di sini.</p>
  {:else}
    <div class="items-grid">
      {#each items as item}
        <a href={item.href} class="item-card" target="_blank" rel="noopener">
          <div class="card-info">
            <h3>{item.title} <span class="arrow">↗</span></h3>
            <p>{item.description}</p>
            {#if item.year}
              <span class="year">{item.year}</span>
            {/if}
          </div>
        </a>
      {/each}
    </div>
  {/if}
</div>

<style>
  .collection-page {
    max-width: 900px;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    box-sizing: border-box;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  }

  .page-header {
    text-align: left;
    margin-bottom: 2rem;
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

  .empty {
    color: var(--text-muted);
    font-size: 0.95rem;
    padding: 2rem 0;
    text-align: center;
  }

  .items-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 1.25rem;
  }

  .item-card {
    display: block;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.25rem;
    text-decoration: none;
    color: inherit;
    transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
  }

  .item-card:hover,
  .item-card:focus-visible {
    transform: translateY(-3px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
    border-color: var(--accent);
    outline: none;
  }

  .card-info {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .card-info h3 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .arrow {
    color: var(--accent);
    font-size: 0.9em;
  }

  .card-info p {
    margin: 0;
    font-size: 0.875rem;
    color: var(--text-muted);
    line-height: 1.5;
  }

  .year {
    font-size: 0.75rem;
    color: var(--accent);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  @media (max-width: 640px) {
    .collection-page {
      padding: 1.5rem 1rem;
    }

    .page-header h1 {
      font-size: 1.5rem;
    }

    .items-grid {
      grid-template-columns: 1fr;
    }
  }
</style>