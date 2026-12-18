<script lang="ts">
  import { onMount, onDestroy } from 'svelte';

  type Pin = {
    id: string;
    lat: number;
    lng: number;
    name: string;
    note?: string;
    createdAt: string;
  };

  type Review = {
    id: string;
    pinId: string;
    placeName: string;
    rating: number;
    reviewText: string;
    visitDate: string;
    photos: string[];
    createdAt: string;
  };

  type PostPin = {
    id: string;
    userName: string;
    content: string;
    createdAt: string;
    placeMention?: string | null;
    placeLat: number;
    placeLng: number;
    photos?: string[];
  };

  let pins = $state<Pin[]>([]);
  let reviews = $state<Review[]>([]);
  let posts = $state<PostPin[]>([]);
  let postsOffset = 0;
  let postsLoading = $state(false);
  let postsHasMore = $state(false);
  let sidebarOpen = $state(false);
  let showPosts = $state(true);
  let showReviewForm = $state(false);
  let editingPin: Pin | null = $state(null);
  let mapEl: HTMLDivElement;
  let map: any = null;
  let markers: Record<string, any> = {};
  let tempMarker: any = null;
  let L: any = null;
  let isMobile = $state(false);

  let reviewDraft = $state({
    placeName: '',
    rating: 5,
    reviewText: '',
    visitDate: '',
    photos: [] as File[],
  });

  const PINS_STORE = 'mapPins';
  const REVIEWS_STORE = 'mapReviews';
  const MAP_STATE_URL = '/api/map/state';

  function isQuotaError(err: unknown): boolean {
    return err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
  }

  async function syncToServer(nextPins: Pin[], nextReviews: Review[]): Promise<boolean> {
    try {
      const res = await fetch(MAP_STATE_URL, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pins: nextPins, reviews: nextReviews }),
      });
      if (!res.ok) {
        const err: any = await res.json().catch(() => null);
        throw new Error(err?.error?.message || 'Save failed');
      }
    } catch (err) {
      console.error('[map] sync to server failed', err);
      return false;
    }
    // Only cache locally after the server accepted the data.
    try {
      localStorage.setItem(PINS_STORE, JSON.stringify(nextPins));
      localStorage.setItem(REVIEWS_STORE, JSON.stringify(nextReviews));
    } catch (err) {
      if (isQuotaError(err)) {
        alert('Penyimpanan penuh. Hapus beberapa pin/foto dulu, lalu coba lagi.');
      }
    }
    return true;
  }

  async function loadData() {
    let server: any = null;
    let hasServer = false;
    try {
      const res = await fetch(MAP_STATE_URL, { credentials: 'include' });
      if (res.ok) {
        server = await res.json();
        hasServer = server && server.updatedAt != null;
      }
    } catch { /* fall back to local cache */ }

    if (hasServer) {
      pins = server.pins ?? [];
      reviews = server.reviews ?? [];
      try {
        localStorage.setItem(PINS_STORE, JSON.stringify(pins));
        localStorage.setItem(REVIEWS_STORE, JSON.stringify(reviews));
      } catch { /* cache only */ }
      return;
    }

    try {
      const rawPins = localStorage.getItem(PINS_STORE);
      if (rawPins) pins = JSON.parse(rawPins);
    } catch { pins = []; }
    try {
      const rawReviews = localStorage.getItem(REVIEWS_STORE);
      if (rawReviews) reviews = JSON.parse(rawReviews);
    } catch { reviews = []; }

    // One-time migration: no server row yet but local cache has data.
    if ((pins.length > 0 || reviews.length > 0) && !hasServer) {
      await syncToServer(pins, reviews);
    }
  }

  function addMarker(pin: Pin) {
    const icon = L.divIcon({
      className: '',
      html: '<span style="width:16px;height:16px;border-radius:50%;background:#16a34a;border:3px solid #fff;box-shadow:0 0 0 2px rgba(22,163,74,.35);display:block"></span>',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const m = L.marker([pin.lat, pin.lng], { icon }).addTo(map);
    const pinReviews = reviews.filter(r => r.pinId === pin.id);
    const avgRating = pinReviews.length > 0
      ? pinReviews.reduce((sum, r) => sum + r.rating, 0) / pinReviews.length
      : 0;
    const popupContent = `
      <b>${esc(pin.name)}</b>
      ${pin.note ? '<br>' + esc(pin.note) : ''}
      <br><small>${new Date(pin.createdAt).toLocaleDateString('id-ID')}</small>
      ${pinReviews.length > 0 ? `<br><span style="color:#FFB800">★ ${avgRating.toFixed(1)} (${pinReviews.length} review)</span>` : ''}
    `;
    m.bindPopup(popupContent);
    markers[pin.id] = m;
  }

  function removeMarker(id: string) {
    if (markers[id]) {
      markers[id].remove();
      delete markers[id];
    }
  }

  function esc(s: string) {
    return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  let postMarkers: Record<string, any> = {};

  function addPostMarker(post: PostPin) {
    if (!L) return;
    const icon = L.divIcon({
      className: '',
      html: '<span style="width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px rgba(37,99,235,.35);display:block"></span>',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const m = L.marker([post.placeLat, post.placeLng], { icon }).addTo(map);
    const content = `
      <div style="max-width:220px">
        <b>${esc(post.userName)}</b><br>
        <small>${new Date(post.createdAt).toLocaleDateString('id-ID')}</small><br>
        ${post.placeMention ? `<span style="color:#2563eb">${esc(post.placeMention)}</span><br>` : ''}
        ${esc(post.content.slice(0, 220))}${post.content.length > 220 ? '…' : ''}<br>
        ${post.photos?.[0] ? `<img src="${post.photos[0]}" alt="" style="max-width:200px;border-radius:6px"><br>` : ''}
        <a href="/post/${post.id}">Buka post</a>
      </div>
    `;
    m.bindPopup(content);
    postMarkers[post.id] = m;
  }

  function clearPostMarkers() {
    Object.values(postMarkers).forEach((m) => m.remove());
    postMarkers = {};
  }

  async function loadPosts(append = false) {
    if (postsLoading) return;
    postsLoading = true;
    try {
      const res = await fetch(`/api/feed?limit=100&offset=${postsOffset}`, { credentials: 'include' });
      if (!res.ok) return;
      const json: any = await res.json();
      const list = json.posts ?? json.data ?? [];
      const loaded = (Array.isArray(list) ? list : []).filter(
        (p: any) => p.placeLat != null && p.placeLng != null
      );
      posts = append ? [...posts, ...loaded] : loaded;
      const returned = Array.isArray(list) ? list.length : 0;
      postsOffset += returned;
      postsHasMore = returned > 0 && postsOffset < (json.pagination?.count ?? Infinity);
      clearPostMarkers();
      if (showPosts) posts.forEach(addPostMarker);
    } catch (e) {
      console.error('failed to load feed posts for map', e);
    } finally {
      postsLoading = false;
    }
  }

  function togglePosts(show: boolean) {
    showPosts = show;
    clearPostMarkers();
    if (show) posts.forEach(addPostMarker);
  }

  onMount(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    isMobile = mq.matches;
    if (!isMobile) sidebarOpen = true;
    const onMq = (e: MediaQueryListEvent) => {
      isMobile = e.matches;
      if (!isMobile) sidebarOpen = true;
    };
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  });

  onMount(async () => {
    L = (await import('leaflet')).default;

    await loadData();

    map = L.map(mapEl).setView([-6.2, 106.816], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    pins.forEach(addMarker);

    loadPosts();

    map.on('click', (e: any) => {
      editingPin = null;
      reviewDraft = {
        placeName: '',
        rating: 5,
        reviewText: '',
        visitDate: new Date().toISOString().split('T')[0],
        photos: [],
      };
      if (tempMarker) tempMarker.remove();
      tempMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(map);
      showReviewForm = true;
      sidebarOpen = true;
    });

    $effect(() => {
      sidebarOpen;
      if (map) map.invalidateSize();
    });
  });

  onDestroy(() => {
    if (map) map.remove();
  });

  function openReviewForPin(pin: Pin) {
    editingPin = pin;
    reviewDraft = {
      placeName: pin.name,
      rating: 5,
      reviewText: '',
      visitDate: new Date().toISOString().split('T')[0],
      photos: [],
    };
    showReviewForm = true;
    sidebarOpen = true;
  }

  function closeReviewForm() {
    showReviewForm = false;
    editingPin = null;
    reviewDraft = {
      placeName: '',
      rating: 5,
      reviewText: '',
      visitDate: '',
      photos: [],
    };
    if (tempMarker) {
      tempMarker.remove();
      tempMarker = null;
    }
  }

  function handlePhotos(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) {
      reviewDraft.photos = [...reviewDraft.photos, ...Array.from(input.files)].slice(0, 10);
    }
  }

  async function compressImage(file: File, maxW = 1280, quality = 0.7): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const ratio = Math.min(maxW / img.width, maxW / img.height, 1);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas not supported'));
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Compress failed'))),
          file.type || 'image/jpeg',
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Image load failed'));
      };
      img.src = url;
    });
  }

  async function saveReview() {
    if (!reviewDraft.placeName.trim() || !reviewDraft.reviewText.trim()) {
      alert('Nama tempat & review wajib diisi');
      return;
    }

    const photoB64 = await Promise.all(
      reviewDraft.photos.map(async (file) => {
        const blob = await compressImage(file);
        const buf = await blob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        return 'data:' + (blob.type || 'image/jpeg') + ';base64,' + btoa(binary);
      })
    );

    let ok: boolean;
    if (editingPin) {
      const review: Review = {
        id: crypto.randomUUID(),
        pinId: editingPin.id,
        placeName: reviewDraft.placeName.trim(),
        rating: reviewDraft.rating,
        reviewText: reviewDraft.reviewText.trim(),
        visitDate: reviewDraft.visitDate,
        photos: photoB64,
        createdAt: new Date().toISOString(),
      };
      ok = await syncToServer(pins, [...reviews, review]);
      if (!ok) {
        alert('Gagal menyimpan ke server. Coba lagi.');
        return;
      }
      reviews = [...reviews, review];
    } else {
      const pin: Pin = {
        id: crypto.randomUUID(),
        lat: (tempMarker as any).getLatLng().lat,
        lng: (tempMarker as any).getLatLng().lng,
        name: reviewDraft.placeName.trim(),
        note: reviewDraft.reviewText.trim(),
        createdAt: new Date().toISOString(),
      };
      const review: Review = {
        id: crypto.randomUUID(),
        pinId: pin.id,
        placeName: reviewDraft.placeName.trim(),
        rating: reviewDraft.rating,
        reviewText: reviewDraft.reviewText.trim(),
        visitDate: reviewDraft.visitDate,
        photos: photoB64,
        createdAt: new Date().toISOString(),
      };
      ok = await syncToServer([...pins, pin], [...reviews, review]);
      if (!ok) {
        alert('Gagal menyimpan ke server. Coba lagi.');
        return;
      }
      pins = [...pins, pin];
      reviews = [...reviews, review];
      addMarker(pin);
    }
    closeReviewForm();
  }

  async function deletePin(id: string) {
    if (!confirm('Hapus pin ini? Review ikut terhapus.')) return;
    const nextPins = pins.filter(p => p.id !== id);
    const nextReviews = reviews.filter(r => r.pinId !== id);
    const ok = await syncToServer(nextPins, nextReviews);
    if (!ok) {
      alert('Gagal menghapus di server. Coba lagi.');
      return;
    }
    pins = nextPins;
    reviews = nextReviews;
    removeMarker(id);
  }

  async function clearAll() {
    if (!confirm('Hapus semua pin & review?')) return;
    const ok = await syncToServer([], []);
    if (!ok) {
      alert('Gagal menghapus di server. Coba lagi.');
      return;
    }
    pins = [];
    reviews = [];
    Object.keys(markers).forEach(removeMarker);
  }

  function focus(pin: Pin) {
    map.setView([pin.lat, pin.lng], 16);
    markers[pin.id]?.openPopup();
  }

  function getReviewsForPin(pinId: string) {
    return reviews.filter(r => r.pinId === pinId);
  }

  function formatDate(d: string) {
    return new Date(d).toLocaleDateString('id-ID');
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      alert('Browser tidak mendukung geolocation');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (tempMarker) tempMarker.remove();
        tempMarker = L.marker([latitude, longitude]).addTo(map);
        map.setView([latitude, longitude], 16);
        editingPin = null;
        reviewDraft = {
          placeName: '',
          rating: 5,
          reviewText: '',
          visitDate: new Date().toISOString().split('T')[0],
          photos: [],
        };
        showReviewForm = true;
        sidebarOpen = true;
      },
      (err) => {
        alert('Gagal dapatkan lokasi: ' + err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
</script>

<svelte:head>
  <title>Journey Map - Hub App</title>
</svelte:head>

<div class="mp-app">
  {#if sidebarOpen && isMobile}
    <div class="scrim" onclick={() => (sidebarOpen = false)} aria-label="Tutup panel"></div>
  {/if}

  <aside class="sidebar" class:collapsed={!sidebarOpen} class:with-form={showReviewForm}>
    <div class="sidebar-head">
      <div class="brand">
        <div class="brand-mark">🗺️</div>
        <div class="brand-text">
          <h2>Journey</h2>
          <p>Pin &amp; review tempat</p>
        </div>
        <button class="icon-btn collapse-btn" onclick={() => (sidebarOpen = false)} aria-label="Tutup panel">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
        </button>
      </div>

      {#if !showReviewForm}
        <div class="toolbar">
          <label class="switch">
            <input type="checkbox" checked={showPosts} onchange={(e) => togglePosts(e.currentTarget.checked)} />
            <span class="track" aria-hidden="true"><span class="thumb"></span></span>
            <span class="switch-label">Posts with location</span>
          </label>
          <button class="ghost-btn" onclick={clearAll}>Hapus pin lokal</button>
          <button class="ghost-btn gps-btn" onclick={useMyLocation} title="Pakai lokasi saya">📍</button>
        </div>
      {/if}
    </div>

    {#if showReviewForm}
      <div class="review-form-panel">
        <div class="form-header">
          <h3>{editingPin ? 'Review untuk ' + editingPin.name : 'Pin Baru + Review'}</h3>
          <button class="close-btn" onclick={closeReviewForm} aria-label="Close">×</button>
        </div>

        <div class="form-scroll">
          <div class="field">
            <label for="placeName">Nama Tempat <span>*</span></label>
          <input
            id="placeName"
            type="text"
            bind:value={reviewDraft.placeName}
            placeholder="Contoh: Warung Makan Bu Siti, Mall Kelapa Gading"
            required
            disabled={!!editingPin}
          />
        </div>

        <div class="field">
          <label>Rating <span>*</span></label>
          <div class="rating-input">
            {#each [1, 2, 3, 4, 5] as star}
              <button
                type="button"
                class:filled={reviewDraft.rating >= star}
                onclick={() => (reviewDraft.rating = star)}
                aria-label={`Rating ${star} bintang`}
              >
                ★
              </button>
            {/each}
            <span class="rating-value">{reviewDraft.rating}/5</span>
          </div>
        </div>

        <div class="field">
          <label for="visitDate">Tanggal Kunjungan</label>
          <input
            id="visitDate"
            type="date"
            bind:value={reviewDraft.visitDate}
            max={new Date().toISOString().split('T')[0]}
          />
        </div>

        <div class="field">
          <label for="reviewText">Review <span>*</span></label>
          <textarea
            id="reviewText"
            bind:value={reviewDraft.reviewText}
            rows={4}
            placeholder="Ceritakan pengalamanmu..."
            required
          ></textarea>
          <small class="char-count">{reviewDraft.reviewText.length} karakter</small>
        </div>

        <div class="field">
          <label>Foto (max 10)</label>
          <input type="file" id="photos" accept="image/*" multiple onchange={handlePhotos} />
          {#if reviewDraft.photos.length}
            <div class="photo-preview">
              {#each reviewDraft.photos as photo}
                <div class="preview-item">
                  <img src={URL.createObjectURL(photo)} alt="Preview" />
                  <button
                    type="button"
                    onclick={() => (reviewDraft.photos = reviewDraft.photos.filter((p) => p !== photo))}
                  >
                    ×
                  </button>
                </div>
              {/each}
            </div>
          {/if}
        </div>
        </div>

        <div class="form-actions">
          <button class="secondary" onclick={closeReviewForm}>Batal</button>
          <button class="primary" onclick={saveReview}>Simpan</button>
        </div>
      </div>
    {:else}
      <div class="sidebar-content">
        <div class="pins-list">
          {#if pins.length === 0}
            <div class="empty">
              <div class="empty-icon">+</div>
              <h3>Belum ada pin</h3>
              <p>Klik di peta untuk memasang pin &amp; review.</p>
              <p class="hint">Pin tersimpan otomatis di perangkat ini.</p>
            </div>
          {:else}
            {#each pins as pin}
              <div class="pin-item">
                <button class="pin-main" onclick={() => focus(pin)}>
                  <strong>{pin.name}</strong>
                  {#if pin.note}
                    <span>{pin.note.length > 50 ? pin.note.slice(0, 50) + '...' : pin.note}</span>
                  {/if}
                  <small>{formatDate(pin.createdAt)}</small>
                  {#if getReviewsForPin(pin.id).length > 0}
                    <span class="review-count">★ {getReviewsForPin(pin.id).length} review</span>
                  {/if}
                </button>
                <button class="pin-review" onclick={() => openReviewForPin(pin)} aria-label="Tambah review">★</button>
                <button class="pin-del" onclick={() => deletePin(pin.id)} aria-label="Hapus pin">×</button>
              </div>
            {/each}
          {/if}
        </div>
        <div class="sidebar-foot">
          <span class="count">{pins.length} pin</span>
          {#if postsHasMore && postsLoading === false}
            <button class="ghost-btn load-more" onclick={() => loadPosts(true)}>Muat postingan lebih lanjut</button>
          {:else if postsLoading}
            <button class="ghost-btn load-more" disabled>Memuat…</button>
          {/if}
        </div>
      </div>
    {/if}
  </aside>

  <main class="map-container">
    {#if !sidebarOpen}
      <button class="toggle-btn" onclick={() => (sidebarOpen = true)} aria-label="Buka panel">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        <span>Journey</span>
      </button>
    {/if}
    <div id="map" bind:this={mapEl}></div>
  </main>
</div>

<style>
  .mp-app {
    display: flex;
    flex: 1;
    height: 100%;
    position: relative;
    background: var(--bg);
  }
  .sidebar {
    width: 340px;
    background: rgba(255, 255, 255, 0.92);
    border-right: 1px solid var(--border);
    box-shadow: 8px 0 32px rgba(15, 23, 42, 0.06);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex-shrink: 0;
    transition: width 0.25s ease;
  }
  .sidebar.collapsed {
    display: none;
  }
  .sidebar.with-form {
    width: 460px;
  }
  .sidebar-head {
    padding: 16px;
    border-bottom: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.65);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .brand-mark {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    background: var(--accent-bg);
    display: grid;
    place-items: center;
    font-size: 18px;
    flex-shrink: 0;
  }
  .brand-text {
    min-width: 0;
  }
  .brand-text h2 {
    font-size: 16px;
    margin: 0;
    color: var(--text);
    line-height: 1.2;
  }
  .brand-text p {
    margin: 1px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }
  .icon-btn {
    margin-left: auto;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text-muted);
    border-radius: 8px;
    cursor: pointer;
    flex-shrink: 0;
  }
  .icon-btn:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 12px;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text);
    cursor: pointer;
    user-select: none;
  }
  .switch input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
  }
  .track {
    width: 34px;
    height: 19px;
    border-radius: 999px;
    background: var(--border);
    position: relative;
    transition: background 0.15s;
    flex-shrink: 0;
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  }
  .switch input:checked + .track {
    background: var(--accent);
  }
  .switch input:checked + .track .thumb {
    transform: translateX(15px);
  }
  .switch input:focus-visible + .track {
    box-shadow: 0 0 0 3px var(--accent-glow);
  }
  .switch-label {
    white-space: nowrap;
  }
  .ghost-btn {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text-muted);
    border-radius: 8px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }
  .ghost-btn:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .ghost-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .gps-btn {
    font-size: 16px;
    padding: 5px 8px;
  }
  .load-more {
    width: 100%;
    margin-top: 8px;
  }
  .sidebar-content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .pins-list {
    overflow-y: auto;
    flex: 1;
    padding: 12px;
    min-height: 0;
  }
  .pin-item {
    display: flex;
    align-items: stretch;
    gap: 6px;
    margin-bottom: 8px;
  }
  .pin-main {
    flex: 1;
    text-align: left;
    background: rgba(255, 255, 255, 0.8);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 10px 12px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
    color: var(--text);
    transition: border-color 0.15s, background 0.15s, transform 0.1s;
  }
  .pin-main:hover {
    border-color: var(--border-strong);
    background: rgba(255, 255, 255, 1);
    transform: translateY(-1px);
  }
  .pin-main strong {
    color: var(--accent);
    font-size: 13px;
  }
  .pin-main span {
    color: var(--text-muted);
    font-size: 12px;
  }
  .pin-main small {
    color: var(--text-muted);
    font-size: 11px;
  }
  .review-count {
    color: #FFB800;
    font-size: 11px;
    font-weight: 600;
  }
  .pin-review {
    width: 32px;
    border: 1px solid var(--border);
    background: var(--surface-solid);
    color: #FFB800;
    border-radius: 8px;
    cursor: pointer;
    font-size: 16px;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.15s, color 0.15s;
  }
  .pin-review:hover {
    background: rgba(255, 184, 0, 0.15);
  }
  .pin-del {
    width: 32px;
    border: 1px solid var(--border);
    background: var(--surface-solid);
    color: var(--text-muted);
    border-radius: 8px;
    cursor: pointer;
    font-size: 16px;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.15s, color 0.15s;
  }
  .pin-del:hover {
    background: rgba(220, 53, 69, 0.15);
    color: #dc3545;
  }
  .empty {
    text-align: center;
    padding: 28px 20px;
    color: var(--text-muted);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .empty-icon {
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: var(--accent-bg);
    color: var(--accent);
    font-size: 22px;
    line-height: 44px;
    text-align: center;
    margin-bottom: 4px;
  }
  .empty h3 {
    margin: 0;
    font-size: 14px;
    color: var(--text);
  }
  .empty p {
    margin: 0;
    max-width: 240px;
  }
  .empty .hint {
    font-size: 12px;
    opacity: 0.8;
  }
  .sidebar-foot {
    flex-shrink: 0;
    padding: 10px 16px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--text-muted);
    background: rgba(255, 255, 255, 0.7);
  }
  .count {
    font-weight: 600;
    color: var(--text);
  }
  .map-container {
    flex: 1;
    position: relative;
  }
  #map {
    width: 100%;
    height: 100%;
  }
  .toggle-btn {
    position: absolute;
    top: 14px;
    left: 14px;
    z-index: 1000;
    height: 42px;
    padding: 0 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid var(--border);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.12);
  }
  .toggle-btn:hover {
    background: var(--surface-solid);
  }
  .scrim {
    display: none;
  }
  @media (max-width: 768px) {
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.35);
      z-index: 40;
    }
    .sidebar {
      position: fixed;
      top: 0;
      bottom: 0;
      left: 0;
      width: min(340px, 88vw);
      z-index: 50;
      box-shadow: 0 0 40px rgba(15, 23, 42, 0.25);
    }
    .sidebar.with-form {
      width: min(460px, 92vw);
    }
    .toggle-btn {
      top: 12px;
      left: 12px;
    }
  }

  /* Review Form Panel */
  .review-form-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    padding: 0;
  }
  .form-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 1rem;
  }
  .form-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--border);
  }
  .form-header h3 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--accent);
  }
  .close-btn {
    background: none;
    border: none;
    font-size: 1.5rem;
    color: var(--text-muted);
    cursor: pointer;
    padding: 0;
    line-height: 1;
  }
  .close-btn:hover {
    color: var(--accent);
  }
  .field {
    margin-bottom: 1rem;
  }
  .field label {
    display: block;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text);
    margin-bottom: 0.4rem;
  }
  .field label span {
    color: var(--accent);
  }
  .field input[type="text"],
  .field input[type="date"],
  .field textarea {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.75rem;
    font: inherit;
    background: var(--bg);
    color: var(--text);
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .field input:disabled,
  .field textarea:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
  .field input:focus,
  .field textarea:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-glow);
  }
  .field textarea {
    resize: vertical;
    min-height: 80px;
    line-height: 1.5;
  }
  .char-count {
    display: block;
    font-size: 0.7rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
    text-align: right;
  }
  .rating-input {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .rating-input button {
    background: none;
    border: none;
    font-size: 1.5rem;
    color: var(--border);
    cursor: pointer;
    transition: color 0.15s, transform 0.1s;
    padding: 0.1rem 0;
  }
  .rating-input button:hover {
    transform: scale(1.15);
  }
  .rating-input button.filled {
    color: #FFB800;
  }
  .rating-value {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--accent);
    margin-left: 0.4rem;
  }
  .photo-preview {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-top: 0.5rem;
  }
  .preview-item {
    position: relative;
    width: 60px;
    height: 60px;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--border);
  }
  .preview-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .preview-item button {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    border: none;
    cursor: pointer;
    font-size: 12px;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .preview-item button:hover {
    background: var(--accent);
  }
  .form-actions {
    display: flex;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }
  .form-actions button {
    flex: 1;
    border: none;
    border-radius: 10px;
    padding: 0.75rem;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, transform 0.1s;
  }
  .form-actions .primary {
    background: var(--accent);
    color: #fff;
  }
  .form-actions .primary:hover {
    background: #b01440;
    transform: translateY(-1px);
  }
  .form-actions .secondary {
    background: var(--surface-solid);
    color: var(--text);
    border: 1px solid var(--border);
  }
  .form-actions .secondary:hover {
    background: var(--border);
  }
</style>