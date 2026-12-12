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
  const MAX_PHOTOS = 5;

  async function onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    const files = Array.from(input.files).slice(0, MAX_PHOTOS - photos.length);
    for (const file of files) {
      // Validate: image MIME + max 10MB
      if (!file.type.startsWith('image/')) {
        error = 'Only image files allowed';
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        error = 'Photo max 10MB';
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        photos = [...photos, reader.result as string];
      };
      reader.readAsDataURL(file);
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
    placeholder="What's happening?"
    rows={3}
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
      📷 <input type="file" accept="image/*" multiple onchange={onFilesSelected} hidden />
      {photos.length > 0 ? `+${photos.length}` : ''}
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
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 16px;
    background: #fff;
    margin-bottom: 16px;
  }
  textarea {
    width: 100%;
    border: none;
    resize: vertical;
    font-size: 14px;
    font-family: inherit;
    outline: none;
  }
  .char-count {
    text-align: right;
    font-size: 11px;
    color: #999;
    margin-bottom: 8px;
  }
  .photo-previews {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .preview-wrap {
    position: relative;
    width: 80px;
    height: 80px;
  }
  .preview-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 4px;
  }
  .remove {
    position: absolute;
    top: -6px;
    right: -6px;
    background: #333;
    color: white;
    border: none;
    border-radius: 50%;
    width: 20px;
    height: 20px;
    font-size: 12px;
    cursor: pointer;
    line-height: 1;
  }
  .controls {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
  }
  .file-btn {
    background: #f0f0f0;
    border: 1px solid #ddd;
    border-radius: 20px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 14px;
    white-space: nowrap;
  }
  .place-input {
    border: 1px solid #ddd;
    border-radius: 20px;
    padding: 6px 12px;
    font-size: 13px;
    flex: 1;
    min-width: 140px;
  }
  .track-toggle {
    font-size: 13px;
    color: #444;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .submit-btn {
    background: #0066cc;
    color: white;
    border: none;
    border-radius: 20px;
    padding: 6px 16px;
    font-size: 14px;
    cursor: pointer;
    font-weight: 600;
  }
  .submit-btn:disabled {
    background: #ccc;
    cursor: not-allowed;
  }
  .error {
    color: #d32f2f;
    font-size: 13px;
    margin-top: 8px;
  }
</style>
