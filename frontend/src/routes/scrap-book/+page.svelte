<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '#lib/api';

  interface Stamp {
    label: string;
    color: string;
    img: string | null;
  }

  interface Page {
    id: string;
    stamps?: Stamp[];
  }

  let pages = $state<Page[]>([{ id: 'page-1', stamps: [] }]);
  let current = $state(0);
  let nextId = $state(2);
  let fileInput: HTMLInputElement | null = null;
  let dragOver = $state(false);
  let step = $state(0); // 0..1 flip progress
  let loading = $state(true);
  let saveState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
  let saveError = $state('');
  let loadedFromServer = $state(false);

  const MAX_IMG_BYTES = 4 * 1024 * 1024;
  const MAX_PAGES = 60;

  function nextPageId() {
    let id = 'page-' + (nextId++);
    while (pages.some((p) => p.id === id)) id = 'page-' + (nextId++);
    return id;
  }

  function addStamp(label: string, color: string, img: string | null) {
    const page = pages[current];
    if (!page || !page.stamps) page.stamps = [];
    page.stamps.push({ label, color, img });
  }

  function fileToDataUrl(file: File): Promise<string | null> {
    return new Promise((resolve) => {
      if (file.size > MAX_IMG_BYTES) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(files: File[]) {
    if (pages.length === 0) return;
    const page = pages[current];
    if (!page.stamps) page.stamps = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl) continue;
      const name = file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 6) || 'FOTO';
      addStamp(name, '#6b7280', dataUrl);
    }
    scheduleSave();
  }

  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleSave() {
    if (!loadedFromServer) return;
    saveState = 'saving';
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 700);
  }

  async function saveNow() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!loadedFromServer) return;
    try {
      await api('/api/scrap-book', {
        method: 'PUT',
        body: JSON.stringify({ pages }),
      });
      saveState = 'saved';
      saveError = '';
    } catch (err: any) {
      saveState = 'error';
      saveError = err?.message || 'Gagal menyimpan';
    }
  }

  onMount(async () => {
    try {
      const res = await api('/api/scrap-book');
      const data = res?.pages;
      if (Array.isArray(data) && data.length > 0) {
        pages = data.map((p: any) => ({ id: p.id, stamps: Array.isArray(p.stamps) ? p.stamps : [] }));
        nextId = Math.max(
          ...pages.map((p) => {
            const m = /^page-(\d+)$/.exec(p.id);
            return m ? Number(m[1]) : 0;
          }),
        ) + 1;
        loadedFromServer = true;
      } else {
        loadedFromServer = true;
        void api('/api/scrap-book', {
          method: 'PUT',
          body: JSON.stringify({ pages }),
        }).catch(() => {});
      }
    } catch (err: any) {
      if (err?.status === 401) {
        saveError = 'Sesi berakhir — login ulang untuk menyimpan scrap book';
      } else {
        saveError = err?.message || 'Gagal memuat scrap book';
      }
    } finally {
      loading = false;
    }
  });

  function newPage() {
    if (pages.length >= MAX_PAGES) return;
    pages.push({ id: nextPageId(), stamps: [] });
    current = pages.length - 1;
    step = 0;
    scheduleSave();
  }

  function removePage(i: number) {
    if (pages.length <= 1) return;
    pages.splice(i, 1);
    if (current >= pages.length) current = pages.length - 1;
    scheduleSave();
  }

  function nextPage() {
    if (current < pages.length - 1) {
      flip(true);
    }
  }

  function prevPage() {
    if (current > 0) {
      flip(false);
    }
  }

  function flip(isNext: boolean) {
    const duration = 420;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      step = eased;
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        step = 1;
        if (isNext) {
          current = Math.min(current + 1, pages.length - 1);
        } else {
          current = Math.max(current - 1, 0);
        }
        step = 0;
      }
    };
    requestAnimationFrame(tick);
  }
</script>

<svelte:head>
  <title>Scrap Book Digital - Hub App</title>
</svelte:head>

<div class="book">
  {#if loading}
    <div class="book-loading">Memuat scrap book&hellip;</div>
  {:else}
  <header class="book-header">
    <h1>Scrap Book Digital</h1>
    <p class="book-sub">Koleksi perangko &amp; foto pribadi &middot; grup ini private</p>
  </header>

  {#if saveState === 'error'}
    <div class="save-status save-status-error" role="alert">Gagal menyimpan: {saveError}</div>
  {:else if saveState === 'saving'}
    <div class="save-status">Menyimpan&hellip;</div>
  {:else if saveState === 'saved'}
    <div class="save-status save-status-ok">Tersimpan</div>
  {:else if saveError}
    <div class="save-status save-status-error">{saveError}</div>
  {/if}

  <!-- FRONT COVER -->
  <div class="book-front-cover">
    <div class="front-inner">
      <p class="front-kick">kumpulan digital &middot; private</p>
      <h2>Scrap Book Digital</h2>
      <p class="front-sub">koleksi perangko &amp; foto pribadi</p>
      <div class="front-stamp"></div>
      <p class="front-author">oleh<br><span id="author">budd</span></p>
      <div class="front-dots"><span></span><span></span><span></span></div>
    </div>
  </div>

  <!-- FLIP WINDOW -->
  <div class="book-window">
    {#if current > 0}
      <div class="card" style="transform: translateX({-44 + step * 44}%) translateZ({-460 + step * 700}px) rotateY({180 - step * 180}deg);">
        <div class="card-inner" style="transform: rotateY(0deg);">
          <div class="card-face card-front">
            <div class="card-content">
              <div class="page-number">halaman {current} / {pages.length}</div>
              <div class="page-stamps">
                {#each pages[current - 1].stamps ?? [] as stamp}
                  <div class="stamp stamp-img" style="top:{10 + (current * 23) % 150}px;left:{12 + (current * 31) % 170}px;transform:rotate({(current * 3.7) % 8 - 4}deg);">
                    <div class="stamp-hole"></div>
                    <div class="stamp-label">{stamp.label}</div>
                    {#if stamp.img}
                      <div class="stamp-photo">
                        <img class="stamp-img" src={stamp.img} alt={stamp.label}>
                        <div class="stamp-ruled"></div>
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          </div>
          <div class="card-face card-back">
            <div class="card-back-shade"></div>
          </div>
        </div>
      </div>
    {/if}

    <!-- CURRENT -->
    <div class="card" style="transform: translateX(0) translateZ(0) rotateY({step * 180}deg);">
      <div class="card-inner" style="transform: rotateY(0deg);">
        <div class="card-face card-front">
          <div class="card-content">
            <div class="page-number">halaman {current + 1} / {pages.length}</div>
            <div class="page-stamps">
              {#each pages[current].stamps ?? [] as stamp}
                <div class="stamp stamp-img" style="top:{10 + (current * 23) % 150}px;left:{12 + (current * 31) % 170}px;transform:rotate({(current * 3.7) % 8 - 4}deg);">
                  <div class="stamp-hole"></div>
                  <div class="stamp-label">{stamp.label}</div>
                  {#if stamp.img}
                    <div class="stamp-photo">
                      <img class="stamp-img" src={stamp.img} alt={stamp.label}>
                      <div class="stamp-ruled"></div>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        </div>
        <div class="card-face card-back">
          <div class="card-back-shade"></div>
        </div>
      </div>
    </div>

    {#if current < pages.length - 1}
      <div class="card" style="transform: translateX({44 - step * 44}%) translateZ({-460 + step * 700}px) rotateY({180 - step * 180}deg);">
        <div class="card-inner" style="transform: rotateY(0deg);">
          <div class="card-face card-front">
            <div class="card-content">
              <div class="page-number">halaman {current + 2} / {pages.length}</div>
              <div class="page-stamps">
                {#each pages[current + 1].stamps ?? [] as stamp}
                  <div class="stamp stamp-img" style="top:{10 + ((current + 1) * 23) % 150}px;left:{12 + ((current + 1) * 31) % 170}px;transform:rotate({((current + 1) * 3.7) % 8 - 4}deg);">
                    <div class="stamp-hole"></div>
                    <div class="stamp-label">{stamp.label}</div>
                    {#if stamp.img}
                      <div class="stamp-photo">
                        <img class="stamp-img" src={stamp.img} alt={stamp.label}>
                        <div class="stamp-ruled"></div>
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          </div>
          <div class="card-face card-back">
            <div class="card-back-shade"></div>
          </div>
        </div>
      </div>
    {/if}
  </div>

  <!-- BACK COVER -->
  <div class="book-back-cover">
    <div class="back-inner">
      <h2>— selesai —</h2>
      <p class="front-sub">buat scrapbook pribadi</p>
      <p class="front-author">oleh<br><span id="author">budd</span></p>
      <div class="front-dots"><span></span><span></span><span></span></div>
    </div>
  </div>

  <div class="book-actions">
    <button class="btn" on:click={prevPage}>← Sebelumnya</button>
    <button class="btn" on:click={nextPage}>Berikutnya →</button>
    <button class="btn" on:click={newPage}>+ Halaman Baru</button>
    <button class="btn btn-primary" on:click={() => fileInput?.click()}>Upload Foto</button>
    <input
      type="file"
      id="file-input"
      accept="image/*"
      multiple
      bind:this={fileInput}
      on:change={() => {
        if (fileInput) {
          handleFiles(Array.from(fileInput.files ?? []));
          fileInput.value = '';
        }
      }}
    >
  </div>

  {/if}
</div>

<style>
  .book {
    max-width: 960px;
    margin: 0 auto;
    padding: 1.5rem 1.25rem 3rem;
    font-family: "Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    color: var(--text);
    background: var(--bg);
  }

  .book-header {
    text-align: center;
    padding: 1.25rem 0 0.5rem;
  }
  .book-header h1 {
    font-size: 1.9rem;
    font-weight: 800;
    margin: 0 0 .25rem;
  }
  .book-sub {
    color: var(--text-muted);
    font-size: .9rem;
    margin: 0;
  }

  .book-front-cover,
  .book-back-cover {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 2.5rem 1rem;
    margin: 1rem 0;
    text-align: center;
    position: relative;
    overflow: hidden;
  }
  .front-inner,
  .back-inner {
    position: relative;
    z-index: 1;
  }
  .front-sub,
  .front-author,
  .front-kick,
  .back-inner p {
    color: var(--text-muted);
    font-size: .9rem;
    margin: .35rem 0;
  }
  .front-dots {
    display: flex;
    justify-content: center;
    gap: .5rem;
    margin-top: .75rem;
  }
  .front-dots span {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent);
  }
  .front-stamp {
    width: 72px;
    height: 84px;
    border: 2px solid var(--accent);
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 1rem auto;
    position: relative;
  }
  .front-stamp::before,
  .front-stamp::after {
    content: '';
    position: absolute;
    top: 50%; left: 50%;
    width: 20px; height: 20px;
    border-radius: 50%;
    background: var(--bg);
    transform: translate(-50%, -50%);
  }
  .front-author {
    font-size: 1rem;
  }
  .front-author span {
    font-weight: 800;
  }

  .book-window {
    perspective: 1600px;
    transform-style: preserve-3d;
    width: 100%;
    min-height: 420px;
    position: relative;
    overflow: hidden;
  }

  .card {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transition: transform 0.42s cubic-bezier(0.28, 0.14, 0.36, 1);
  }
  .card-inner {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    transition: transform 0.42s cubic-bezier(0.28, 0.14, 0.36, 1);
  }
  .card-face {
    position: absolute;
    inset: 0;
    backface-visibility: hidden;
    overflow: hidden;
    border-radius: 14px;
  }
  .card-front { transform: rotateY(0deg); }
  .card-back {
    transform: rotateY(180deg);
  }
  .card-back-shade {
    position: absolute;
    inset: 0;
    background: radial-gradient(120% 80% at 50% 0%, rgba(0,0,0,0.25), rgba(0,0,0,0.05) 70%, transparent);
    border-radius: 14px;
  }
  .card-content {
    position: relative;
    z-index: 1;
  }
  .card-back-shade { z-index: 0; }
  .card-face .page-number { z-index: 2; }

  .page-number {
    position: absolute;
    top: 8px;
    right: 12px;
    font-size: .65rem;
    font-weight: 800;
    color: var(--text-muted);
    letter-spacing: .05em;
  }
  .page-stamps { position: relative; padding: 1.25rem; }

  .stamp {
    position: absolute;
    width: 88px;
    height: 104px;
    background: var(--surface);
    border: 2px solid var(--accent);
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    cursor: grab;
    user-select: none;
    box-shadow: 0 2px 6px rgba(0,0,0,.12);
    z-index: 2;
  }
  .stamp:hover { transform: translateY(-2px); }
  .stamp:active { cursor: grabbing; transform: translateY(0); }
  .stamp-hole {
    position: absolute;
    top: 5px; left: 50%;
    width: 17px; height: 17px;
    border-radius: 50%;
    background: var(--bg);
    transform: translateX(-50%);
  }
  .stamp-label {
    font-size: 10px;
    font-weight: 800;
    color: var(--accent);
    text-align: center;
    line-height: 1.05;
  }
  .stamp-photo {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface);
  }
  .stamp-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .stamp-ruled {
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(to bottom, transparent 0, transparent 15px, var(--border) 15px, var(--border) 16px);
    pointer-events: none;
    opacity: .55;
  }

  .card-back-shade { z-index: 0; }

  .book-actions {
    display: flex;
    gap: .5rem;
    justify-content: center;
    padding-top: 1rem;
    border-top: 1px solid var(--border);
  }
  .book-actions .btn { padding: .55rem .85rem; }

  .save-status {
    max-width: 640px;
    margin: .5rem auto 0;
    text-align: center;
    font-size: .8rem;
    color: var(--text-muted);
  }
  .save-status-ok { color: #15803d; }
  .save-status-error { color: #b91c1c; }
  .book-loading,
  .book-error {
    text-align: center;
    padding: 3rem 1rem;
    color: var(--text-muted);
  }
  .book-error p { margin: 0 0 1rem; }

  .book-front-cover {
    border-radius: 18px;
    margin-top: 0;
  }
  .book-back-cover {
    border-radius: 18px;
    margin-bottom: 0;
  }

  @media (max-width: 768px) {
    .book-header h1 { font-size: 1.4rem; }
    .book-front-cover, .book-back-cover { padding: 1.5rem .9rem; }
  }
</style>
