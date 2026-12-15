<script lang="ts">
  import { feed } from '#lib/api';

  interface Props {
    onCreated?: (post: any) => void;
  }

  let { onCreated }: Props = $props();

  let content = $state('');
  let trackToCalendar = $state(true);
  let placeMention = $state('');
  let photos: string[] = $state([]);
  let submitting = $state(false);
  let error = $state('');

  const MAX_CHARS = 500;
  const MAX_DIM = 1600;
  const JPEG_QUALITY = 0.82;

  async function compressImage(file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = dataUrl;
    });

    // Downscale only if larger than MAX_DIM; keep aspect ratio
    const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl; // fallback: skip compression
    ctx.drawImage(img, 0, 0, w, h);

    // Skip if compressed output is bigger (rare tiny images)
    const out = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return out.length < dataUrl.length ? out : dataUrl;
  }

  async function onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    const files = Array.from(input.files);
    for (const file of files) {
      // Validate: image MIME + max 25MB raw (compressed before upload)
      if (!file.type.startsWith('image/')) {
        error = 'Only image files allowed';
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        error = 'Photo max 25MB';
        continue;
      }
      try {
        const compressed = await compressImage(file);
        photos = [...photos, compressed];
      } catch {
        error = 'Failed to process photo';
      }
    }
    input.value = '';
  }

  function removePhoto(index: number) {
    photos = photos.filter((_, i) => i !== index);
  }

  async function submit() {
    if (submitting) return;
    error = '';

    const trimmed = content.trim();
    if (!trimmed) {
      error = 'Content required';
      return;
    }

    submitting = true;
    try {
      const result = await feed.create({
        content: trimmed,
        photos,
        placeMention: placeMention.trim() ? placeMention.trim() : null,
        trackToCalendar,
      });
      onCreated?.(result.data);
      content = '';
      photos = [];
      placeMention = '';
      trackToCalendar = true;
    } catch (e: any) {
      error = e.message || 'Failed to create post';
    } finally {
      submitting = false;
    }
  }
</script>

<form class="feed-form" onsubmit={(e) => { e.preventDefault(); submit(); }}>
  <textarea
    bind:value={content}
    maxlength={MAX_CHARS}
    placeholder="Ceritakan momen hari ini..."
    rows={3}
    style="resize: none;"
  ></textarea>

  <div class="char-count">{content.length}/{MAX_CHARS}</div>

  {#if photos.length > 0}
    <div class="photo-previews">
      {#each photos as photo, i (photo)}
        <div class="preview-wrap">
          <img src={photo} alt="preview" />
          <button type="button" class="remove" onclick={() => removePhoto(i)}>×</button>
        </div>
      {/each}
    </div>
  {/if}

  <div class="controls">
    <label class="file-btn">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></svg>
      <span>Foto</span>
      <input type="file" accept="image/*" multiple onchange={onFilesSelected} hidden />
      {#if photos.length > 0}<span class="count">+{photos.length}</span>{/if}
    </label>

    <input
      type="text"
      class="place-input"
      placeholder="@Place (optional)"
      bind:value={placeMention}
      maxlength={100}
    />

    <label class="track-toggle">
      <input type="checkbox" bind:checked={trackToCalendar} />
      Track to calendar
    </label>

    <button type="submit" class="submit-btn" disabled={submitting || !content.trim()}>
      {submitting ? 'Posting...' : 'Post'}
    </button>
  </div>

  {#if error}
    <p class="error">{error}</p>
  {/if}
</form>

<style>
  .feed-form {
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    background: linear-gradient(135deg, var(--bg-elevated) 0%, rgba(var(--accent-rgb), 0.015) 100%);
    box-shadow: 0 1px 2px rgba(var(--accent-rgb), 0.08), var(--shadow-soft);
    margin-bottom: 20px;
    transition: box-shadow var(--dur) var(--ease), border-color var(--dur) var(--ease);
  }

  .feed-form:hover {
    box-shadow: 0 2px 6px rgba(var(--accent-rgb), 0.12), var(--shadow-strong);
    border-color: rgba(var(--accent-rgb), 0.3);
  }

  textarea {
    width: 100%;
    border: none;
    resize: none;
    font-size: 15px;
    line-height: 1.6;
    font-family: inherit;
    color: var(--text);
    background: transparent;
    outline: none;
    margin-bottom: 12px;
  }

  textarea::placeholder {
    color: var(--text-muted);
  }

  .char-count {
    text-align: right;
    font-size: 12px;
    color: var(--text-dim);
    margin-bottom: 12px;
    transition: color var(--dur-fast) var(--ease);
  }

  .char-count.warn {
    color: #f97316;
  }

  .photo-previews {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }

  .preview-wrap {
    position: relative;
    width: 90px;
    height: 90px;
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg);
  }

  .preview-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .remove {
    position: absolute;
    top: 2px;
    right: 2px;
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(4px);
    color: white;
    border: none;
    border-radius: 50%;
    width: 24px;
    height: 24px;
    font-size: 14px;
    cursor: pointer;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background var(--dur-fast) var(--ease);
  }

  .remove:hover {
    background: rgba(0, 0, 0, 0.8);
  }

  .controls {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .file-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    color: var(--text-muted);
    transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .file-btn:hover {
    background: var(--bg);
    border-color: var(--border-strong);
    color: var(--text);
  }

  .file-btn .count {
    font-weight: 700;
    color: var(--accent);
  }

  .place-input {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    flex: 1;
    min-width: 120px;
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

  .track-toggle {
    font-size: 13px;
    color: var(--text-muted);
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--dur-fast) var(--ease);
  }

  .track-toggle:hover {
    color: var(--text);
  }

  .track-toggle input[type='checkbox'] {
    cursor: pointer;
    accent-color: var(--accent);
  }

  .submit-btn {
    background: var(--accent);
    color: white;
    border: none;
    border-radius: 8px;
    padding: 8px 20px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease);
    white-space: nowrap;
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .submit-btn:disabled {
    background: #e2e8f0;
    color: #64748b;
    cursor: not-allowed;
    opacity: 1;
    box-shadow: inset 0 0 0 1px #cbd5e1;
  }

  .error {
    color: #ef4444;
    font-size: 13px;
    margin-top: 10px;
    padding: 8px 10px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    line-height: 1.4;
  }
</style>
