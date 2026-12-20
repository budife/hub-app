<script lang="ts">
  import { feed } from '#lib/api';

  interface Props {
    value: string;
    lat: number | null;
    lng: number | null;
    placeholder?: string;
  }

  let {
    value = $bindable(''),
    lat = $bindable(null),
    lng = $bindable(null),
    placeholder = '@Place (optional)',
  }: Props = $props();

  let query = $state(value);
  let selected = $state<{ mention: string; lat: number; lng: number } | null>(
    lat !== null && lng !== null ? { mention: value, lat, lng } : null
  );
  let results = $state<any[]>([]);
  let open = $state(false);
  let loading = $state(false);
  let error = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let session = 0;
  const cache = new Map<string, { places: any[]; expires: number }>();

  async function runSearch(q: string) {
    const term = q.trim();
    if (term.length < 3) {
      results = [];
      open = false;
      return;
    }
    const key = term.toLowerCase();
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) {
      results = cached.places;
      open = results.length > 0;
      error = '';
      loading = false;
      return;
    }
    const id = ++session;
    loading = true;
    error = '';
    try {
      const res = await feed.searchPlaces(term, 5);
      if (id !== session) return;
      const places = res?.places ?? res ?? [];
      cache.set(key, { places, expires: Date.now() + 5 * 60 * 1000 });
      if (cache.size > 100) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      results = places;
      open = results.length > 0;
    } catch (err: any) {
      if (id === session) {
        results = [];
        open = false;
        error = err?.status === 429
          ? 'Terlalu banyak pencarian. Coba lagi sebentar.'
          : 'Pencarian tempat sedang gangguan. Coba lagi.';
      }
    } finally {
      if (id === session) loading = false;
    }
  }

  $effect(() => {
    const q = query;
    clearTimeout(timer);
    // If the user is currently on a selected item, don't auto-search
    if (selected && q === selected.mention) {
      open = false;
      return;
    }
    timer = setTimeout(() => runSearch(q), 300);
    return () => clearTimeout(timer);
  });

  function onInput(e: Event) {
    const q = (e.target as HTMLInputElement).value;
    query = q;
    value = q;
    // Typing away from a selection clears coords
    if (selected && q !== selected.mention) {
      selected = null;
      lat = null;
      lng = null;
    }
  }

  function selectPlace(p: { name: string; lat: number; lng: number }) {
    const mention = `@${p.name}`;
    selected = { mention, lat: p.lat, lng: p.lng };
    value = mention;
    lat = p.lat;
    lng = p.lng;
    query = mention;
    results = [];
    open = false;
  }

  function clearSelection() {
    selected = null;
    value = '';
    lat = null;
    lng = null;
    query = '';
    results = [];
    open = false;
  }

  function onFocus() {
    if (!selected && query.trim().length >= 3) open = true;
  }

  function onBlur() {
    // Delay to allow click on results
    setTimeout(() => (open = false), 150);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      open = false;
      if (selected) query = selected.mention;
    }
  }
</script>

<div class="place-picker">
  {#if selected}
    <div class="place-chip">
      <span class="chip-icon" aria-hidden="true">📍</span>
      <span class="chip-text">{selected.mention}</span>
      <button type="button" class="chip-clear" onclick={clearSelection} aria-label="Hapus tempat">✕</button>
    </div>
  {/if}

  <input
    type="text"
    class="place-input"
    placeholder={placeholder}
    bind:value={query}
    oninput={onInput}
    onfocus={onFocus}
    onblur={onBlur}
    onkeydown={onKeyDown}
    aria-autocomplete="list"
    aria-expanded={open}
    aria-controls="place-results"
  />

  {#if open && results.length > 0}
    <ul id="place-results" class="place-results" role="listbox">
      {#each results as p}
        <li
          role="option"
          class="place-result"
          onclick={() => selectPlace(p)}
          onmousedown={(e) => e.preventDefault()}
        >
          <span class="result-name">{p.name}</span>
          {#if p.address}
            <span class="result-address">{p.address}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if loading}
    <div class="place-loading" aria-live="polite">Mencari…</div>
  {/if}

  {#if error}
    <div class="place-error" role="alert">{error}</div>
  {/if}
</div>

<style>
  .place-picker {
    position: relative;
    width: 100%;
    min-width: 0;
  }

  .place-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 12px;
    color: var(--text);
    margin-bottom: 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .chip-icon {
    font-size: 11px;
    line-height: 1;
  }

  .chip-text {
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 200px;
  }

  .chip-clear {
    background: transparent;
    border: none;
    color: var(--text-muted);
    font-size: 12px;
    line-height: 1;
    padding: 0;
    cursor: pointer;
    transition: color var(--dur-fast) var(--ease);
  }

  .chip-clear:hover {
    color: #ef4444;
  }

  .place-input {
    width: 100%;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 13px;
    color: var(--text);
    background: transparent;
    transition: border-color var(--dur-fast) var(--ease);
  }

  .place-input::placeholder {
    color: var(--text-dim);
  }

  .place-input:focus {
    outline: none;
    border-color: var(--accent);
  }

  .place-results {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow-strong);
    list-style: none;
    padding: 4px;
    margin: 0;
    z-index: 10;
    max-height: 200px;
    overflow-y: auto;
  }

  .place-result {
    display: flex;
    flex-direction: column;
    padding: 8px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease);
  }

  .place-result:hover {
    background: var(--bg);
  }

  .result-name {
    font-size: 13px;
    font-weight: 500;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .result-address {
    font-size: 11px;
    color: var(--text-dim);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .place-loading {
    position: absolute;
    right: 10px;
    top: calc(100% + 4px);
    font-size: 11px;
    color: var(--text-dim);
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 8px;
  }

  .place-error {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 4px);
    background: var(--bg-elevated);
    border: 1px solid #ef4444;
    border-radius: 4px;
    padding: 6px 8px;
    font-size: 11px;
    color: #b91c1c;
    z-index: 11;
  }
</style>