<script lang="ts">
  import { onMount, onDestroy } from 'svelte';

  type Pin = { id: string; lat: number; lng: number; name: string; note?: string; createdAt: string };

  let pins = $state<Pin[]>([]);
  let modalOpen = $state(false);
  let draft = $state({ lat: 0, lng: 0, name: '', note: '' });
  let sidebarOpen = $state(true);
  let mapEl: HTMLDivElement;
  let map: any = null;
  let markers: Record<string, any> = {};
  let tempMarker: any = null;
  let L: any = null;

  const STORE = 'mapPins';

  function persist() { localStorage.setItem(STORE, JSON.stringify(pins)); }

  function addMarker(pin: Pin) {
    const m = L.marker([pin.lat, pin.lng]).addTo(map);
    m.bindPopup(`<b>${pin.name.replace(/</g, '&lt;')}</b>${pin.note ? '<br>' + pin.note.replace(/</g, '&lt;') : ''}`);
    markers[pin.id] = m;
  }

  function removeMarker(id: string) {
    if (markers[id]) { markers[id].remove(); delete markers[id]; }
  }

  onMount(async () => {
    L = (await import('leaflet')).default;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    map = L.map(mapEl).setView([-6.2, 106.816], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    try {
      const raw = localStorage.getItem(STORE);
      if (raw) pins = JSON.parse(raw);
    } catch { pins = []; }
    pins.forEach(addMarker);

    map.on('click', (e: any) => {
      draft = { lat: e.latlng.lat, lng: e.latlng.lng, name: '', note: '' };
      if (tempMarker) tempMarker.remove();
      tempMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(map);
      modalOpen = true;
    });
  });

  onDestroy(() => { if (map) map.remove(); });

  function savePin(e: Event) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    const pin: Pin = {
      id: crypto.randomUUID(), lat: draft.lat, lng: draft.lng,
      name: draft.name.trim(), note: draft.note.trim(), createdAt: new Date().toISOString(),
    };
    pins = [...pins, pin];
    addMarker(pin);
    persist();
    if (tempMarker) { tempMarker.remove(); tempMarker = null; }
    modalOpen = false;
  }

  function deletePin(id: string) {
    removeMarker(id);
    pins = pins.filter(p => p.id !== id);
    persist();
  }

  function clearAll() {
    if (!confirm('Hapus semua pin?')) return;
    Object.keys(markers).forEach(removeMarker);
    pins = [];
    persist();
  }

  function focus(pin: Pin) {
    map.setView([pin.lat, pin.lng], 16);
    markers[pin.id]?.openPopup();
  }
</script>

<svelte:head><title>Interactive Map - Pin Your Places</title></svelte:head>

<div class="mp-app">
  <a class="back-home" href="/">← Dashboard</a>
  <aside class="sidebar" class:collapsed={!sidebarOpen}>
    <div class="sidebar-header">
      <h2>Saved Pins</h2>
      <button class="clear-btn" onclick={clearAll}>Clear All</button>
    </div>
    <div class="pins-list">
      {#if pins.length === 0}
        <div class="no-pins"><p>No pins yet. Click on the map to add pins!</p></div>
      {:else}
        {#each pins as pin}
          <div class="pin-item">
            <button class="pin-main" onclick={() => focus(pin)}>
              <strong>{pin.name}</strong>
              {#if pin.note}<span>{pin.note}</span>{/if}
              <small>{new Date(pin.createdAt).toLocaleDateString('id-ID')}</small>
            </button>
            <button class="pin-del" onclick={() => deletePin(pin.id)} aria-label="Delete">×</button>
          </div>
        {/each}
      {/if}
    </div>
  </aside>

  <main class="map-container">
    <button class="toggle-btn" onclick={() => (sidebarOpen = !sidebarOpen)} aria-label="Toggle sidebar">☰</button>
    <div id="map" bind:this={mapEl}></div>
  </main>
</div>

{#if modalOpen}
  <div class="pin-modal">
    <form class="pin-dialog" onsubmit={savePin}>
      <h3>New Pin</h3>
      <label>Name<input bind:value={draft.name} required /></label>
      <label>Note<textarea rows="3" bind:value={draft.note}></textarea></label>
      <p class="coords">{draft.lat.toFixed(5)}, {draft.lng.toFixed(5)}</p>
      <div class="pin-actions">
        <button type="button" onclick={() => { modalOpen = false; if (tempMarker) { tempMarker.remove(); tempMarker = null; } }}>Cancel</button>
        <button type="submit" class="primary">Save</button>
      </div>
    </form>
  </div>
{/if}

<style>
  .mp-app { position: fixed; inset: 0; display: flex; background: #f5f5f5; }
  .sidebar { width: 300px; background: #fff; border-right: 1px solid #e0e0e0; display: flex; flex-direction: column; overflow: hidden; }
  .sidebar.collapsed { display: none; }
  .sidebar-header { display: flex; justify-content: space-between; align-items: center; padding: 14px; border-bottom: 1px solid #eee; }
  .sidebar-header h2 { font-size: 15px; margin: 0; }
  .clear-btn { border: none; background: #f3e5ea; color: #a8738b; border-radius: 10px; padding: 6px 10px; cursor: pointer; font-size: 12px; }
  .pins-list { overflow-y: auto; flex: 1; padding: 8px; }
  .pin-item { display: flex; align-items: stretch; gap: 4px; margin-bottom: 6px; }
  .pin-main { flex: 1; text-align: left; background: #faf7f8; border: 1px solid #f0e4e8; border-radius: 10px; padding: 8px 10px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: #4a4a4a; }
  .pin-main small { color: #a8738b; font-size: 11px; }
  .pin-del { border: none; background: transparent; color: #c9a0ae; font-size: 18px; cursor: pointer; padding: 0 6px; }
  .no-pins { padding: 24px 12px; text-align: center; color: #9a8b90; font-size: 13px; }
  .map-container { flex: 1; position: relative; }
  #map { position: absolute; inset: 0; }
  .toggle-btn { position: absolute; top: 12px; left: 12px; z-index: 500; background: #fff; border: 1px solid #ddd; border-radius: 10px; padding: 6px 10px; cursor: pointer; }
  .pin-modal { position: fixed; inset: 0; background: rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; z-index: 1000; }
  .pin-dialog { background: #fff; border-radius: 14px; padding: 20px; width: min(360px, 90vw); display: flex; flex-direction: column; gap: 10px; }
  .pin-dialog h3 { margin: 0; font-size: 17px; }
  .pin-dialog label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #7d5f6b; }
  .pin-dialog input, .pin-dialog textarea { border: 1px solid #e4d6db; border-radius: 8px; padding: 8px; font: inherit; }
  .coords { font-size: 11px; color: #9a8b90; margin: 0; }
  .pin-actions { display: flex; justify-content: flex-end; gap: 8px; }
  .pin-actions button { border: 1px solid #e4d6db; background: #fff; border-radius: 8px; padding: 8px 14px; cursor: pointer; }
  .pin-actions .primary { background: #a8738b; color: #fff; border-color: #a8738b; }
  .back-home { position: fixed; top: 10px; right: 14px; z-index: 3000; background: rgba(255,255,255,0.94); color: #a8738b; border: 1px solid rgba(185,139,160,0.35); border-radius: 999px; padding: 6px 14px; font-size: 12px; text-decoration: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  .back-home:hover { background: #fff; }
</style>
