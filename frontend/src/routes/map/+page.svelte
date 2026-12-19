<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { ensureAuth } from '../../lib/auth';
  import { api } from '../../lib/api';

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

  type FilterMode = 'all' | 'reviewed' | 'feed';

  const MAP_FILTERS: { key: FilterMode; label: string }[] = [
    { key: 'all', label: 'Semua' },
    { key: 'reviewed', label: 'Review' },
    { key: 'feed', label: 'Dari Feed' },
  ];

  let pins = $state<Pin[]>([]);
  let reviews = $state<Review[]>([]);
  let posts = $state<PostPin[]>([]);
  let loadedData = $state(false);
  let postsOffset = 0;
  let postsLoading = $state(false);
  let postsHasMore = $state(false);
  let sidebarOpen = $state(false);
  let showPosts = $state(true);
  let showReviewForm = $state(false);
  let editingPin: Pin | null = $state(null);
  let mapEl: HTMLDivElement;
  let markers: Record<string, any> = {};
  let tempMarker: any = null;
  let L: any = null;
  let map = $state<any>(null);
  let isMobile = $state(false);
  let ownerName = 'budd';
  let dragOver = $state(false);
  let filterMode = $state<FilterMode>('all');
  let searchQuery = $state('');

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
      await api(MAP_STATE_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pins: nextPins, reviews: nextReviews }),
      });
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
      server = await api(MAP_STATE_URL);
      hasServer = server && server.updatedAt != null;
    } catch (err) {
      // 401 already redirected by the global interceptor; other errors fall
      // back to the local cache instead of leaving the map empty.
      console.error('[map] load server state failed', err);
    }

    if (hasServer) {
      pins = server.pins ?? [];
      reviews = server.reviews ?? [];
      try {
        localStorage.setItem(PINS_STORE, JSON.stringify(pins));
        localStorage.setItem(REVIEWS_STORE, JSON.stringify(reviews));
      } catch { /* cache only */ }
    } else {
      try {
        const rawPins = localStorage.getItem(PINS_STORE);
        if (rawPins) pins = JSON.parse(rawPins);
      } catch { pins = []; }
      try {
        const rawReviews = localStorage.getItem(REVIEWS_STORE);
        if (rawReviews) reviews = JSON.parse(rawReviews);
      } catch { reviews = []; }
    }

    loadedData = true;
    renderMarkers();

    // One-time migration: no server row yet but local cache has data.
    if ((pins.length > 0 || reviews.length > 0) && !hasServer) {
      await syncToServer(pins, reviews);
    }
  }

  function teardropIconHTML(kind: 'review' | 'feed') {
    const color = kind === 'review' ? '#F59E0B' : '#2563EB';
    const icon = kind === 'review'
      ? '<path d="M17 10.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7 2.1-4.3z" fill="#fff"/>'
      : '<path d="M13.5 17.2a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4zm5.8-4.4h-1.4l-1.1-1.4h-4.6l-1.1 1.4H9.7a2.2 2.2 0 00-2.2 2.2v3.6a2.2 2.2 0 002.2 2.2h9.6a2.2 2.2 0 002.2-2.2v-3.6a2.2 2.2 0 00-2.2-2.2z" fill="#fff"/>';
    return `
      <svg class="teardrop" viewBox="0 0 34 42" width="34" height="42" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17 1.5C8.2 1.5 1 8.7 1 17.5 1 28.2 17 40.5 17 40.5S33 28.2 33 17.5C33 8.7 25.8 1.5 17 1.5z" fill="${color}" stroke="#fff" stroke-width="1.6"/>
        ${icon}
      </svg>
    `;
  }

  function teardropIcon(kind: 'review' | 'feed') {
    return L.divIcon({
      className: 'teardrop-marker',
      html: teardropIconHTML(kind),
      iconSize: [34, 42],
      iconAnchor: [17, 42],
      popupAnchor: [0, -40],
    });
  }

  function addMarker(pin: Pin) {
    const m = L.marker([pin.lat, pin.lng], { icon: teardropIcon('review') }).addTo(map);
    m.bindTooltip(pin.name, { direction: 'top', offset: [0, -44], className: 'teardrop-tooltip' });
    m.bindPopup(pinPopupHTML(pin));
    m.on('popupopen', () => {
      m.getElement()?.classList.add('active');
      const node = m.getPopup()?.getElement() as HTMLElement | null;
      node?.querySelector<HTMLElement>('[data-review-pin]')?.addEventListener('click', () => {
        m.closePopup();
        openReviewForPin(pin);
      });
    });
    m.on('popupclose', () => { m.getElement()?.classList.remove('active'); });
    markers[pin.id] = m;
  }

  function pinPopupHTML(pin: Pin): string {
    const review = latestReview(pin.id);
    const rating = pinRating(pin);
    const photo = review?.photos?.[0] ?? '';
    const date = pinVisitDate(pin);
    return `
      <div class="popup-card">
        ${photo
          ? `<div class="popup-photo"><img src="${photo}" alt="${esc(pin.name)}" /></div>`
          : `<div class="popup-photo popup-photo-empty">🗺️</div>`}
        <div class="popup-body">
          <div class="popup-head">
            <span class="popup-avatar">${esc(ownerInitials(ownerName))}</span>
            <div class="popup-head-text">
              <div class="popup-title">${esc(ownerName)}</div>
              <div class="popup-sub">${esc(formatDate(date))}</div>
            </div>
          </div>
          <div class="popup-meta">
            <span class="popup-badge">📍 ${esc(pin.name)}</span>
            ${rating ? `<span class="popup-stars">★ ${rating.avg.toFixed(1)} <small>(${rating.count} review)</small></span>` : ''}
          </div>
          <p class="popup-text">${esc(pinText(pin)) || 'Belum ada review.'}</p>
          <button class="popup-action" type="button" data-review-pin="${pin.id}">Tambah review</button>
        </div>
      </div>
    `;
  }

  function removeMarker(id: string) {
    if (markers[id]) {
      markers[id].remove();
      delete markers[id];
    }
  }

  function esc(s: string) {
    return (s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let postMarkers: Record<string, any> = {};

  function addPostMarker(post: PostPin) {
    if (!L) return;
    const m = L.marker([post.placeLat, post.placeLng], { icon: teardropIcon('feed') }).addTo(map);
    m.bindTooltip(post.userName, { direction: 'top', offset: [0, -44], className: 'teardrop-tooltip' });
    m.on('popupopen', () => { m.getElement()?.classList.add('active'); });
    m.on('popupclose', () => { m.getElement()?.classList.remove('active'); });
    const photo = post.photos?.[0] ?? '';
    const mention = post.placeMention ? post.placeMention.replace(/^@/, '') : '';
    m.bindPopup(`
      <div class="popup-card">
        ${photo
          ? `<div class="popup-photo"><img src="${photo}" alt="" /></div>`
          : `<div class="popup-photo popup-photo-empty">📷</div>`}
        <div class="popup-body">
          <div class="popup-head">
            <span class="popup-avatar">${esc(ownerInitials(post.userName))}</span>
            <div class="popup-head-text">
              <div class="popup-title">${esc(post.userName)}</div>
              <div class="popup-sub">${esc(formatDate(post.createdAt))}</div>
            </div>
          </div>
          <div class="popup-meta">
            ${mention ? `<span class="popup-badge">📍 @${esc(mention)}</span>` : ''}
          </div>
          <p class="popup-text">${esc(post.content) || 'Belum ada isi.'}</p>
          <a class="popup-action" href="/post/${post.id}">Buka post</a>
        </div>
      </div>
    `);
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
      const json: any = await api(`/api/feed?limit=100&offset=${postsOffset}`);
      const list = json.posts ?? json.data ?? [];
      const loaded = (Array.isArray(list) ? list : []).filter(
        (p: any) => p.placeLat != null && p.placeLng != null
      );
      posts = append ? [...posts, ...loaded] : loaded;
      const returned = Array.isArray(list) ? list.length : 0;
      postsOffset += returned;
      postsHasMore = returned > 0 && postsOffset < (json.pagination?.count ?? Infinity);
      renderMarkers();
    } catch (e) {
      console.error('failed to load feed posts for map', e);
    } finally {
      postsLoading = false;
    }
  }

  function togglePosts(show: boolean) {
    showPosts = show;
    renderMarkers();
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

  onMount(() => {
    void initMap();
  });

  let mounted = true;
  onMount(() => { mounted = true; return () => { mounted = false; }; });

  async function initMap() {
    const user = await ensureAuth();
    if (!mounted) return;
    if (!user) {
      goto('/login?redirect=/map');
      return;
    }

    L = (await import('leaflet')).default;
    ownerName = user.username || 'budd';

    await loadData();
    if (!mounted) return;

    map = L.map(mapEl, { zoomControl: false }).setView([-6.2, 106.816], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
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
      clearPhotoUrls();
      if (tempMarker) tempMarker.remove();
      tempMarker = L.marker([e.latlng.lat, e.latlng.lng], { icon: teardropIcon('review') }).addTo(map);
      showReviewForm = true;
      sidebarOpen = true;
    });
  }

  $effect(() => {
    searchQuery;
    filterMode;
    showPosts;
    pins;
    reviews;
    posts;
    if (!map || !loadedData) return;
    renderMarkers();
  });

  $effect(() => {
    sidebarOpen;
    if (!map) return;
    const timer = setTimeout(() => map.invalidateSize(), 300);
    return () => clearTimeout(timer);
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
    clearPhotoUrls();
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
    clearPhotoUrls();
    if (tempMarker) {
      tempMarker.remove();
      tempMarker = null;
    }
  }

  let photoUrls = $state<string[]>([]);

  function addFiles(files: FileList | File[]) {
    const incoming = Array.from(files).filter((f) => f.type.startsWith('image/'));
    const take = incoming.slice(0, 10 - reviewDraft.photos.length);
    if (take.length === 0) return;
    reviewDraft.photos = [...reviewDraft.photos, ...take];
    photoUrls = [...photoUrls, ...take.map((f) => URL.createObjectURL(f))];
  }

  function removePhoto(index: number) {
    const removed = reviewDraft.photos[index];
    if (removed) URL.revokeObjectURL(photoUrls[index]);
    reviewDraft.photos = reviewDraft.photos.filter((_, i) => i !== index);
    photoUrls = photoUrls.filter((_, i) => i !== index);
  }

  function clearPhotoUrls() {
    photoUrls.forEach((u) => URL.revokeObjectURL(u));
    photoUrls = [];
  }

  function handlePhotos(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) {
      addFiles(input.files);
      input.value = '';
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
    renderMarkers();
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
    renderMarkers();
  }

  function focus(pin: Pin) {
    map.setView([pin.lat, pin.lng], 16);
    markers[pin.id]?.openPopup();
  }

  function getReviewsForPin(pinId: string) {
    return reviews.filter(r => r.pinId === pinId);
  }

  function ownerInitials(name: string) {
    return (name || 'B').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'B';
  }

  function latestReview(pinId: string) {
    const list = reviews.filter(r => r.pinId === pinId);
    if (list.length === 0) return null;
    return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  }

  function pinPhoto(pin: Pin) {
    return latestReview(pin.id)?.photos?.[0] ?? '';
  }

  function pinVisitDate(pin: Pin) {
    return latestReview(pin.id)?.visitDate || pin.createdAt;
  }

  function pinText(pin: Pin) {
    return latestReview(pin.id)?.reviewText || pin.note || '';
  }

  function pinRating(pin: Pin) {
    const list = reviews.filter(r => r.pinId === pin.id);
    if (list.length === 0) return null;
    const avg = list.reduce((sum, r) => sum + r.rating, 0) / list.length;
    return { avg, count: list.length };
  }

  function matchesQuery(...parts: Array<string | null | undefined>) {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return parts.some((p) => (p || '').toLowerCase().includes(q));
  }

  function visiblePin(pin: Pin) {
    if (filterMode === 'feed') return false;
    if (filterMode === 'reviewed' && getReviewsForPin(pin.id).length === 0) return false;
    return matchesQuery(pin.name, pin.note);
  }

  function visiblePost(post: PostPin) {
    if (filterMode === 'reviewed') return false;
    return matchesQuery(post.content, post.placeMention, post.userName);
  }

  function renderMarkers() {
    if (!map || !loadedData) return;
    Object.values(markers).forEach((m) => m.remove());
    markers = {};
    Object.values(postMarkers).forEach((m) => m.remove());
    postMarkers = {};
    pins.forEach((pin) => {
      if (visiblePin(pin)) addMarker(pin);
    });
    if (filterMode !== 'reviewed' && showPosts) {
      posts.forEach((post) => {
        if (visiblePost(post)) addPostMarker(post);
      });
    }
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
        tempMarker = L.marker([latitude, longitude], { icon: teardropIcon('review') }).addTo(map);
        map.setView([latitude, longitude], 16);
        editingPin = null;
        reviewDraft = {
          placeName: '',
          rating: 5,
          reviewText: '',
          visitDate: new Date().toISOString().split('T')[0],
          photos: [],
        };
        clearPhotoUrls();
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
    <button type="button" class="scrim" aria-label="Tutup panel" onclick={() => (sidebarOpen = false)}></button>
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
          <button class="ghost-btn gps-btn" onclick={useMyLocation} title="Pakai lokasi saya">📍</button>
          <button class="ghost-btn load-local" onclick={clearAll}>Hapus pin lokal</button>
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
          <div class="field-label" id="rating-label">Rating <span>*</span></div>
          <div class="rating-input" role="group" aria-labelledby="rating-label">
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
          <div class="field-label" id="photo-label">Foto (max 10)</div>
          <label
            class="dropzone"
            class:dragover={dragOver}
            ondragover={(e) => {
              e.preventDefault();
              dragOver = true;
            }}
            ondragleave={() => (dragOver = false)}
            ondrop={(e) => {
              e.preventDefault();
              dragOver = false;
              const files = (e as DragEvent).dataTransfer?.files;
              if (files) addFiles(files);
            }}
          >
            <input
              type="file"
              id="photos"
              accept="image/*"
              multiple
              aria-labelledby="photo-label"
              onchange={handlePhotos}
            />
            <span class="dropzone-icon" aria-hidden="true">📷</span>
            <span class="dropzone-text">Klik atau tarik foto ke sini</span>
            <span class="dropzone-hint">PNG, JPG · maks 10</span>
          </label>
          {#if reviewDraft.photos.length}
            <div class="photo-preview">
              {#each reviewDraft.photos as photo, i (i)}
                <div class="preview-item">
                  <img src={photoUrls[i]} alt={`Foto ${i + 1}`} />
                  <button
                    type="button"
                    onclick={() => removePhoto(i)}
                    aria-label="Hapus foto"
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
    <div class="map-tools">
      <div class="map-search">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
        <input type="search" bind:value={searchQuery} placeholder="Cari tempat atau lokasi..." aria-label="Cari tempat" />
        {#if searchQuery}
          <button type="button" class="search-clear" onclick={() => (searchQuery = '')} aria-label="Bersihkan pencarian">×</button>
        {/if}
      </div>
      <div class="map-filters">
        {#each MAP_FILTERS as f (f.key)}
          <button type="button" class:active={filterMode === f.key} onclick={() => (filterMode = f.key)}>{f.label}</button>
        {/each}
      </div>
    </div>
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
    transition: width 0.3s ease, border-color 0.3s ease, opacity 0.3s ease;
  }
  .sidebar.collapsed {
    width: 0 !important;
    border-right: 0;
    opacity: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .sidebar.with-form {
    width: 460px;
  }
  .sidebar-head {
    padding: 14px 20px;
    border-bottom: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.65);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    flex-shrink: 0;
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
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    margin-top: 12px;
  }
  .load-local {
    flex: 1 1 100%;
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
    padding: 12px 20px 16px;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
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
    padding: 12px 20px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--text-muted);
    background: rgba(255, 255, 255, 0.7);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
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

  @media (max-width: 768px) {
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
      padding: 0;
      font: inherit;
      cursor: pointer;
      background: rgba(15, 23, 42, 0.35);
      z-index: 1100;
      appearance: none;
    }
    .sidebar {
      position: fixed;
      top: 0;
      bottom: 0;
      left: 0;
      width: min(340px, 88vw);
      z-index: 1200;
      box-shadow: 0 0 40px rgba(15, 23, 42, 0.25);
    }
    .sidebar.with-form {
      width: min(460px, 92vw);
    }
    .map-tools {
      top: 72px;
      right: 12px;
      left: 12px;
      width: auto;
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
    flex: 1;
    min-height: 0;
    overflow: hidden;
    padding: 0;
  }
  .form-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 20px 20px;
  }
  .form-scroll > .field + .field {
    margin-top: 16px;
  }
  .form-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-shrink: 0;
    margin: 0;
    padding: 14px 20px;
    border-bottom: 1px solid var(--border);
  }
  .form-header h3 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    color: var(--accent);
    line-height: 1.3;
  }
  .close-btn {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    font-size: 1.25rem;
    color: var(--text-muted);
    cursor: pointer;
    display: grid;
    place-items: center;
    line-height: 1;
    flex-shrink: 0;
  }
  .close-btn:hover {
    color: var(--accent);
    background: var(--accent-bg);
  }
  .field {
    margin: 0;
  }
  .field label,
  .field-label {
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
  .field input[type="text"]:focus,
  .field input[type="date"]:focus,
  .field textarea:focus {
    outline: none;
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.2);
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
  .dropzone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 100%;
    min-height: 104px;
    padding: 14px 12px;
    border: 1.5px dashed var(--border-strong);
    border-radius: 12px;
    background: var(--bg);
    color: var(--text-muted);
    cursor: pointer;
    text-align: center;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  .dropzone:hover,
  .dropzone.dragover {
    border-color: #2563eb;
    background: rgba(37, 99, 235, 0.04);
    color: #2563eb;
  }
  .dropzone input[type="file"] {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .dropzone-icon {
    font-size: 22px;
    line-height: 1;
  }
  .dropzone-text {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--text);
  }
  .dropzone:hover .dropzone-text,
  .dropzone.dragover .dropzone-text {
    color: #2563eb;
  }
  .dropzone-hint {
    font-size: 0.7rem;
    color: var(--text-muted);
  }
  .photo-preview {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .preview-item {
    position: relative;
    width: 64px;
    height: 64px;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--border);
    flex-shrink: 0;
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
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    border: none;
    cursor: pointer;
    font-size: 13px;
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
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 16px 20px;
    border-top: 1px solid #f1f5f9;
    background: #fff;
    flex-shrink: 0;
  }
  .form-actions button {
    flex: 1;
    border: none;
    border-radius: 12px;
    padding: 12px 16px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s;
    min-height: 44px;
  }
  .form-actions .primary {
    background: var(--accent);
    color: #fff;
  }
  .form-actions .primary:hover {
    background: #b01440;
  }
  .form-actions .secondary {
    background: var(--surface-solid);
    color: var(--text);
    border: 1px solid var(--border);
  }
  .form-actions .secondary:hover {
    background: var(--border);
  }
  /* Map search & filters */
  .map-tools {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 900;
    width: min(420px, calc(100% - 28px));
    pointer-events: none;
  }
  .map-tools > * {
    pointer-events: auto;
  }
  .map-search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    background: rgba(255, 255, 255, 0.94);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
  }
  .map-search svg {
    color: var(--text-muted);
    flex-shrink: 0;
  }
  .map-search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font: inherit;
    font-size: 12px;
    color: var(--text);
  }
  .map-search input::placeholder {
    color: var(--text-muted);
  }
  .map-search input[type="search"]::-webkit-search-cancel-button {
    display: none;
  }
  .search-clear {
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: 50%;
    background: var(--bg);
    color: var(--text-muted);
    cursor: pointer;
    display: grid;
    place-items: center;
    font-size: 14px;
    line-height: 1;
    flex-shrink: 0;
  }
  .search-clear:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .map-filters {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }
  .map-filters button {
    flex: 1;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.92);
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s, color 0.15s, border-color 0.15s;
  }
  .map-filters button:hover {
    border-color: var(--border-strong);
  }
  .map-filters button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  :global(.leaflet-tile-pane) {
    filter: saturate(0.65) brightness(1.04) contrast(0.95);
  }
  :global(.leaflet-tile-pane) img {
    background: transparent;
  }
  /* Leaflet popup card */
  :global(.leaflet-popup-content-wrapper) {
    padding: 0;
    border-radius: 16px;
    overflow: hidden;
  }
  :global(.leaflet-popup-content) {
    margin: 0;
  }
  :global(.leaflet-popup-tip) {
    box-shadow: none;
  }
  :global(.popup-card) {
    width: 268px;
    max-width: calc(100vw - 40px);
    overflow: hidden;
    border-radius: 16px;
    background: #fff;
    border: 1px solid #f1f5f9;
    box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
  }
  :global(.teardrop-marker) {
    filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.28));
    transition: transform 0.15s ease, filter 0.15s ease;
    transform-origin: 50% 100%;
    z-index: 400;
  }
  :global(.teardrop-marker:hover) {
    transform: scale(1.12);
    z-index: 600 !important;
  }
  :global(.teardrop-marker.active) {
    filter: drop-shadow(0 0 0 3px rgba(37, 99, 235, 0.25)) drop-shadow(0 4px 8px rgba(37, 99, 235, 0.35));
    transform: scale(1.08);
    z-index: 700 !important;
  }
  :global(.teardrop-marker svg) {
    display: block;
    width: 34px;
    height: 42px;
  }
  :global(.teardrop-tooltip) {
    font-size: 11px;
    font-weight: 600;
    padding: 4px 8px;
    border-radius: 8px;
    color: #0f172a;
    background: #fff;
    border: 1px solid #e2e8f0;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
    white-space: nowrap;
  }
  :global(.popup-photo) {
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    display: block;
    background: var(--bg);
  }
  :global(.popup-photo-empty) {
    display: grid;
    place-items: center;
    font-size: 28px;
    color: var(--text-muted);
  }
  :global(.popup-body) {
    padding: 14px;
  }
  :global(.popup-head) {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  :global(.popup-avatar) {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--accent-bg);
    color: var(--accent);
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 700;
    flex-shrink: 0;
  }
  :global(.popup-head-text) {
    min-width: 0;
  }
  :global(.popup-title) {
    font-size: 14px;
    font-weight: 700;
    color: var(--text);
    line-height: 1.2;
  }
  :global(.popup-sub) {
    font-size: 11px;
    color: var(--text-muted);
    margin-top: 1px;
  }
  :global(.popup-meta) {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  :global(.popup-badge) {
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
    background: var(--accent-bg);
    border-radius: 999px;
    padding: 3px 8px;
    max-width: 100%;
  }
  :global(.popup-stars) {
    font-size: 12px;
    font-weight: 600;
    color: #b45309;
  }
  :global(.popup-stars small) {
    color: var(--text-muted);
    font-weight: 400;
  }
  :global(.popup-text) {
    margin: 0 0 10px;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--text);
    overflow-wrap: anywhere;
  }
  :global(.popup-action) {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    margin-top: 10px;
    padding: 6px 12px;
    border-radius: 8px;
    background: #eff6ff;
    color: #2563eb;
    font-size: 12px;
    font-weight: 500;
    text-align: center;
    text-decoration: none;
    transition: background 0.15s;
    cursor: pointer;
    border: 0;
  }
  :global(.popup-action:hover) {
    background: #dbeafe;
  }
</style>