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
  .mp-app { display: flex; flex: 1; height: 100%; position: relative; background: var(--bg); }
  .sidebar { width: 300px; background: var(--surface); border-right: 1px solid var(--border); backdrop-filter: blur(var(--frost)); -webkit-backdrop-filter: blur(var(--frost)); display: flex; flex-direction: column; overflow: hidden; flex-shrink: 0; }
  .sidebar.collapsed { display: none; }
  .sidebar-header { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--border); }
  .sidebar-header h2 { font-size: 15px; font-weight: 700; color: var(--accent); margin: 0; }
  .clear-btn { border: 1px solid var(--border); background: var(--surface-solid); color: var(--accent); border-radius: 8px; padding: 5px 10px; cursor: pointer; font-size: 12px; font-weight: 500; transition: background 0.15s; }
  .clear-btn:hover { background: rgba(201, 160, 174, 0.15); }
  .pins-list { overflow-y: auto; flex: 1; padding: 10px; }
  .pin-item { display: flex; align-items: stretch; gap: 6px; margin-bottom: 8px; }
  .pin-main { flex: 1; text-align: left; background: var(--surface-solid); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; cursor: pointer; display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: var(--text); transition: border-color 0.15s, transform 0.1s; }
  .pin-main:hover { border-color: var(--border-strong); transform: translateY(-1px); }
  .pin-main strong { color: var(--accent); font-weight: 600; }
  .pin-main span { color: var(--text-muted); font-size: 12px; }
  .pin-del { border: none; background: transparent; color: var(--text-muted); font-size: 18px; cursor: pointer; padding: 0 6px; transition: color 0.15s; }
  .pin-del:hover { color: var(--accent); }
  .no-pins { padding: 32px 16px; text-align: center; color: var(--text-muted); font-size: 13px; }
  .map-container { flex: 1; position: relative; }
  #map { position: absolute; inset: 0; }
  .toggle-btn { position: absolute; top: 12px; left: 12px; z-index: 500; background: var(--surface-solid); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; cursor: pointer; box-shadow: 0 2px 8px rgba(201, 24, 74, 0.08); }
  .pin-modal { position: fixed; inset: 0; background: rgba(0,0,0,0.35); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 1000; }
  .pin-dialog { background: var(--surface-solid); border: 1px solid var(--border); border-radius: 18px; padding: 22px; width: min(380px, 90vw); display: flex; flex-direction: column; gap: 12px; box-shadow: 0 16px 40px rgba(201, 24, 74, 0.16); }
  .pin-dialog h3 { margin: 0; font-size: 1.15rem; font-weight: 700; color: var(--accent); }
  .pin-dialog label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--text-muted); font-weight: 500; }
  .pin-dialog input, .pin-dialog textarea { border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font: inherit; background: var(--bg); color: var(--text); }
  .pin-dialog input:focus, .pin-dialog textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(201, 24, 74, 0.12); }
  .coords { font-size: 11px; color: var(--text-muted); margin: 0; font-family: monospace; }
  .pin-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
  .pin-actions button { border: 1px solid var(--border); background: var(--surface); border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: 13px; font-weight: 500; color: var(--text); }
  .pin-actions .primary { background: var(--accent); color: #fff; border-color: var(--accent); font-weight: 600; }
  .pin-actions .primary:hover { background: #b01440; }
</style>
