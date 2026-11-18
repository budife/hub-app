<script lang="ts">
  import { onMount } from 'svelte';
  import { getUser } from '../lib/auth';

  type Moment = { id: string; title: string; content?: string; date: string; rating?: number; review?: string };

  let moments = $state<Moment[]>([]);
  let loading = $state(true);
  let user = $state<any>(null);

  const fmt = (d: string) => {
    if (!d) return '';
    const dt = new Date(d.length === 10 ? d + 'T00:00:00' : d);
    return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  onMount(async () => {
    try {
      const [me, postsRes] = await Promise.all([
        getUser(),
        fetch('/api/posts?limit=6', { credentials: 'include' }),
      ]);
      user = me;
      if (postsRes.ok) {
        const j = await postsRes.json();
        moments = (j.data || []).map((p: any) => ({
          id: p.id, title: p.title, content: p.content, date: p.date_key || p.dateKey,
          rating: p.rating, review: p.review,
        }));
      }
    } finally { loading = false; }
  });

  const cards = [
    { href: '/calendar', title: 'Calendar', text: 'Track our daily moments and memories', icon: '📅' },
    { href: '/timeline', title: 'Timeline', text: 'Chronological journey of our story', icon: '🧵' },
    { href: '/review', title: 'Reviews', text: 'Places we loved and experiences shared', icon: '⭐' },
    { href: '/map', title: 'Journey Map', text: "All the places we've been together", icon: '📍' },
  ];
</script>

<svelte:head><title>Hub App</title></svelte:head>

<section class="hero">
  <h1>Hub App</h1>
  <p class="tagline">Our little corner of the internet — moments, places, and memories.</p>
  <div class="hero-actions">
    {#if user}
      <span class="who">Signed in as <strong>{user.display_name || user.username}</strong></span>
    {:else}
      <a class="btn" href="/login">Login</a>
      <a class="btn ghost" href="/register">Register</a>
    {/if}
  </div>
</section>

<section class="grid">
  {#if user}
    {#each cards as c}
      <a class="card" href={c.href}>
        <span class="icon">{c.icon}</span>
        <span class="card-title">{c.title}</span>
        <span class="card-text">{c.text}</span>
      </a>
    {/each}
  {:else}
    <p class="muted">Login terlebih dahulu untuk mengakses fitur ini.</p>
  {/if}
</section>

<section class="recent glass-card">
  <h2>Recent moments</h2>
  {#if loading}
    <p class="muted">Loading...</p>
  {:else if moments.length === 0}
    <p class="muted">No moments yet. Add one from the calendar.</p>
  {:else}
    <ul>
      {#each moments as m}
        <li>
          <span class="when">{fmt(m.date)}</span>
          <span class="what">{m.title}</span>
          {#if m.rating}<span class="stars">{'★'.repeat(Math.min(m.rating, 5))}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .hero { text-align: center; padding: 2.5rem 1rem 2rem; }
  .hero h1 { font-size: clamp(2.4rem, 6vw, 3.6rem); font-weight: 800; color: var(--accent); margin: 0 0 0.5rem; letter-spacing: -1px; }
  .tagline { max-width: 48ch; margin: 0 auto; color: var(--text-muted); font-style: italic; line-height: 1.6; }
  .hero-actions { margin-top: 1.5rem; display: flex; gap: 0.75rem; justify-content: center; align-items: center; flex-wrap: wrap; }
  .who { font-size: 0.9rem; color: var(--text-muted); }
  .btn {
    background: var(--accent);
    color: #fff;
    border: 0;
    border-radius: 999px;
    padding: 0.55rem 1.4rem;
    font-size: 0.9rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition: background 0.2s, transform 0.1s;
  }
  .btn:hover { background: #b01440; transform: translateY(-1px); }

  .btn.ghost {
    background: var(--surface);
    color: var(--accent);
    border: 1px solid var(--border-strong);
  }
  .btn.ghost:hover { background: rgba(201, 160, 174, 0.12); }

  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 1.25rem; max-width: 1080px; margin: 0 auto 2.5rem; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 1.5rem;
    text-decoration: none;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    box-shadow: 0 8px 24px rgba(201, 24, 74, 0.06);
    transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;
  }

  .card:hover {
    transform: translateY(-3px);
    border-color: var(--border-strong);
    box-shadow: 0 14px 36px rgba(201, 24, 74, 0.12);
  }
  .icon { font-size: 1.8rem; }
  .card-title { font-size: 1.15rem; font-weight: 700; color: var(--accent); }
  .card-text { font-size: 0.9rem; color: var(--text-muted); line-height: 1.5; }

  .recent { max-width: 820px; margin: 0 auto 3rem; }
  .recent h2 { font-size: 1.25rem; font-weight: 700; color: var(--accent); border-bottom: 1px solid var(--border); padding-bottom: 0.6rem; margin: 0; }
  .recent ul { list-style: none; padding: 0; margin: 0.5rem 0 0; }
  .recent li { display: flex; gap: 1rem; align-items: baseline; padding: 0.65rem 0; border-bottom: 1px solid var(--border); font-size: 0.92rem; }
  .recent li:last-child { border-bottom: none; }
  .when { color: var(--text-muted); min-width: 11rem; font-size: 0.85rem; font-weight: 500; }
  .what { flex: 1; color: var(--text); font-weight: 500; }
  .stars { color: var(--accent); letter-spacing: 2px; }
  .muted { color: var(--text-muted); }
</style>
