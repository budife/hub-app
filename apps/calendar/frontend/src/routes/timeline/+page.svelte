<script lang="ts">
  import { onMount } from 'svelte';

  type Item = {
    id: string; date: string; title: string;
    description?: string; time?: string | null; location?: string;
  };

  let items = $state<Item[]>([]);
  let filter = $state('all');
  let q = $state('');
  let detail = $state<Item | null>(null);
  let loading = $state(true);

  const toDate = (s: string) => new Date(s + 'T00:00:00');
  const fmtLong = (s: string) =>
    toDate(s).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  async function load() {
    try {
      const res = await fetch('/api/posts?limit=500', { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        items = (json.data || []).map((p: any) => ({
          id: p.id, date: p.date_key || p.dateKey, title: p.title,
          description: p.content || '', time: p.time || null, location: p.location || '',
        }));
      }
    } finally { loading = false; }
  }

  onMount(load);

  const visible = $derived.by(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let out = [...items];
    if (filter === 'today') out = out.filter(i => toDate(i.date).getTime() === today.getTime());
    if (filter === 'week') {
      const end = new Date(today); end.setDate(end.getDate() + 7);
      out = out.filter(i => { const d = toDate(i.date); return d >= today && d <= end; });
    }
    if (filter === 'month') {
      const end = new Date(today); end.setMonth(end.getMonth() + 1);
      out = out.filter(i => { const d = toDate(i.date); return d >= today && d <= end; });
    }
    const needle = q.trim().toLowerCase();
    if (needle) out = out.filter(i =>
      i.title.toLowerCase().includes(needle) ||
      (i.description || '').toLowerCase().includes(needle) ||
      (i.location || '').toLowerCase().includes(needle)
    );
    return out.sort((a, b) => b.date.localeCompare(a.date));
  });
</script>

<svelte:head>
  <title>Timeline - Your Journey</title>
  <link rel="stylesheet" href="/assets/css/timeline-style.css" />
</svelte:head>

<div class="tl-app">
  <a class="back-home" href="/">← Dashboard</a>
  <header class="header">
    <h1>Your Journey Timeline</h1>
  </header>

  <div class="filter-bar">
    {#each [{ k: 'all', label: 'All' }, { k: 'today', label: 'Today' }, { k: 'week', label: 'This Week' }, { k: 'month', label: 'This Month' }] as f}
      <button class="filter-btn" class:active={filter === f.k} onclick={() => (filter = f.k)}>{f.label}</button>
    {/each}
    <input type="text" class="search-input" placeholder="Search events..." bind:value={q} />
  </div>

  <main class="container">
    <div class="timeline">
      {#if loading}
        <p style="text-align:center;padding:2rem">Loading...</p>
      {:else if visible.length === 0}
        <div class="no-events">
          <p>No calendar posts yet. Create posts in the calendar to see them here!</p>
        </div>
      {:else}
        {#each visible as item, i}
          <div class="timeline-event {i % 2 === 0 ? 'left' : 'right'}">
            <div class="timeline-dot"></div>
            <div class="timeline-content" onclick={() => (detail = item)} role="button" tabindex="0"
                 onkeydown={(e) => { if (e.key === 'Enter') detail = item; }}>
              <div class="event-date">{fmtLong(item.date)}</div>
              <div class="event-header">
                <h3 class="event-title">{item.title}</h3>
                <span class="event-badge calendar">Calendar</span>
              </div>
              {#if item.description}<p class="event-description">{item.description}</p>{/if}
              {#if item.location}<div class="event-location">{item.location}</div>{/if}
            </div>
          </div>
        {/each}
      {/if}
    </div>
  </main>
</div>

{#if detail}
  <div class="modal show" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) detail = null; }}>
    <div class="modal-content detail-content">
      <button class="close" onclick={() => (detail = null)} aria-label="Close">×</button>
      <div class="detail-event">
        <div class="detail-header"><h2>{detail.title}</h2><span class="event-badge calendar">Calendar</span></div>
        <div class="detail-date">{fmtLong(detail.date)}</div>
        {#if detail.time}<div class="detail-time">{detail.time}</div>{/if}
        {#if detail.location}<div class="detail-location">{detail.location}</div>{/if}
        {#if detail.description}<div class="detail-description">{detail.description}</div>{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .tl-app { position: fixed; inset: 0; overflow-y: auto; }
  .back-home { position: fixed; top: 10px; right: 14px; z-index: 3000; background: rgba(255,255,255,0.94); color: #a8738b; border: 1px solid rgba(185,139,160,0.35); border-radius: 999px; padding: 6px 14px; font-size: 12px; text-decoration: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  .back-home:hover { background: #fff; }
</style>
