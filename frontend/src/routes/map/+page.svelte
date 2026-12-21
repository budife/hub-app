<script lang="ts">
import { onMount, untrack } from 'svelte';
import { goto } from '$app/navigation';
import { ensureAuth } from '../../lib/auth';
import { api, feed } from '../../lib/api';

type FeedPost = {
  id: number | string;
  content?: string | null;
  photos?: string[] | null;
  userName?: string | null;
  ownerName?: string | null;
  avatarUrl?: string | null;
  placeMention?: string | null;
  placeLat?: number | string | null;
  placeLng?: number | string | null;
  createdAt?: string | null;
};

type LegacyPin = {
  id: number | string;
  name?: string | null;
  lat?: number | null;
  lng?: number | null;
};

type LegacyReview = {
  id: number | string;
  pinId: number | string;
  rating?: number | null;
  reviewText?: string | null;
  visitDate?: string | null;
  photos?: string[] | null;
};

type PostMarker = {
  marker: any;
  post: FeedPost;
  popupState: {
    showPhotos: boolean;
    photoIndex: number;
  };
};

type FilterMode = 'all' | 'feed';

const MAP_FILTERS: { key: FilterMode; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'feed', label: 'Dari Feed' },
];

const MAP_CENTER: [number, number] = [-6.2088, 106.8456];
const MAP_ZOOM = 12;
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

let mapEl: HTMLDivElement;
let map: any = null;
let L: any = null;
let markersLayer: any = null;
let mapReady = $state(false);
// Non-reactive on purpose: cleared/repopulated inside the marker render $effect.
let postMarkers: Record<string, PostMarker> = {};
let activePostId: string | null = null;
let posts = $state<FeedPost[]>([]);
let postsWithCoords = $derived(posts.filter((post) => getCoords(post) !== null));
let postsWithoutCoords = $derived(posts.filter((post) => getCoords(post) === null));
let textLocationPosts = $derived(
  postsWithoutCoords.filter((post) => String(post.placeMention ?? '').trim() !== ''),
);
let lastFitKey = '';
let postsOffset = 0;
let postsLoading = $state(false);
let postsHasMore = $state(false);
let postsError = $state('');
let searchQuery = $state('');
let filterMode = $state<FilterMode>('all');
let showPosts = $state(true);
let sidebarOpen = $state(false);
let isMobile = $state(false);
let mounted = false;
let legacyPins = $state<LegacyPin[]>([]);
let legacyReviews = $state<LegacyReview[]>([]);

function esc(value: any): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function ownerInitials(value?: string | null): string {
  const name = String(value ?? '').trim();
  if (!name) return '?';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function placeLabel(post: FeedPost): string {
  const mention = String(post.placeMention ?? '').replace(/^@/, '').trim();
  if (mention) return mention;
  const content = String(post.content ?? '').trim();
  if (content) return content.slice(0, 40);
  return 'Lokasi postingan';
}

function placeTooltip(post: FeedPost): string {
  const mention = String(post.placeMention ?? '').replace(/^@+/, '').trim();
  return mention ? `@${mention}` : placeLabel(post);
}

function postPhoto(post: FeedPost): string {
  return String(post.photos?.[0] ?? '').trim();
}

function hasPhotos(post: FeedPost): boolean {
  const raw = post.photos;
  return Array.isArray(raw) && raw.length > 0 && !!String(raw[0] ?? '').trim();
}

function parseCoord(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getCoords(post: FeedPost): [number, number] | null {
  const lat = parseCoord(post.placeLat);
  const lng = parseCoord(post.placeLng);
  if (lat === null || lng === null) return null;
  if (!(Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0))) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
}

function matchesSearch(post: FeedPost): boolean {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return true;
  return [post.content, post.placeMention, post.userName, post.ownerName, placeLabel(post)]
    .some((value) => String(value ?? '').toLowerCase().includes(query));
}

function visiblePost(post: FeedPost): boolean {
  if (!showPosts) return false;
  return matchesSearch(post);
}

function matchesFilter(post: FeedPost): boolean {
  if (filterMode !== 'feed') return true;
  return String(post.placeMention ?? '').trim() !== '';
}

function visibleLocatedPosts(): FeedPost[] {
  return postsWithCoords.filter((post) => visiblePost(post) && matchesFilter(post));
}

function visibleTextLocationPosts(): FeedPost[] {
  return textLocationPosts.filter(matchesSearch);
}

function visiblePosts(): FeedPost[] {
  return visibleLocatedPosts();
}

function stars(rating: number | null | undefined): string {
  const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return '★'.repeat(value) + '☆'.repeat(5 - value);
}

function legacyReviewsForPost(post: FeedPost): LegacyReview[] {
  if (!legacyReviews.length) return [];
  const mention = String(post.placeMention ?? '').replace(/^@/, '').trim().toLowerCase();
  const lat = Number(post.placeLat);
  const lng = Number(post.placeLng);

  return legacyReviews
    .filter((review) => {
      const pin = legacyPins.find((item) => String(item.id) === String(review.pinId));
      if (!pin) return false;
      const pinName = String(pin.name ?? '').trim().toLowerCase();
      if (mention && pinName === mention) return true;
      const pinLat = Number(pin.lat);
      const pinLng = Number(pin.lng);
      if (Number.isFinite(pinLat) && Number.isFinite(pinLng) && Number.isFinite(lat) && Number.isFinite(lng)) {
        return Math.abs(pinLat - lat) < 0.0005 && Math.abs(pinLng - lng) < 0.0005;
      }
      return false;
    })
    .sort((a, b) => String(b.visitDate ?? '').localeCompare(String(a.visitDate ?? '')));
}

function postPopupHTML(post: FeedPost, s: { showPhotos: boolean; photoIndex: number }): string {
  const mention = String(post.placeMention ?? '').replace(/^@/, '').trim();
  const content = String(post.content ?? '').trim();
  const author = post.userName || post.ownerName || 'Anonim';
  const avatar = post.avatarUrl || '';
  const reviews = legacyReviewsForPost(post);

  const legacyBlock = reviews.length
    ? `<div class="popup-legacy">
        <div class="popup-legacy-title">Review lama <span>${reviews.length}</span></div>
        ${reviews
          .slice(0, 3)
          .map(
            (review) => `<div class="popup-legacy-item">
              <div class="popup-legacy-head">
                <span class="popup-legacy-stars">${stars(review.rating)}</span>
                <span class="popup-legacy-date">${esc(formatDate(review.visitDate))}</span>
              </div>
              ${review.reviewText ? `<p class="popup-legacy-text">${esc(review.reviewText)}</p>` : ''}
              ${review.photos?.[0] ? `<img class="popup-legacy-photo" src="${esc(review.photos[0])}" alt="" />` : ''}
            </div>`,
          )
          .join('')}
      </div>`
    : '';

  const sliderHTML =
    hasPhotos(post) && s.showPhotos
      ? `<div class="popup-photos">
          ${(post.photos?.length ?? 0) > 1 ? `<button class="js-photo-prev photo-nav" type="button" aria-label="Foto sebelumnya">&larr;</button>` : ''}
          <img src="${esc(post.photos?.[s.photoIndex] ?? '')}" alt="" class="photo-active" />
          ${(post.photos?.length ?? 0) > 1 ? `<button class="js-photo-next photo-nav" type="button" aria-label="Foto berikutnya">&rarr;</button>` : ''}
          <div class="popup-photos-bar">
            <span>${s.photoIndex + 1} / ${post.photos?.length ?? 0}</span>
            <button class="js-photo-hide" type="button">Sembunyikan foto</button>
          </div>
        </div>`
      : '';

  return `
    <div class="popup-card">
      ${sliderHTML}
      <div class="popup-body">
        <div class="popup-head">
          <span class="popup-avatar">${avatar ? `<img src="${esc(avatar)}" alt="" />` : esc(ownerInitials(author))}</span>
          <div class="popup-head-text">
            <div class="popup-title">${esc(author)}</div>
            <div class="popup-sub">${esc(formatDate(post.createdAt))}</div>
          </div>
        </div>
        ${mention ? `<div class="popup-meta">
          <span class="popup-badge">📍 @${esc(mention)}</span>
        </div>` : ''}
        <p class="popup-text">${esc(content) || 'Belum ada isi.'}</p>
        ${hasPhotos(post) && !s.showPhotos ? `<div class="popup-photos-toggle">
          <button class="js-photo-show" type="button">Lihat foto (${post.photos?.length ?? 0})</button>
        </div>` : ''}
        ${legacyBlock}
        <a class="popup-action" href="/post/${encodeURIComponent(String(post.id))}">Buka post</a>
      </div>
    </div>
  `;
}

function teardropIconHTML(hasPhoto: boolean): string {
  const glyph = hasPhoto
    ? `<g fill="#fff">
        <path d="M12.2 15.4h2.2l1-1.4h3.2l1 1.4h2.2a2 2 0 0 1 2 2v4.2a2 2 0 0 1-2 2h-9.6a2 2 0 0 1-2-2v-4.2a2 2 0 0 1 2-2z"/>
        <circle cx="17" cy="19.2" r="2.3" fill="#2563EB"/>
      </g>`
    : `<g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        <rect x="11.7" y="13.7" width="10.6" height="10.6" rx="1.6"/>
        <path d="M14.3 17.1h5.4M14.3 20.3h3.8"/>
      </g>`;

  return `
    <svg class="teardrop" viewBox="0 0 34 42" width="34" height="42" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M17 1.5C8.2 1.5 1 8.7 1 17.5 1 28.2 17 40.5 17 40.5S33 28.2 33 17.5C33 8.7 25.8 1.5 17 1.5z" fill="#2563EB" stroke="#fff" stroke-width="1.6"/>
      ${glyph}
    </svg>
  `;
}

function teardropIcon(hasPhoto: boolean) {
  return L.divIcon({
    className: 'teardrop-marker',
    html: teardropIconHTML(hasPhoto),
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -38],
  });
}

function resetPopupState(m: PostMarker): void {
  m.popupState.showPhotos = false;
  m.popupState.photoIndex = 0;
}

function selectPostMarker(m: PostMarker): void {
  const nextId = String(m.post.id);
  if (activePostId === nextId) return;
  activePostId = nextId;
  resetPopupState(m);
}

function renderMarkers(): void {
  if (!map || !L || !markersLayer) return;
  map.closePopup();
  markersLayer.clearLayers();
  postMarkers = {};
  if (!showPosts) return;
  for (const post of visibleLocatedPosts()) addPostMarker(post);
}

function addPostMarker(post: FeedPost): void {
  if (!map || !L || !markersLayer) return;
  const coords = getCoords(post);
  if (!coords) return;

  const popupState = { showPhotos: false, photoIndex: 0 };
  const marker = L.marker(coords, {
    icon: teardropIcon(Boolean(postPhoto(post))),
    title: placeTooltip(post),
    riseOnHover: true,
  });
  const m: PostMarker = { marker, post, popupState };
  postMarkers[String(post.id)] = m;

  marker.on('click', () => selectPostMarker(m));
  marker.on('popupopen', () => {
    attachPopupControls(m);
    marker.getElement()?.classList.add('active');
  });
  marker.on('popupclose', () => {
    resetPopupState(m);
    if (activePostId === String(post.id)) activePostId = null;
    marker.getElement()?.classList.remove('active');
  });

  marker
    .bindTooltip(placeTooltip(post), {
      direction: 'top',
      offset: [0, -44],
      className: 'teardrop-tooltip',
    })
    .bindPopup(() => postPopupHTML(post, popupState), {
      maxWidth: 320,
      minWidth: 240,
      closeButton: true,
    })
    .addTo(markersLayer);
}

function attachPopupControls(m: PostMarker): void {
  const el = m.marker.getPopup()?.getElement() as HTMLElement | undefined;
  if (!el) return;

  const bindClick = (selector: string, handler: () => void): void => {
    el.querySelector<HTMLButtonElement>(selector)?.addEventListener('click', (event) => {
      // setContent() replaces the clicked button mid-dispatch; without stopping the
      // bubble Leaflet treats the detached target as a map click and closes the popup.
      event.stopPropagation();
      handler();
    });
  };

  bindClick('.js-photo-show', () => {
    m.popupState.showPhotos = true;
    m.popupState.photoIndex = 0;
    refreshPopup(m);
  });
  bindClick('.js-photo-hide', () => {
    m.popupState.showPhotos = false;
    m.popupState.photoIndex = 0;
    refreshPopup(m);
  });
  bindClick('.js-photo-prev', () => {
    const len = m.post.photos?.length ?? 0;
    if (len > 1) m.popupState.photoIndex = (m.popupState.photoIndex - 1 + len) % len;
    refreshPopup(m);
  });
  bindClick('.js-photo-next', () => {
    const len = m.post.photos?.length ?? 0;
    if (len > 1) m.popupState.photoIndex = (m.popupState.photoIndex + 1) % len;
    refreshPopup(m);
  });
}

function refreshPopup(m: PostMarker): void {
  const popup = m.marker.getPopup();
  if (!popup) return;
  popup.setContent(postPopupHTML(m.post, m.popupState));
  attachPopupControls(m);
}

function focusPost(post: FeedPost): void {
  const coords = getCoords(post);
  if (!coords || !map) return;
  if (isMobile) sidebarOpen = false;

  const m = postMarkers[String(post.id)];
  if (m) selectPostMarker(m);
  if (m && typeof markersLayer?.zoomToShowLayer === 'function') {
    markersLayer.zoomToShowLayer(m.marker, () => m.marker.openPopup());
    return;
  }
  map.setView(coords, Math.max(map.getZoom(), 15));
  m?.marker?.openPopup();
}

function fitToVisiblePins(): void {
  if (!map || !L || !showPosts) return;
  const validCoords = visibleLocatedPosts()
    .map((post) => getCoords(post))
    .filter((coords): coords is [number, number] => coords !== null);
  if (validCoords.length > 0) {
    map.fitBounds(L.latLngBounds(validCoords), { maxZoom: 15, padding: [48, 48] });
  }
}

async function loadLegacyState(): Promise<boolean> {
  try {
    const json = await api('/api/map/state');
    legacyPins = json.pins ?? [];
    legacyReviews = json.reviews ?? [];
    return true;
  } catch (err) {
    if ((err as { status?: number })?.status === 401) return false;
    console.warn('[map] legacy review metadata unavailable', err);
    return true;
  }
}

async function loadPosts(append = false): Promise<void> {
  if (postsLoading) return;
  postsLoading = true;
  postsError = '';

  try {
    const json = await feed.list(100, postsOffset);
    const list: FeedPost[] = json.posts ?? json.data ?? [];

    posts = append ? [...posts, ...list] : list;
    postsOffset += list.length;

    const total = json.pagination?.count ?? json.total ?? null;
    postsHasMore = list.length > 0 && (total === null || postsOffset < total);
  } catch (err) {
    postsError = 'Gagal memuat postingan dari Feed.';
    console.error('[map] load posts failed', err);
  } finally {
    postsLoading = false;
  }
}

async function initMap(): Promise<void> {
  if (!mounted) return;

  const user = await ensureAuth();
  if (!user) {
    goto('/login?redirect=/map');
    return;
  }
  if (!mounted) return;

  if (!(await loadLegacyState())) return;
  if (!mounted) return;

  L = (await import('leaflet')).default;
  await import('leaflet.markercluster');
  if (!mounted) return;

  map = L.map(mapEl, { zoomControl: false }).setView(MAP_CENTER, MAP_ZOOM);
  L.tileLayer(OSM_TILE_URL, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  markersLayer = (L as any)
    .markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 44,
      spiderfyOnMaxZoom: true,
      zoomToBoundsOnClick: true,
      iconCreateFunction: (cluster: any) =>
        L.divIcon({
          className: 'map-cluster-icon',
          html: `<span>${cluster.getChildCount()}</span>`,
          iconSize: [40, 40],
        }),
    })
    .addTo(map);
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  mapReady = true;
  window.setTimeout(() => map?.invalidateSize(), 0);
  window.setTimeout(() => map?.invalidateSize(), 250);
  await loadPosts();
}

$effect(() => {
  if (!mapReady) return;
  const visibleIds = visibleLocatedPosts()
    .map((post) => String(post.id))
    .join(',');
  const fitKey = `${filterMode}|${showPosts}|${searchQuery}|${visibleIds}`;
  // Leaflet layer/DOM mutations are side effects; only the reactive inputs above
  // should schedule this effect.
  untrack(() => {
    renderMarkers();
    if (fitKey !== lastFitKey) {
      lastFitKey = fitKey;
      fitToVisiblePins();
    }
  });
});

$effect(() => {
  if (!mapReady) return;
  sidebarOpen;
  const timer = window.setTimeout(() => map?.invalidateSize(), 320);
  return () => window.clearTimeout(timer);
});

function destroyMap(): void {
  if (!map) return;
  // Leaflet finishes an animated zoom/pan on a 250ms timer that outlives
  // remove(); remove() deletes _mapPane, so that callback would then throw in
  // _getMapPanePos. Neutralize _move on this instance before removing it.
  map._move = () => {};
  map._animatingZoom = false;
  map.remove();
  map = null;
  markersLayer = null;
  postMarkers = {};
}

onMount(() => {
  mounted = true;

  const media = window.matchMedia('(max-width: 768px)');
  isMobile = media.matches;
  if (!isMobile) sidebarOpen = true;

  const onMediaChange = (event: MediaQueryListEvent) => {
    isMobile = event.matches;
    if (!event.matches) sidebarOpen = true;
  };
  media.addEventListener('change', onMediaChange);

  void initMap();

  return () => {
    mounted = false;
    media.removeEventListener('change', onMediaChange);
    mapReady = false;
    destroyMap();
  };
});
</script>

<svelte:head>
  <title>Map - Hub App</title>
</svelte:head>

<div class="mp-app">
  {#if sidebarOpen && isMobile}
    <button type="button" class="scrim" aria-label="Tutup panel" onclick={() => (sidebarOpen = false)}></button>
  {/if}

  <aside class="sidebar" class:collapsed={!sidebarOpen}>
    <div class="sidebar-head">
      <div class="brand">
        <div class="brand-mark">📍</div>
        <div class="brand-text">
          <h2>Map</h2>
          <p>Postingan dari Feed</p>
        </div>
        <button class="icon-btn collapse-btn" onclick={() => (sidebarOpen = false)} aria-label="Tutup panel">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
        </button>
      </div>

      <div class="toolbar">
        <label class="switch">
          <input type="checkbox" checked={showPosts} onchange={(e) => (showPosts = e.currentTarget.checked)} />
          <span class="track" aria-hidden="true"><span class="thumb"></span></span>
          <span class="switch-label">Postingan berlokasi</span>
        </label>
        {#if postsWithoutCoords.length > 0}
          <div class="coords-info">
            <span class="coords-badge">{postsWithoutCoords.length} tanpa koordinat</span>
            <span>
              {#if textLocationPosts.length > 0}{textLocationPosts.length} hanya teks lokasi · {/if}tidak tampil di peta
            </span>
          </div>
        {/if}
      </div>
    </div>

    <div class="sidebar-content">
      <div class="feed-ctas">
        <a class="feed-cta primary" href="/feed">Buat Post di Feed</a>
        <a class="feed-cta secondary" href="/feed">Tag Lokasi di Feed</a>
      </div>

      <div class="feed-pin-list">
        {#if postsError}
          <div class="empty">
            <div class="empty-icon">!</div>
            <h3>Gagal memuat postingan</h3>
            <p>{postsError}</p>
            <button class="ghost-btn" onclick={() => loadPosts(false)}>Coba lagi</button>
          </div>
        {:else if postsLoading && posts.length === 0}
          <div class="empty">
            <div class="empty-icon">…</div>
            <h3>Memuat postingan</h3>
            <p>Mengambil postingan berlokasi dari Feed...</p>
          </div>
        {:else if postsWithCoords.length === 0}
          <div class="empty">
            <div class="empty-icon">📍</div>
            <h3>Belum ada postingan berlokasi</h3>
            <p>Buat post di Feed dan tambah @Place agar muncul sebagai pin di peta.</p>
          </div>
        {:else if visiblePosts().length === 0}
          <div class="empty">
            <div class="empty-icon">🔍</div>
            <h3>Tidak ada postingan</h3>
            <p>Coba kata kunci lain.</p>
          </div>
        {:else}
          {#each visiblePosts() as post}
            <button type="button" class="feed-pin-item" onclick={() => focusPost(post)}>
              <span class="feed-pin-main">
                <span class="feed-pin-top">
                  <strong>{placeLabel(post)}</strong>
                  <small>{formatDate(post.createdAt)}</small>
                </span>
                <span class="feed-pin-text">{post.content || 'Tanpa caption.'}</span>
              </span>
            </button>
          {/each}
        {/if}

        {#if visibleTextLocationPosts().length > 0}
          <details class="noloc-details">
            <summary>{visibleTextLocationPosts().length} lokasi hanya teks</summary>
            <div class="noloc-list">
              {#each visibleTextLocationPosts() as post}
                <a class="noloc-item" href={`/post/${post.id}`}>
                  <span class="noloc-main">
                    <strong>{placeLabel(post)}</strong>
                    <small>{post.content || 'Tanpa caption.'}</small>
                  </span>
                  <span class="noloc-tag">Tanpa koordinat</span>
                </a>
              {/each}
            </div>
          </details>
        {/if}
      </div>
    </div>

    <div class="sidebar-foot">
      <span class="count">{visiblePosts().length} dari {postsWithCoords.length} pin berlokasi</span>
      {#if postsHasMore}
        <button class="ghost-btn load-more" onclick={() => loadPosts(true)} disabled={postsLoading}>
          {postsLoading ? 'Memuat…' : 'Muat lebih lanjut'}
        </button>
      {/if}
    </div>
  </aside>

  <main class="map-container">
    <div class="map-tools">
      <div class="map-search">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
        <input type="search" bind:value={searchQuery} placeholder="Cari postingan atau tempat..." aria-label="Cari postingan atau tempat" />
        {#if searchQuery}
          <button type="button" class="search-clear" onclick={() => (searchQuery = '')} aria-label="Bersihkan pencarian">×</button>
        {/if}
      </div>
      <div class="map-filters" role="group" aria-label="Filter pin">
        {#each MAP_FILTERS as filter}
          <button
            type="button"
            class:active={filterMode === filter.key}
            aria-pressed={filterMode === filter.key}
            onclick={() => (filterMode = filter.key)}
          >
            {filter.label}
          </button>
        {/each}
      </div>
    </div>
    {#if !sidebarOpen}
      <button class="toggle-btn" onclick={() => (sidebarOpen = true)} aria-label="Buka panel">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        <span>Map</span>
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
  .sidebar-content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .toolbar {
    padding: 10px 20px 0;
    flex-shrink: 0;
  }
  .switch {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    user-select: none;
  }
  .switch input {
    position: absolute;
    width: 0;
    height: 0;
    opacity: 0;
  }
  .switch input:checked + .track {
    background: var(--accent);
  }
  .switch input:checked + .track .thumb {
    transform: translateX(15px);
  }
  .switch input:focus-visible + .track {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .track {
    position: relative;
    width: 34px;
    height: 19px;
    border-radius: 999px;
    background: #cbd5e1;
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
  }
  .switch-label {
    font-size: 11.5px;
    color: var(--text-muted);
  }
  .coords-info {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin-top: 8px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: #fff;
    font-size: 11px;
    color: var(--text-muted);
    line-height: 1.35;
  }
  .coords-badge {
    flex: 0 0 auto;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--accent-bg);
    color: var(--accent);
    font-weight: 600;
  }
  .coords-info > span:last-child {
    flex: 1 1 160px;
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
  .empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 28px 16px;
    text-align: center;
  }
  .empty-icon {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--accent-bg);
    color: var(--accent);
    display: grid;
    place-items: center;
    margin: 0 0 4px;
    font-size: 18px;
  }
  .empty h3 {
    margin: 0;
    font-size: 14px;
    color: var(--text);
  }
  .empty p {
    margin: 0;
    max-width: 240px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--text-muted);
  }
  .ghost-btn {
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: #fff;
    color: var(--text);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .ghost-btn:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .ghost-btn:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .load-more {
    padding: 5px 10px;
    font-size: 11px;
  }
  .map-container {
    flex: 1;
    position: relative;
    /* contain Leaflet pane/control z-indexes (800–1000) so the navbar dropdown
       (z-index 1000 inside the navbar's 100 stacking context) stays on top */
    isolation: isolate;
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
      width: 100%;
      max-width: 100%;
      background: var(--surface-solid);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      z-index: 1200;
      box-shadow: 0 0 40px rgba(15, 23, 42, 0.25);
    }
    .sidebar-head {
      background: var(--surface-solid);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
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
  @media (max-width: 768px) {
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
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .map-filters button {
    flex: 0 0 auto;
    padding: 5px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: var(--text-muted);
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  .map-filters button:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .map-filters button.active {
    border-color: var(--accent);
    background: var(--accent);
    color: #fff;
  }
  .noloc-details {
    margin-top: 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.7);
    font-size: 11.5px;
  }
  .noloc-details summary {
    padding: 8px 12px;
    color: var(--text-muted);
    font-weight: 600;
    cursor: pointer;
  }
  .noloc-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 10px 10px;
  }
  .noloc-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: #fff;
    color: var(--text);
    text-decoration: none;
  }
  .noloc-item:hover {
    border-color: var(--border-strong);
  }
  .noloc-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .noloc-main strong {
    font-size: 11.5px;
    font-weight: 600;
  }
  .noloc-main small {
    color: var(--text-muted);
    font-size: 11px;
  }
  .noloc-tag {
    flex: 0 0 auto;
    padding: 2px 6px;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
  }
  :global(.leaflet-bottom.leaflet-right .leaflet-control-zoom) {
    margin-right: 16px !important;
    margin-bottom: 16px !important;
  }
  :global(.map-cluster-icon) {
    display: grid;
    place-items: center;
    border: 3px solid #fff;
    border-radius: 50%;
    background: #2563eb;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    line-height: 1;
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35);
  }
  :global(.map-cluster-icon span) {
    display: block;
    line-height: 1;
  }
  :global(.teardrop-marker) {
    background: transparent;
    border: 0;
  }
  :global(.teardrop-marker svg) {
    display: block;
    width: 34px;
    height: 42px;
    transform-origin: 50% 100%;
    filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.18));
    transition: transform 0.15s ease, filter 0.15s ease;
  }
  :global(.teardrop-marker:hover) {
    z-index: 600 !important;
  }
  :global(.teardrop-marker:hover svg) {
    transform: scale(1.12);
  }
  :global(.teardrop-marker.active) {
    z-index: 700 !important;
  }
  :global(.teardrop-marker.active svg) {
    filter: drop-shadow(0 0 7px rgba(37, 99, 235, 0.55));
  }
  .feed-ctas {
    flex: 0 0 auto;
    display: flex;
    gap: 8px;
    padding: 12px 20px 0;
  }
  .feed-cta {
    flex: 1 1 0;
    min-height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 10px;
    border-radius: 9px;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }
  .feed-cta.primary {
    background: var(--accent);
    color: #fff;
  }
  .feed-cta.primary:hover {
    filter: brightness(0.96);
  }
  .feed-cta.secondary {
    background: #fff;
    color: var(--text);
    border: 1px solid var(--border);
  }
  .feed-cta.secondary:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }
  .feed-pin-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 20px 16px;
  }
  .feed-pin-item {
    display: flex;
    gap: 10px;
    width: 100%;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.82);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
  }
  .feed-pin-item:hover {
    border-color: var(--border-strong);
    background: #fff;
  }
  .feed-pin-item:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .feed-pin-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .feed-pin-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .feed-pin-top strong {
    overflow: hidden;
    color: var(--text);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .feed-pin-top small {
    flex-shrink: 0;
    color: var(--text-muted);
    font-size: 10.5px;
    white-space: nowrap;
  }
  .feed-pin-text {
    display: -webkit-box;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.4;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  :global(.popup-text) {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  :global(.popup-legacy) {
    max-height: 190px;
    margin-top: 10px;
    padding-top: 10px;
    overflow-y: auto;
    border-top: 1px solid #eef2f7;
  }
  :global(.popup-legacy-title) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    color: var(--text-muted);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  :global(.popup-legacy-title span) {
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--accent-bg);
    color: var(--accent);
    font-size: 10px;
  }
  :global(.popup-legacy-item + .popup-legacy-item) {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed #e2e8f0;
  }
  :global(.popup-legacy-head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  :global(.popup-legacy-stars) {
    color: #b45309;
    font-size: 11px;
    letter-spacing: 0;
  }
  :global(.popup-legacy-date) {
    color: var(--text-muted);
    font-size: 10px;
  }
  :global(.popup-legacy-text) {
    display: -webkit-box;
    overflow: hidden;
    margin: 4px 0 0;
    color: var(--text);
    font-size: 11.5px;
    line-height: 1.45;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
  :global(.popup-legacy-photo) {
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    margin-top: 6px;
    border-radius: 8px;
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
    border: 0;
    border-radius: 16px;
    background: transparent;
    box-shadow: none;
    overflow: visible;
  }
  :global(.leaflet-popup-content) {
    margin: 0;
  }
  :global(.leaflet-popup-tip) {
    background: #fff;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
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
  :global(.popup-photos) {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    display: block;
    background: var(--bg);
  }
  :global(.popup-photos .photo-active) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  :global(.popup-photos .photo-nav) {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    width: 28px;
    height: 28px;
    border-radius: 999px;
    border: 0;
    background: rgba(15, 23, 42, 0.55);
    color: #fff;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }
  :global(.popup-photos .js-photo-prev) {
    left: 8px;
  }
  :global(.popup-photos .js-photo-next) {
    right: 8px;
  }
  :global(.popup-photos-bar) {
    position: absolute;
    inset: auto 0 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 18px 8px 6px;
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    background: linear-gradient(transparent, rgba(15, 23, 42, 0.72));
  }
  :global(.popup-photos-bar button) {
    border: 0;
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 600;
    color: #0f172a;
    background: rgba(255, 255, 255, 0.92);
    cursor: pointer;
  }
  :global(.popup-photos-toggle) {
    margin: 0 0 10px;
  }
  :global(.popup-photos-toggle button) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 600;
    color: #2563eb;
    background: #eff6ff;
    cursor: pointer;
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
    overflow: hidden;
  }
  :global(.popup-avatar img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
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