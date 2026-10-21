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

<svelte:head><title>Reviews - Budd &amp; Eca</title></svelte:head>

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
    min-height: 100vh;
    padding: 32px 24px;
    background: linear-gradient(135deg, #fff0f5 0%, #ffe0f0 50%, #fff0f5 100%);
    font-family: Georgia, 'Times New Roman', serif;
    color: #4a4a4a;
    box-sizing: border-box;
  }
  .content-wrapper { max-width: 1100px; margin: 0 auto; }
  .section-title { font-size: 2rem; color: #c9184a; margin: 0 0 24px; border-bottom: 2px solid #ffb3c6; padding-bottom: 8px; }
  .content-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; }
  .content-card { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 4px 12px rgba(201, 24, 74, 0.08); }
  .card-icon { color: #ff85a1; font-size: 1.2rem; margin-bottom: 8px; }
  .card-title { font-size: 1.1rem; color: #c9184a; margin-bottom: 8px; font-weight: bold; }
  .card-text { font-size: 0.95rem; color: #5a4a52; line-height: 1.5; }
  .loading { text-align: center; padding: 40px; color: #a8738b; }
  .empty, .failed { grid-column: 1 / -1; text-align: center; padding: 40px; }
  .empty { color: #7d5f6b; }
  .failed { color: #c9a0ae; }
  small { color: #a8738b; }
</style>
