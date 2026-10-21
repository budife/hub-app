<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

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
      const [meRes, postsRes] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'include' }),
        fetch('/api/posts?limit=6', { credentials: 'include' }),
      ]);
      if (meRes.ok) { const j = await meRes.json(); user = j.data; }
      if (postsRes.ok) {
        const j = await postsRes.json();
        moments = (j.data || []).map((p: any) => ({
          id: p.id, title: p.title, content: p.content, date: p.date_key || p.dateKey,
          rating: p.rating, review: p.review,
        }));
      }
    } finally { loading = false; }
  });

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    user = null;
    goto('/login');
  }

  const cards = [
    { href: '/calendar', title: 'Calendar', text: 'Track our daily moments and memories', icon: '📅' },
    { href: '/timeline', title: 'Timeline', text: 'Chronological journey of our story', icon: '🧵' },
    { href: '/review', title: 'Reviews', text: 'Places we loved and experiences shared', icon: '⭐' },
    { href: '/map', title: 'Journey Map', text: "All the places we've been together", icon: '📍' },
  ];
</script>

<svelte:head><title>Budd &amp; Eca</title></svelte:head>

<section class="hero">
  <h1>Budd <span class="amp">&amp;</span> Eca</h1>
  <p class="tagline">Our little corner of the internet — moments, places, and memories.</p>
  <div class="hero-actions">
    {#if user}
      <span class="who">Signed in as <strong>{user.display_name || user.username}</strong></span>
      <button class="btn ghost" onclick={logout}>Logout</button>
    {:else}
      <a class="btn" href="/login">Login</a>
      <a class="btn ghost" href="/register">Register</a>
    {/if}
  </div>
</section>

<section class="grid">
  {#each cards as c}
    <a class="card" href={c.href}>
      <span class="icon">{c.icon}</span>
      <span class="card-title">{c.title}</span>
      <span class="card-text">{c.text}</span>
    </a>
  {/each}
</section>

<section class="recent">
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
  .hero { text-align: center; padding: 3rem 1rem 2rem; }
  .hero h1 { font-size: clamp(2.4rem, 6vw, 3.6rem); font-weight: 300; color: #a8738b; margin: 0 0 1rem; letter-spacing: -1px; }
  .amp { color: #c9a0ae; }
  .tagline { max-width: 46ch; margin: 0 auto; color: #7d5f6b; font-style: italic; line-height: 1.7; }
  .hero-actions { margin-top: 1.5rem; display: flex; gap: 0.75rem; justify-content: center; align-items: center; flex-wrap: wrap; }
  .who { font-size: 0.9rem; color: #7d5f6b; }
  .btn { background: #a8738b; color: #fff; border: 0; border-radius: 999px; padding: 0.55rem 1.4rem; font-size: 0.9rem; text-decoration: none; cursor: pointer; }
  .btn.ghost { background: transparent; color: #a8738b; border: 1px solid rgba(168,115,139,0.45); }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 1.1rem; max-width: 1080px; margin: 0 auto 3rem; }
  .card { background: rgba(255,255,255,0.75); border: 1px solid rgba(255,192,203,0.4); border-radius: 20px; padding: 1.6rem; text-decoration: none; display: flex; flex-direction: column; gap: 0.4rem; transition: transform 0.25s, box-shadow 0.25s; }
  .card:hover { transform: translateY(-4px); box-shadow: 0 16px 40px rgba(180,120,145,0.16); }
  .icon { font-size: 1.6rem; }
  .card-title { font-size: 1.15rem; color: #a8738b; }
  .card-text { font-size: 0.9rem; color: #7d5f6b; line-height: 1.6; }
  .recent { max-width: 780px; margin: 0 auto 3rem; }
  .recent h2 { font-size: 1.3rem; font-weight: 300; color: #a8738b; border-bottom: 1px solid rgba(201,160,174,0.35); padding-bottom: 0.5rem; }
  .recent ul { list-style: none; padding: 0; margin: 1rem 0 0; }
  .recent li { display: flex; gap: 0.9rem; align-items: baseline; padding: 0.6rem 0; border-bottom: 1px dashed rgba(201,160,174,0.25); font-size: 0.92rem; }
  .when { color: #a8738b; min-width: 11rem; font-size: 0.82rem; }
  .what { flex: 1; color: #4a4a4a; }
  .stars { color: #e8a0b4; }
  .muted { color: #9a8b90; }
</style>
