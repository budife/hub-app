<script lang="ts">
  import { onMount } from 'svelte';

  type Review = { id: string; title: string; review?: string | null; rating?: number | null; date: string };

  let reviews = $state<Review[]>([]);
  let loading = $state(true);
  let failed = $state(false);

  const fmtDate = (d?: string) => {
    if (!d) return '';
    const dt = new Date(d.length === 10 ? d + 'T00:00:00' : d);
    return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('id-ID');
  };

  onMount(async () => {
    try {
      const res = await fetch('/api/posts?limit=100', { credentials: 'include' });
      if (!res.ok) { failed = true; return; }
      const json = await res.json();
      reviews = (json.data || [])
        .filter((p: any) => p.review || p.rating)
        .slice(0, 12)
        .map((p: any) => ({
          id: p.id, title: p.title, review: p.review, rating: p.rating,
          date: p.date_key || p.dateKey,
        }));
    } catch { failed = true; }
    finally { loading = false; }
  });
</script>

<svelte:head><title>Reviews - Hub App</title></svelte:head>

<div class="rv-app">
  <div class="content-wrapper">
    <h2 class="section-title">Our Reviews</h2>

    {#if loading}
      <div class="loading">Loading reviews...</div>
    {:else if failed}
      <div class="content-grid"><div class="failed">Failed to load</div></div>
    {:else if reviews.length === 0}
      <div class="content-grid"><div class="empty">No reviews yet</div></div>
    {:else}
      <div class="content-grid">
        {#each reviews as r}
          <div class="content-card">
            <div class="card-icon">{'★'.repeat(Math.min(r.rating || 5, 5))}</div>
            <div class="card-title">{r.title}</div>
            <div class="card-text">
              {r.review ? (r.review.length > 150 ? r.review.slice(0, 150) + '...' : r.review) : ''}
              <br /><small>{fmtDate(r.date)}</small>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .rv-app {
    width: 100%;
  }
  .content-wrapper { max-width: 1100px; margin: 0 auto; }
  .section-title {
    font-size: clamp(1.8rem, 4vw, 2.4rem);
    font-weight: 800;
    color: var(--accent);
    letter-spacing: -0.5px;
    margin: 0.5rem 0 1.75rem;
    text-align: center;
  }
  .content-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.25rem; }
  .content-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 1.5rem;
    box-shadow: 0 8px 24px rgba(201, 24, 74, 0.06);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;
  }
  .content-card:hover {
    transform: translateY(-3px);
    border-color: var(--border-strong);
    box-shadow: 0 14px 36px rgba(201, 24, 74, 0.12);
  }
  .card-icon { color: var(--accent); font-size: 1.1rem; letter-spacing: 2px; }
  .card-title { font-size: 1.15rem; color: var(--accent); font-weight: 700; margin: 0; }
  .card-text { font-size: 0.9rem; color: var(--text-muted); line-height: 1.5; }
  .card-date { margin-top: 0.5rem; font-size: 0.8rem; color: var(--text-muted); font-weight: 500; }
  .loading { text-align: center; padding: 40px; color: var(--text-muted); }
  .empty, .failed { grid-column: 1 / -1; text-align: center; padding: 40px; }
  .empty { color: var(--text-muted); }
  .failed { color: var(--accent); font-weight: 600; }
</style>
