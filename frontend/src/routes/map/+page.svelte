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

  type CalloutCard = {
    key: string;
    kind: 'pin' | 'post';
    id: string;
    lat: number;
    lng: number;
    title: string;
    subtitle: string;
    photo: string;
    badge: string;
  };

  let cards = $state<CalloutCard[]>([]);
  let cardOrder = $state<string[]>([]);
  let hoverKey = $state<string | null>(null);
  let selectedKey = $state<string | null>(null);
  let showAllLines = $state(false);
  let calloutPanelOpen = $state(true);
  let calloutListEl: HTMLDivElement | undefined;
  let calloutSvg: SVGSVGElement | null = null;
  let recalcRaf = 0;
  let lastOrderKey = '';
  let currentLines: { key: string; d: string }[] = [];
  const renderedPaths = new Map<string, SVGPathElement>();

  let activeKey = $derived(hoverKey ?? selectedKey);

  let sortedCards = $derived.by(() => {
    if (cardOrder.length === 0) return cards;
    const idx = new Map(cardOrder.map((k, i) => [k, i] as const));
    return [...cards].sort(
      (a, b) =>
        (idx.get(a.key) ?? Number.MAX_SAFE_INTEGER) -
        (idx.get(b.key) ?? Number.MAX_SAFE_INTEGER)
    );
  });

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

  function photoPinHTML(photo: string, color: string, fallback: string) {
    return `
      <div class="photo-pin" style="--pin-color:${color}">
        <div class="photo-pin-frame">
          ${photo ? `<img src="${esc(photo)}" alt="" draggable="false" />` : `<span class="photo-pin-fallback">${fallback}</span>`}
        </div>
        <span class="photo-pin-tail"></span>
      </div>
    `;
  }

  function addMarker(pin: Pin) {
    const icon = L.divIcon({
      className: '',
      html: photoPinHTML(pinPhoto(pin), '#16a34a', '📍'),
      iconSize: [44, 52],
      iconAnchor: [22, 52],
    });
    const m = L.marker([pin.lat, pin.lng], { icon }).addTo(map);
    const key = `pin:${pin.id}`;
    m.on('mouseover', () => { hoverKey = key; });
    m.on('mouseout', () => { if (hoverKey === key) hoverKey = null; });
    m.on('click', () => { selectedKey = key; });
    m.bindPopup(pinPopupHTML(pin));
    m.on('popupopen', () => {
      // Leaflet 1.9.4 exposes getElement() (the popup container), not
      // getContentNode() — the latter doesn't exist and threw on popup open.
      const node = m.getPopup()?.getElement() as HTMLElement | null;
      node?.querySelector<HTMLElement>('[data-review-pin]')?.addEventListener('click', () => {
        m.closePopup();
        openReviewForPin(pin);
      });
    });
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
    const icon = L.divIcon({
      className: '',
      html: photoPinHTML(post.photos?.[0] ?? '', '#2563eb', '📷'),
      iconSize: [44, 52],
      iconAnchor: [22, 52],
    });
    const m = L.marker([post.placeLat, post.placeLng], { icon }).addTo(map);
    const key = `post:${post.id}`;
    m.on('mouseover', () => { hoverKey = key; });
    m.on('mouseout', () => { if (hoverKey === key) hoverKey = null; });
    m.on('click', () => { selectedKey = key; });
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

  function rebuildCards() {
    const next: CalloutCard[] = [];
    pins.forEach((pin) => {
      if (!visiblePin(pin)) return;
      const rating = pinRating(pin);
      next.push({
        key: `pin:${pin.id}`,
        kind: 'pin',
        id: pin.id,
        lat: pin.lat,
        lng: pin.lng,
        title: pin.name,
        subtitle: pinText(pin) || formatDate(pinVisitDate(pin)),
        photo: pinPhoto(pin),
        badge: rating ? `★ ${rating.avg.toFixed(1)}` : 'Review',
      });
    });
    if (filterMode !== 'reviewed' && showPosts) {
      posts.forEach((post) => {
        if (!visiblePost(post)) return;
        const mention = post.placeMention ? post.placeMention.replace(/^@/, '') : '';
        next.push({
          key: `post:${post.id}`,
          kind: 'post',
          id: post.id,
          lat: post.placeLat,
          lng: post.placeLng,
          title: post.userName,
          subtitle: mention ? `@${mention}` : post.content,
          photo: post.photos?.[0] ?? '',
          badge: 'Feed',
        });
      });
    }
    cards = next;
  }

  function trackPanelScroll(node: HTMLElement) {
    const onScroll = () => scheduleRecalc();
    node.addEventListener('scroll', onScroll, { passive: true });
    return {
      destroy() {
        node.removeEventListener('scroll', onScroll);
      },
    };
  }

  function scheduleRecalc() {
    if (recalcRaf) return;
    recalcRaf = requestAnimationFrame(() => {
      recalcRaf = 0;
      recalcCallouts();
    });
  }

  function clearCallouts() {
    currentLines = [];
    renderedPaths.forEach((el) => el.remove());
    renderedPaths.clear();
  }

  function orthoPath(x1: number, y1: number, gx: number, y2: number, x2: number): string {
    const f = (n: number) => n.toFixed(1);
    if (Math.abs(y2 - y1) < 1.5) return `M ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)}`;
    const r = 8;
    const sx = gx >= x1 ? 1 : -1;
    const sy = y2 >= y1 ? 1 : -1;
    const ex = x2 >= gx ? 1 : -1;
    const r1 = Math.min(r, Math.abs(gx - x1) / 2, Math.abs(y2 - y1) / 2);
    const r2 = Math.min(r, Math.abs(x2 - gx) / 2, Math.abs(y2 - y1) / 2);
    return [
      `M ${f(x1)} ${f(y1)}`,
      `L ${f(gx - sx * r1)} ${f(y1)}`,
      `Q ${f(gx)} ${f(y1)} ${f(gx)} ${f(y1 + sy * r1)}`,
      `L ${f(gx)} ${f(y2 - sy * r2)}`,
      `Q ${f(gx)} ${f(y2)} ${f(gx + ex * r2)} ${f(y2)}`,
      `L ${f(x2)} ${f(y2)}`,
    ].join(' ');
  }

  function recalcCallouts() {
    if (!map || !calloutSvg || !calloutListEl || !calloutPanelOpen || cards.length === 0) {
      clearCallouts();
      return;
    }

    const size = map.getSize();
    calloutSvg.setAttribute('width', String(size.x));
    calloutSvg.setAttribute('height', String(size.y));
    const vp = map.containerPointToLayerPoint([0, 0]);
    calloutSvg.setAttribute('viewBox', `${vp.x} ${vp.y} ${size.x} ${size.y}`);

    const entries = cards.map((card) => ({
      card,
      cp: map.latLngToContainerPoint([card.lat, card.lng]),
    }));

    // Urutkan kartu mengikuti screenY pin (atas -> bawah) supaya garis tidak menyilang.
    const order = [...entries].sort((a, b) => a.cp.y - b.cp.y).map((e) => e.card.key);
    const orderKey = order.join('\u0001');
    if (orderKey !== lastOrderKey) {
      lastOrderKey = orderKey;
      cardOrder = order;
      // Ukur ulang frame berikutnya setelah Svelte selesai reorder DOM panel.
      scheduleRecalc();
      return;
    }

    const mapRect = mapEl.getBoundingClientRect();
    const listRect = calloutListEl.getBoundingClientRect();

    const cardEls = new Map<string, HTMLElement>();
    calloutListEl.querySelectorAll<HTMLElement>('[data-card-key]').forEach((el) => {
      const key = el.dataset.cardKey;
      if (key) cardEls.set(key, el);
    });

    const pinHalf = 22;
    let maxPinRight = 0;
    entries.forEach(({ cp }) => {
      if (cp.x + pinHalf > maxPinRight) maxPinRight = cp.x + pinHalf;
    });

    const nextLines: { key: string; d: string }[] = [];
    entries.forEach(({ card, cp }) => {
      if (cp.x < -4 || cp.x > size.x + 4 || cp.y < -4 || cp.y > size.y + 4) return;
      const el = cardEls.get(card.key);
      if (!el) return;
      const cardRect = el.getBoundingClientRect();
      if (cardRect.height === 0) return;
      if (cardRect.bottom < listRect.top + 2 || cardRect.top > listRect.bottom - 2) return;

      const x1 = cp.x;
      const y1 = cp.y;
      const x2 = cardRect.left - mapRect.left;
      const y2 = cardRect.top + cardRect.height / 2 - mapRect.top;

      const gutterLimit = x2 - 14;
      let gx = Math.max(maxPinRight + 16, x2 * 0.55);
      if (gx > gutterLimit) gx = gutterLimit;
      if (gx < x1 + 8) gx = Math.min(x1 + 8, gutterLimit);

      const p1 = map.containerPointToLayerPoint([x1, y1]);
      const p2 = map.containerPointToLayerPoint([x2, y2]);
      const gL = map.containerPointToLayerPoint([gx, 0]);

      nextLines.push({ key: card.key, d: orthoPath(p1.x, p1.y, gL.x, p2.y, p2.x) });
    });

    currentLines = nextLines;
    syncCalloutPaths(nextLines);
  }

  function syncCalloutPaths(next: { key: string; d: string }[]) {
    if (!calloutSvg) return;
    const seen = new Set(next.map((n) => n.key));
    renderedPaths.forEach((el, key) => {
      if (!seen.has(key)) {
        el.remove();
        renderedPaths.delete(key);
      }
    });
    next.forEach(({ key, d }) => {
      let el = renderedPaths.get(key);
      if (!el) {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('stroke-linejoin', 'round');
        calloutSvg!.appendChild(el);
        renderedPaths.set(key, el);
      }
      el.setAttribute('d', d);
    });
    applyCalloutStyles();
  }

  function applyCalloutStyles() {
    const active = activeKey;
    renderedPaths.forEach((el, key) => {
      const isActive = key === active;
      const visible = showAllLines || isActive;
      el.style.display = visible ? '' : 'none';
      el.setAttribute('stroke', '#2563EB');
      el.setAttribute('stroke-width', isActive ? '1.75' : '1');
      if (isActive) el.setAttribute('opacity', '1');
      else if (showAllLines && active) el.setAttribute('opacity', '0.2');
      else el.setAttribute('opacity', '0.45');
      if (isActive) calloutSvg?.appendChild(el);
    });
  }

  onMount(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    isMobile = mq.matches;
    calloutPanelOpen = !isMobile;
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
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    const calloutPane = map.createPane('calloutPane');
    calloutPane.style.zIndex = '350';
    calloutPane.style.pointerEvents = 'none';
    calloutSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    calloutSvg.style.position = 'absolute';
    calloutSvg.style.left = '0';
    calloutSvg.style.top = '0';
    calloutSvg.style.overflow = 'visible';
    calloutSvg.style.pointerEvents = 'none';
    calloutPane.appendChild(calloutSvg);

    map.on('move zoom zoomend resize', scheduleRecalc);
    window.addEventListener('resize', scheduleRecalc);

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
      tempMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(map);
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
    rebuildCards();
    if (!map || !loadedData) return;
    renderMarkers();
    scheduleRecalc();
  });

  $effect(() => {
    hoverKey;
    selectedKey;
    showAllLines;
    applyCalloutStyles();
  });

  $effect(() => {
    sidebarOpen;
    if (!map) return;
    const timer = setTimeout(() => map.invalidateSize(), 300);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    calloutPanelOpen;
    if (!map) return;
    const timer = setTimeout(() => {
      map.invalidateSize();
      scheduleRecalc();
    }, 320);
    return () => clearTimeout(timer);
  });

  onDestroy(() => {
    if (recalcRaf) cancelAnimationFrame(recalcRaf);
    window.removeEventListener('resize', scheduleRecalc);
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

  <aside class="callout-panel" class:collapsed={!calloutPanelOpen}>
    <div class="callout-head">
      <div class="callout-title">
        <strong>Lokasi</strong>
        <span>{cards.length} titik</span>
      </div>
      <button type="button" class="icon-btn" onclick={() => (calloutPanelOpen = false)} aria-label="Tutup daftar lokasi">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
      </button>
    </div>
    <div class="callout-toolbar">
      <label class="switch">
        <input type="checkbox" bind:checked={showAllLines} />
        <span class="track" aria-hidden="true"><span class="thumb"></span></span>
        <span class="switch-label">Tampilkan semua garis</span>
      </label>
    </div>
    <div class="callout-list" bind:this={calloutListEl} use:trackPanelScroll>
      {#if sortedCards.length === 0}
        <div class="callout-empty">Belum ada titik untuk ditampilkan.</div>
      {:else}
        {#each sortedCards as card (card.key)}
          <button
            type="button"
            class="callout-card"
            class:active={activeKey === card.key}
            class:feed={card.kind === 'post'}
            data-card-key={card.key}
            onmouseenter={() => (hoverKey = card.key)}
            onmouseleave={() => { if (hoverKey === card.key) hoverKey = null; }}
            onfocus={() => (hoverKey = card.key)}
            onblur={() => { if (hoverKey === card.key) hoverKey = null; }}
            onclick={() => (selectedKey = selectedKey === card.key ? null : card.key)}
          >
            <span class="callout-thumb">
              {#if card.photo}
                <img src={card.photo} alt="" loading="lazy" />
              {:else}
                <span class="callout-thumb-empty">{card.kind === 'post' ? '📷' : '📍'}</span>
              {/if}
            </span>
            <span class="callout-info">
              <span class="callout-name-row">
                <strong>{card.title}</strong>
                <em class="callout-badge">{card.badge}</em>
              </span>
              <span class="callout-sub">{card.subtitle}</span>
            </span>
          </button>
        {/each}
      {/if}
    </div>
  </aside>

  {#if !calloutPanelOpen}
    <button type="button" class="callout-toggle" onclick={() => (calloutPanelOpen = true)} aria-label="Buka daftar lokasi">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
      <span>Lokasi</span>
    </button>
  {/if}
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

  /* ===== Map Callout Lines ===== */
  :global(.photo-pin) {
    position: relative;
    width: 44px;
    height: 52px;
    filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.28));
    transition: transform 0.12s ease;
    transform-origin: 50% 100%;
  }
  :global(.photo-pin:hover) {
    transform: scale(1.06);
  }
  :global(.photo-pin-frame) {
    width: 44px;
    height: 44px;
    box-sizing: border-box;
    border-radius: 12px;
    background: #fff;
    border: 3px solid var(--pin-color, #16a34a);
    overflow: hidden;
    display: grid;
    place-items: center;
  }
  :global(.photo-pin-frame img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  :global(.photo-pin-fallback) {
    font-size: 18px;
    line-height: 1;
  }
  :global(.photo-pin-tail) {
    position: absolute;
    left: 50%;
    top: 40px;
    transform: translateX(-50%);
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
    border-top: 10px solid var(--pin-color, #16a34a);
  }
  .callout-panel {
    width: 288px;
    flex-shrink: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.94);
    border-left: 1px solid var(--border);
    box-shadow: -8px 0 32px rgba(15, 23, 42, 0.06);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    transition: width 0.3s ease, opacity 0.3s ease, border-color 0.3s ease;
  }
  .callout-panel.collapsed {
    width: 0 !important;
    border-left: 0;
    opacity: 0;
    pointer-events: none;
  }
  .callout-head {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.7);
  }
  .callout-title {
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin-right: auto;
  }
  .callout-title strong {
    font-size: 13px;
    color: var(--text);
    line-height: 1.2;
  }
  .callout-title span {
    font-size: 11px;
    color: var(--text-muted);
  }
  .callout-toolbar {
    flex-shrink: 0;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border);
  }
  .callout-toolbar .switch {
    font-size: 11.5px;
  }
  .callout-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 10px 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .callout-card {
    width: 100%;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.82);
    color: var(--text);
    cursor: pointer;
    font: inherit;
    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
  }
  .callout-card:hover,
  .callout-card.active {
    border-color: #2563eb;
    background: #fff;
    box-shadow: 0 2px 10px rgba(37, 99, 235, 0.18);
  }
  .callout-thumb {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: var(--bg);
    display: grid;
    place-items: center;
  }
  .callout-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .callout-thumb-empty {
    font-size: 17px;
    line-height: 1;
  }
  .callout-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .callout-name-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .callout-name-row strong {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .callout-badge {
    flex-shrink: 0;
    font-style: normal;
    font-size: 10px;
    font-weight: 600;
    color: #2563eb;
    background: #eff6ff;
    border-radius: 999px;
    padding: 1px 6px;
  }
  .callout-card.feed .callout-badge {
    color: var(--accent);
    background: var(--accent-bg);
  }
  .callout-sub {
    font-size: 11px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .callout-empty {
    padding: 26px 12px;
    text-align: center;
    font-size: 12px;
    color: var(--text-muted);
  }
  .callout-toggle {
    position: absolute;
    right: 14px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 1000;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0 14px 0 12px;
    border: 1px solid var(--border);
    border-right: 0;
    border-radius: 999px 0 0 999px;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(var(--frost));
    -webkit-backdrop-filter: blur(var(--frost));
    box-shadow: -2px 4px 16px rgba(15, 23, 42, 0.12);
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    color: var(--text);
  }
  .callout-toggle:hover {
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
    .callout-panel {
      position: fixed;
      top: 0;
      bottom: 0;
      right: 0;
      width: min(288px, 82vw);
      z-index: 1200;
      opacity: 1;
      transform: translateX(0);
      transition: transform 0.3s ease;
      box-shadow: 0 0 40px rgba(15, 23, 42, 0.25);
    }
    .callout-panel.collapsed {
      width: min(288px, 82vw) !important;
      opacity: 1;
      transform: translateX(100%);
    }
    .callout-toggle {
      right: 12px;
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
    gap: 10px;
    margin: 0;
    padding: 12px 20px 16px;
    border-top: 1px solid var(--border);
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
    width: 280px;
    max-width: calc(100vw - 40px);
    overflow: hidden;
    border-radius: 16px;
    background: #fff;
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