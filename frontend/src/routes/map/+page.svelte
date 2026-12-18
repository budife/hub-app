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
  let sidebarOpen = $state(true);
  let showPosts = $state(true);
  let showReviewForm = $state(false);
  let editingPin: Pin | null = $state(null);
  let mapEl: HTMLDivElement;
  let map: any = null;
  let markers: Record<string, any> = {};
  let tempMarker: any = null;
  let L: any = null;

  let reviewDraft = $state({
    placeName: '',
    rating: 5,
    reviewText: '',
    visitDate: '',
    photos: [] as File[],
  });

  const PINS_STORE = 'mapPins';
  const REVIEWS_STORE = 'mapReviews';

  function persistPins() {
    localStorage.setItem(PINS_STORE, JSON.stringify(pins));
  }

  function persistReviews() {
    localStorage.setItem(REVIEWS_STORE, JSON.stringify(reviews));
  }

  function loadData() {
    try {
      const rawPins = localStorage.getItem(PINS_STORE);
      if (rawPins) pins = JSON.parse(rawPins);
    } catch { pins = []; }
    try {
      const rawReviews = localStorage.getItem(REVIEWS_STORE);
      if (rawReviews) reviews = JSON.parse(rawReviews);
    } catch { reviews = []; }
  }

  function addMarker(pin: Pin) {
    const m = L.marker([pin.lat, pin.lng]).addTo(map);
    const pinReviews = reviews.filter(r => r.pinId === pin.id);
    const avgRating = pinReviews.length > 0
      ? pinReviews.reduce((sum, r) => sum + r.rating, 0) / pinReviews.length
      : 0;
    const popupContent = `
      <b>${pin.name.replace(/</g, '<')}</b>
      ${pin.note ? '<br>' + pin.note.replace(/</g, '<') : ''}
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

  async function loadPosts() {
    try {
      const res = await fetch('/api/feed?limit=200', { credentials: 'include' });
      if (!res.ok) return;
      const json: any = await res.json();
      const list = json.posts ?? json.data ?? [];
      posts = (Array.isArray(list) ? list : []).filter(
        (p: any) => p.placeLat != null && p.placeLng != null
      );
      clearPostMarkers();
      if (showPosts) posts.forEach(addPostMarker);
    } catch (e) {
      console.error('failed to load feed posts for map', e);
    }
  }

  function togglePosts(show: boolean) {
    showPosts = show;
    clearPostMarkers();
    if (show) posts.forEach(addPostMarker);
  }

  onMount(async () => {
    L = (await import('leaflet')).default;

    loadData();

    map = L.map(mapEl).setView([-6.2, 106.816], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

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

  async function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function saveReview() {
    if (!reviewDraft.placeName.trim() || !reviewDraft.reviewText.trim()) {
      alert('Nama tempat & review wajib diisi');
      return;
    }

    const photoB64 = await Promise.all(reviewDraft.photos.map(fileToBase64));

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
      pins = [...pins, pin];
      addMarker(pin);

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
      reviews = [...reviews, review];
    }

    persistPins();
    persistReviews();
    closeReviewForm();
  }

  function deletePin(id: string) {
    reviews = reviews.filter(r => r.pinId !== id);
    removeMarker(id);
    pins = pins.filter(p => p.id !== id);
    persistPins();
    persistReviews();
  }

  function clearAll() {
    if (!confirm('Hapus semua pin & review?')) return;
    Object.keys(markers).forEach(removeMarker);
    pins = [];
    reviews = [];
    persistPins();
    persistReviews();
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
</script>

<svelte:head>
  <title>Journey Map - Hub App</title>
</svelte:head>

<div class="mp-app">
  <aside class="sidebar" class:collapsed={!sidebarOpen} class:with-form={showReviewForm}>
    {#if showReviewForm}
      <div class="review-form-panel">
        <div class="form-header">
          <h3>{editingPin ? 'Review untuk ' + editingPin.name : 'Pin Baru + Review'}</h3>
          <button class="close-btn" onclick={closeReviewForm} aria-label="Close">×</button>
        </div>

        <div class="field">
          <label for="placeName">Nama Tempat <span>*</span></label>
          <input
            id="placeName"
            type="text"
            bind:value={reviewDraft.placeName}
            placeholder="Contoh: Warung Makan Bu Siti, Mall Kelapa Gading"
            required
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

        <div class="form-actions">
          <button class="secondary" onclick={closeReviewForm}>Batal</button>
          <button class="primary" onclick={saveReview}>Simpan</button>
        </div>
      </div>
    {:else}
      <div class="sidebar-content">
        <div class="sidebar-header">
          <h2>Saved Pins</h2>
          <label class="map-toggle">
            <input type="checkbox" checked={showPosts} onchange={(e) => togglePosts(e.currentTarget.checked)} />
            Posts with location
          </label>
          <button class="clear-btn" onclick={clearAll}>Clear All</button>
        </div>
        <div class="pins-list">
          {#if pins.length === 0}
            <div class="no-pins">
              <p>No pins yet. Click on the map to add pins with review!</p>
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
                            <button class="pin-review" onclick={() => openReviewForPin(pin)} aria-label="Add Review">★</button>
                            <button class="pin-del" onclick={() => deletePin(pin.id)} aria-label="Delete">×</button>
                          </div>
                        {/each}
          {/if}
        </div>
      </div>
    {/if}
  </aside>

  <main class="map-container">
    <button class="toggle-btn" onclick={() => (sidebarOpen = !sidebarOpen)} aria-label="Toggle sidebar">☰</button>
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
    width: 300px;
    background: var(--surface);
    border-right: 1px solid var(--border);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex-shrink: 0;
    transition: width 0.3s ease;
  }
  .sidebar.collapsed {
    display: none;
  }
  .sidebar.with-form {
    width: 420px;
  }
  .sidebar-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 16px;
    border-bottom: 1px solid var(--border);
  }
  .sidebar-header h2 {
    font-size: 15px;
    font-weight: 700;
    color: var(--accent);
    margin: 0;
  }
  .map-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    cursor: pointer;
  }
  .map-toggle input {
    accent-color: var(--accent);
  }
  .clear-btn {
    border: 1px solid var(--border);
    background: var(--surface-solid);
    color: var(--accent);
    border-radius: 8px;
    padding: 5px 10px;
    cursor: pointer;
    font-size: 12px;
    font-weight: 500;
    transition: background 0.15s;
  }
  .clear-btn:hover {
    background: var(--accent-bg-strong);
  }
  .pins-list {
    overflow-y: auto;
    flex: 1;
    padding: 10px;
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
    background: var(--surface-solid);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
    color: var(--text);
    transition: border-color 0.15s, transform 0.1s;
  }
  .pin-main:hover {
    border-color: var(--border-strong);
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
  .no-pins {
    text-align: center;
    padding: 20px;
    color: var(--text-muted);
    font-size: 13px;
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
    top: 12px;
    left: 12px;
    z-index: 1000;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--surface);
    border: 1px solid var(--border);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    cursor: pointer;
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  }
  .toggle-btn:hover {
    background: var(--surface-solid);
  }

  /* Review Form Panel */
  .review-form-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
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