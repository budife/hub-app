<script lang="ts">
  import { tick } from 'svelte';
  import ReactionPicker from './ReactionPicker.svelte';
  import PlacePicker from './PlacePicker.svelte';

  interface Post {
    id: string;
    userId: string;
    userName?: string;
    avatarUrl?: string | null;
    content: string;
    photos?: string[];
    placeId?: string;
    placeName?: string;
    placeMention?: string;
    placeLat?: number | null;
    placeLng?: number | null;
    trackToCalendar?: boolean;
    createdAt: string;
    updatedAt?: string;
    editedAt?: string;
    replyCount?: number;
  }

  interface Reply {
    id: string;
    postId: string;
    parentId?: string | null;
    userId: string;
    userName?: string;
    avatarUrl?: string | null;
    content: string;
    photos?: string[];
    createdAt: string;
    updatedAt: string;
  }

  interface Props {
    post: Post;
    reactions: Record<string, number>;
    userReactions: string[];
    onReact?: (emoji: string) => void;
    onUnreact?: (emoji: string) => void;
    onDelete?: () => void;
    onEdit?: (updatedPost: Post) => void;
    onReply?: (text: string) => void;
    isOwner?: boolean;
    /** Signed-in user, used for the inline comment bar avatar + placeholder. */
    currentUser?: { id?: string; displayName?: string; username?: string; avatarUrl?: string | null; role?: string } | null;
    /** Server-computed unique-user reaction total (one reaction per user). */
    totalReactionCount?: number;
  }

  let {
    post,
    reactions = {},
    userReactions = [],
    onReact,
    onUnreact,
    onDelete,
    onEdit,
    onReply,
    isOwner = false,
    currentUser = null,
    totalReactionCount = undefined,
  }: Props = $props();

  let replyText = $state('');

  let contentExpanded = $state(false);
  const contentLong = $derived((post.content?.length || 0) > 420);
  let showReplyInput = $state(false);
  let replies = $state<Reply[]>([]);
  let loadingReplies = $state(false);
  // Lightbox-specific replies (for the related post). Separate from post's replies
  // so that opening a reply's photo shows the correct post's comments.
  let lbReplies = $state<Reply[]>([]);
  let lbLoading = $state(false);
  let lbError = $state('');
  const currentReplies = $derived(lightbox ? lbReplies : replies);
  let showReplies = $state(false);
  let replyPhotos = $state<string[]>([]);
  let uploadingReply = $state(false);
  let replyError = $state('');
  let replyFileInput = $state<HTMLInputElement | null>(null);
  // Submit guard: true while POST /replies in flight (blocks Enter + click).
  let submitting = $state(false);

  // ---- Edit post state ----
  let editMode = $state(false);
  let editContent = $state('');
  let editPlaceMention = $state('');
  let editPlaceLat = $state<number | null>(null);
  let editPlaceLng = $state<number | null>(null);
  let editTrackToCalendar = $state(true);
  let editBusy = $state(false);
  let editError = $state('');

  // ---- Edit history modal state ----
  let historyOpen = $state(false);
  let historyLoading = $state(false);
  type HistoryVersion = {
    id: string;
    previousContent: string;
    previousPlace?: string | null;
    previousTrackToCalendar?: boolean | null;
    editedAt: string;
  };
  let historyVersions = $state<HistoryVersion[]>([]);

  // ---- photo collage ----
  // Facebook-style grid: 1 full, 2 side-by-side, 3 = 1 + 2, 4 = 2x2,
  // 5+ = 2 top + 3 bottom with a +N overlay on the last tile.
  const MAX_VISIBLE_PHOTOS = 5;
  let visiblePhotos = $derived((post.photos || []).slice(0, MAX_VISIBLE_PHOTOS));
  let extraCount = $derived(Math.max(0, (post.photos?.length || 0) - MAX_VISIBLE_PHOTOS));
  let photoCount = $derived(Math.min(post.photos?.length || 0, MAX_VISIBLE_PHOTOS));

  // ---- header menu ----
  let menuOpen = $state(false);

  // ---- custom confirm dialog (post & reply delete) ----
  let confirmDelete = $state<{ title: string; message: string; run: () => Promise<void> } | null>(null);
  let confirmDeleting = $state(false);

  function openDeleteConfirm(title: string, message: string, run: () => Promise<void>) {
    confirmDelete = { title, message, run };
    confirmDeleting = false;
  }

  function closeDeleteConfirm() {
    if (confirmDeleting) return;
    confirmDelete = null;
  }

  async function runConfirmedDelete() {
    if (!confirmDelete || confirmDeleting) return;
    confirmDeleting = true;
    try {
      await confirmDelete.run();
    } finally {
      confirmDeleting = false;
      confirmDelete = null;
    }
  }

  function requestDeletePost() {
    menuOpen = false;
    openDeleteConfirm(
      'Hapus Postingan?',
      'Postingan dan foto di dalamnya akan dihapus permanen.',
      async () => {
        await onDelete?.();
      }
    );
  }

  // ---- Edit post handlers ----
  // Edit is owner-only: admins can delete any post but never edit one.
  const isPostOwner = $derived(
    currentUser ? currentUser.id === post.userId : !!isOwner
  );
  const canEdit = $derived(isPostOwner);
  const canDelete = $derived(
    currentUser
      ? currentUser.id === post.userId || currentUser.role === 'admin'
      : !!isOwner
  );

  function normPlace(v?: string | null) {
    return (v || '').replace(/^@/, '').trim();
  }

  // Values of the newer version that replaced historyVersions[i].
  function historyNewer(i: number) {
    if (i === 0) {
      return { content: post.content, place: post.placeMention || null, track: post.trackToCalendar === true };
    }
    const n = historyVersions[i - 1];
    return {
      content: n.previousContent,
      place: n.previousPlace || null,
      track: n.previousTrackToCalendar === true,
    };
  }

  function openEdit() {
    menuOpen = false;
    editContent = post.content;
    editPlaceMention = post.placeMention || '';
    editPlaceLat = post.placeLat ?? null;
    editPlaceLng = post.placeLng ?? null;
    editTrackToCalendar = post.trackToCalendar !== false;
    editError = '';
    editMode = true;
    document.body.style.overflow = 'hidden';
  }

  function closeEdit() {
    if (editBusy) return;
    editMode = false;
    document.body.style.overflow = '';
  }

  async function saveEdit() {
    if (editBusy) return;
    const trimmed = editContent.trim();
    if (!trimmed) {
      editError = 'Konten tidak boleh kosong';
      return;
    }
    editBusy = true;
    editError = '';
    try {
      const res = await fetch(`/api/feed/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          content: trimmed,
          placeMention: editPlaceMention.trim() ? editPlaceMention.trim() : null,
          placeLat: editPlaceLat,
          placeLng: editPlaceLng,
          trackToCalendar: editTrackToCalendar,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Gagal menyimpan perubahan');
      }
      const updated = json.data;
      // Notify parent so list/lightbox/calendar bindings refresh without reload.
      onEdit?.(updated);
      // Update local lightbox content if open for this post.
      if (lightbox && !lightbox.isReply) {
        lightbox = {
          ...lightbox,
          content: updated.content,
          placeName: updated.placeMention ? updated.placeMention.replace(/^@/, '') : lightbox.placeName,
        };
      }
      editMode = false;
      document.body.style.overflow = '';
    } catch (e: any) {
      editError = e.message || 'Gagal menyimpan perubahan';
    } finally {
      editBusy = false;
    }
  }

  // ---- Edit history handlers ----
  async function openHistory() {
    menuOpen = false;
    historyOpen = true;
    document.body.style.overflow = 'hidden';
    if (historyVersions.length === 0) {
      historyLoading = true;
      try {
        const res = await fetch(`/api/feed/${post.id}/edit-history`, { credentials: 'include' });
        const json = await res.json();
        if (res.ok) historyVersions = json.data || [];
      } catch {
        /* non-critical */
      } finally {
        historyLoading = false;
      }
    }
  }

  function closeHistory() {
    historyOpen = false;
    document.body.style.overflow = '';
  }

  // lightbox
  let lbFileInput = $state<HTMLInputElement | null>(null);

  interface LightboxState {
    photos: string[];
    index: number;
    authorName: string;
    avatarUrl?: string | null;
    createdAt: string;
    content: string;
    placeName?: string;
    reactionsLabel?: string;
    repliesCount?: number;
    isReply?: boolean;
  }
  let lightbox = $state<LightboxState | null>(null);

  function openLightbox(state: LightboxState) {
    lightbox = state;
    showReplies = true;
    // Load comments for the related post (not the reply photo's post).
    if (lbReplies.length === 0 && !lbLoading) loadLightboxReplies();
    document.body.style.overflow = 'hidden';
  }

  const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];
  const MAX_REPLY_MB = 10;

  let initials = $derived(
    (post.userName || '?')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
  );

  function initialsFor(reply: Reply) {
    return (reply.userName || '?')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  let placeLabel = $derived(
    post.placeMention ? post.placeMention.replace(/^@/, '') : post.placeId ? 'Tempat' : ''
  );

  // Tokens belonging to the place mention (e.g. "Warung Kopi" -> warung kopi,
  // warung) must not be linkified as @usernames in the post body.
  let placeExclusions = $derived.by(() => {
    if (!placeLabel) return [] as string[];
    const l = placeLabel.toLowerCase();
    return [l, ...l.split(/\s+/).filter(Boolean)];
  });

  let reactionSummary = $derived(
    EMOJIS.filter((e) => (reactions[e] || 0) > 0)
      .map((e) => `${e} ${reactions[e]}`)
      .join(' · ')
  );

  function openReplyBox() {
    if (!showReplies) {
      showReplies = true;
      loadReplies();
    }
  }

  // ---- mention parsing ----
  /**
   * Split a text into segments of plain text and @mentions.
   * mentionPattern must match a username with + or - or . included.
   */
  function contentParts(
    text: string,
    excludeMentions: string[] = []
  ) {
    const parts: { type: 'text' | 'mention'; value: string }[] = [];
    const re = /@([A-Za-z0-9_.+-]{3,50})/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m.index > last) {
        parts.push({ type: 'text', value: text.slice(last, m.index) });
      }
      const name = m[1];
      if (!excludeMentions.includes(name.toLowerCase())) {
        parts.push({ type: 'mention', value: name });
      } else {
        parts.push({ type: 'text', value: m[0] });
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) {
      parts.push({ type: 'text', value: text.slice(last) });
    }
    return parts;
  }

  // ---- nested / chain reply state ----
  let replyTarget = $state<Reply | null>(null);
  let nestedText = $state('');
  let nestedPhotos = $state<string[]>([]);
  let nestedSubmitting = $state(false);
  let nestedFileInput = $state<HTMLInputElement | null>(null);
  let nestedError = $state('');

  function focusNestedEditor() {
    void tick().then(() => {
      const el = document.querySelector('.lb-panel .nested-composer .cb-field') as HTMLElement | null;
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center' });
    });
  }

  function startNestedReply(reply: Reply) {
    if (replyTarget?.id === reply.id) {
      // Toggle off
      replyTarget = null;
      nestedText = '';
      nestedPhotos = [];
      nestedError = '';
      return;
    }
    replyTarget = reply;
    nestedText = `@${reply.userName || 'user'} `;
    nestedPhotos = [];
    nestedError = '';
    focusNestedEditor();
  }

  function cancelNestedReply() {
    replyTarget = null;
    nestedText = '';
    nestedPhotos = [];
    nestedError = '';
  }

  async function sendNestedReply() {
    if (!replyTarget || nestedSubmitting) return;
    const text = nestedText.trim();
    if (!text && nestedPhotos.length === 0) return;
    const photos = [...nestedPhotos];
    const target = replyTarget;
    const parentId = target.id;
    nestedText = '';
    nestedPhotos = [];
    replyTarget = null;
    nestedSubmitting = true;
    nestedError = '';

    try {
      const res = await fetch(`/api/feed/${post.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: text, photos, parentId }),
      });
      if (res.ok) {
        const data = await res.json();
        const created = data.data;
        if (created && !replies.some((r) => r.id === created.id)) {
          replies = [...replies, created];
        }
        if (lightbox) loadLightboxReplies();
        onReply?.(text);
      } else {
        nestedText = text;
        nestedPhotos = photos;
        replyTarget = target;
        try {
          const body = await res.json();
          nestedError = body?.error?.message || 'Gagal mengirim balasan';
        } catch {
          nestedError = 'Gagal mengirim balasan';
        }
      }
    } catch {
      nestedText = text;
      nestedPhotos = photos;
      replyTarget = target;
      nestedError = 'Gagal mengirim balasan (network)';
    } finally {
      nestedSubmitting = false;
    }
  }

  function nestedRemovePhoto(i: number) {
    nestedPhotos = nestedPhotos.filter((_, idx) => idx !== i);
  }

  async function nestedCompress(file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    if (file.type === 'image/gif') return dataUrl;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = dataUrl;
    });
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  async function onNestedFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || !replyTarget) return;
    // No hard cap: compress and append
    for (const file of Array.from(input.files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        nestedPhotos = [...nestedPhotos, await nestedCompress(file)];
      } catch {
        nestedError = 'Gagal memproses foto';
      }
    }
    input.value = '';
  }

  /** Helpers to get flat replies into a tree. */
  function topLevelReplies() {
    const src = lightbox ? currentReplies : replies;
    return src.filter((r) => !r.parentId);
  }
  function childrenOf(parentId: string) {
    const src = lightbox ? currentReplies : replies;
    return src.filter((r) => r.parentId === parentId);
  }

  async function loadReplies() {
    loadingReplies = true;
    try {
      const res = await fetch(`/api/feed/${post.id}/replies`);
      if (res.ok) {
        const data = await res.json();
        replies = data.data || [];
      }
    } catch (err) {
      console.error('Failed to load replies:', err);
    } finally {
      loadingReplies = false;
    }
  }

  async function loadLightboxReplies() {
    if (!lightbox) return;
    // Determine the parent post id. When opened from a reply photo, the lightbox
    // has isReply=true; we need the post id of the parent (lightbox.postId not stored).
    // We use the current post.id (this component instance). That's correct because
    // each FeedPost instance handles one post and its lightbox.
    lbLoading = true;
    lbError = '';
    try {
      const res = await fetch(`/api/feed/${post.id}/replies`);
      if (res.ok) {
        const data = await res.json();
        lbReplies = data.data || [];
      } else {
        lbError = 'Gagal memuat komentar';
      }
    } catch {
      lbError = 'Gagal memuat komentar (network)';
    } finally {
      lbLoading = false;
    }
  }

  function formatDate(date: string) {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  }

  function formatFullDate(date: string) {
    return new Date(date).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function compressImage(file: File, maxDim = 1200): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });

    if (file.type === 'image/gif') return dataUrl;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = dataUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  async function onReplyFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;
    const files = Array.from(input.files);
    input.value = '';
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        replyError = 'Only images/GIFs allowed';
        continue;
      }
      if (file.size > MAX_REPLY_MB * 1024 * 1024) {
        replyError = 'Photo max 10MB';
        continue;
      }
      try {
        uploadingReply = true;
        const compressed = await compressImage(file);
        replyPhotos = [...replyPhotos, compressed];
      } catch {
        replyError = 'Failed to process image';
      } finally {
        uploadingReply = false;
      }
    }
  }

  function removeReplyPhoto(index: number) {
    replyPhotos = replyPhotos.filter((_, i) => i !== index);
  }

  async function sendReply() {
    if (submitting || uploadingReply) return;

    const mention = `@${post.userName || 'user'}`;
    const text = replyText.trim() || (replyPhotos.length ? mention : '');
    if (!text && replyPhotos.length === 0) return;

    const photos = [...replyPhotos];
    replyText = '';
    replyPhotos = [];
    replyError = '';
    submitting = true;

    try {
      const res = await fetch(`/api/feed/${post.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: text, photos }),
      });
      if (res.ok) {
        const data = await res.json();
        // Server returns the created reply (single object). Merge with dedupe.
        const created = data.data;
        if (created) {
          const newReplies = [...replies];
          // Dedupe by id (optimistic vs server, or realtime event)
          if (!newReplies.some((r) => r.id === created.id)) {
            newReplies.push(created);
          }
          replies = newReplies;
          if (lightbox) loadLightboxReplies();
        }
        onReply?.(text);
      } else {
        // restore draft
        replyText = text;
        replyPhotos = photos;
        let msg = 'Failed to send reply';
        try {
          const body = await res.json();
          msg = body?.error?.message || msg;
        } catch {}
        replyError = msg;
      }
    } catch (err) {
      console.error('Failed to send reply:', err);
      replyText = text;
      replyPhotos = photos;
      replyError = 'Failed to send reply (network)';
    } finally {
      submitting = false;
    }
  }

  // ---- action bar ----
  // Server tells us the unique-user total; fall back to summing emoji counts
  // (valid because there is now exactly one reaction per user per post).
  let totalReactions = $derived(
    typeof totalReactionCount === 'number' && totalReactionCount >= 0
      ? totalReactionCount
      : Object.values(reactions).reduce((n, v) => n + (v || 0), 0)
  );
  let likedByMe = $derived(userReactions.length > 0);
  let meName = $derived(currentUser?.displayName || currentUser?.username || 'kamu');
  let meInitials = $derived(
    (meName || '?')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
  );
  let commentInput = $state<HTMLInputElement | null>(null);

  // ---- reaction picker (hover on desktop, long-press on touch) ----
  let pickerOpen = $state(false);
  let hoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
  let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
  let longPressTimer: ReturnType<typeof setTimeout> | null = null;
  // True once a touch long-press fired, so the following click doesn't also like.
  let longPressFired = false;

  /** Desktop: brief hover delay, then show the emoji popup. */
  function onLikeHoverStart() {
    if (hoverCloseTimer) {
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = null;
    }
    if (pickerOpen || hoverOpenTimer) return;
    hoverOpenTimer = setTimeout(() => {
      pickerOpen = true;
      hoverOpenTimer = null;
    }, 140);
  }

  function onLikeHoverEnd() {
    if (hoverOpenTimer) {
      clearTimeout(hoverOpenTimer);
      hoverOpenTimer = null;
    }
    if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
    hoverCloseTimer = setTimeout(() => {
      pickerOpen = false;
      hoverCloseTimer = null;
    }, 180);
  }

  function cancelLongPress() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  /** Mobile: 320ms hold opens the emoji popup and suppresses text selection. */
  function onLikePointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    cancelLongPress();
    longPressFired = false;
    longPressTimer = setTimeout(() => {
      longPressFired = true;
      pickerOpen = true;
      longPressTimer = null;
    }, 320);
  }

  function onLikeClick() {
    // A long-press already opened the picker; swallow the trailing click.
    if (longPressFired) {
      longPressFired = false;
      pickerOpen = false;
      return;
    }
    pickerOpen = false;
    toggleLike();
  }

  function toggleLike() {
    if (submitting) return;
    if (userReactions.includes('👍')) onUnreact?.('👍');
    else onReact?.('👍');
  }

  let reactAnim = $state(false);
  let animTimer: ReturnType<typeof setTimeout> | undefined;

  function pulseReaction() {
    reactAnim = false;
    if (animTimer) clearTimeout(animTimer);
    queueMicrotask(() => {
      reactAnim = true;
      animTimer = setTimeout(() => (reactAnim = false), 350);
    });
  }

  /** Comment total: server count on first render, live list once loaded. */
  let commentCount = $derived(Math.max(replies.length, post.replyCount || 0));

  async function deleteReply(reply: Reply) {
    try {
      const res = await fetch(`/api/feed/${post.id}/replies/${reply.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Gagal menghapus komentar');
      replies = replies.filter((r) => r.id !== reply.id);
      if (lightbox) loadLightboxReplies();
    } catch (err: any) {
      replyError = err.message || 'Gagal menghapus komentar';
      throw err;
    }
  }

  function requestDeleteReply(reply: Reply) {
    openDeleteConfirm(
      'Hapus Komentar?',
      'Komentar dan foto di dalamnya akan dihapus permanen.',
      async () => {
        await deleteReply(reply);
      }
    );
  }

  function focusComment() {
    if (submitting) return;
    openReplyBox();
    showReplyInput = true;
    commentInput?.focus();
  }

  function onCommentKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey) return;
    // Prevent default before submit to avoid Enter firing click + key handler twice.
    e.preventDefault();
    if (submitting) return;
    sendReply();
  }

  // ---- lightbox ----
  function closeLightbox() {
    lightbox = null;
    document.body.style.overflow = '';
  }

  function stepLightbox(delta: number) {
    if (!lightbox) return;
    const lb = lightbox;
    const n = lb.photos.length;
    lightbox = { ...lb, index: (lb.index + delta + n) % n };
  }

  function openPostPhoto(index: number) {
    if (!post.photos?.length) return;
    openLightbox({
      photos: [...post.photos],
      index,
      authorName: post.userName || 'Unknown',
      avatarUrl: post.avatarUrl,
      createdAt: post.createdAt,
      content: post.content,
      placeName: placeLabel,
      reactionsLabel: reactionSummary || undefined,
      repliesCount: replies.length,
    });
  }

  /** Thumbnail click: jump straight to that photo (index, not delta). */
  function goLightbox(index: number) {
    if (!lightbox) return;
    lightbox = { ...lightbox, index };
  }

  function openReplyPhoto(reply: Reply, index: number) {
    if (!reply.photos?.length) return;
    openLightbox({
      photos: [...reply.photos],
      index,
      authorName: reply.userName || 'Unknown',
      avatarUrl: reply.avatarUrl,
      createdAt: reply.createdAt,
      content: reply.content || 'Foto balasan',
      reactionsLabel: undefined,
      repliesCount: undefined,
      isReply: true,
    });
  }

  $effect(() => {
    if (!menuOpen) return;
    const close = () => (menuOpen = false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  });

  $effect(() => {
    if (!pickerOpen) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.like-wrap')) pickerOpen = false;
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  });

  $effect(() => {
    if (!menuOpen) return;
    const close = () => (menuOpen = false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  });

  $effect(() => {
    if (!lightbox) return;
    const handler = (e: KeyboardEvent) => {
      if (!lightbox) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
</script>

{#snippet replyNode(reply: Reply, depth: number)}
          {@const isOwner = currentUser?.id && reply.userId === currentUser.id}
          <div class="reply-item" data-depth={depth}>
            {#if reply.avatarUrl}
              <a href={`/${reply.userName || ''}`} tabindex="-1" aria-hidden="true" class="reply-avatar-link">
                <img class="reply-avatar avatar-img" src={reply.avatarUrl} alt={reply.userName || 'author'} />
              </a>
            {:else}
              <a href={`/${reply.userName || ''}`} tabindex="-1" aria-hidden="true" class="reply-avatar-link">
                <div class="reply-avatar avatar-fallback">{initialsFor(reply)}</div>
              </a>
            {/if}
            <div class="reply-body">
              <div class="reply-bubble">
                <a class="reply-author" href={`/${reply.userName || ''}`}>{reply.userName || 'Unknown'}</a>
                {#if reply.content}
                  <span class="reply-text">
                    {#each contentParts(reply.content) as part (part.value + part.type)}
                      {#if part.type === 'mention'}
                        <a class="mention" href={`/${part.value}`}>@{part.value}</a>
                      {:else}
                        {part.value}
                      {/if}
                    {/each}
                  </span>
                {/if}
              </div>
              {#if reply.photos && reply.photos.length > 0}
                <div class="reply-photos">
                  {#each reply.photos as photo, i (photo)}
                    <button class="photo-btn" onclick={() => openReplyPhoto(reply, i)} type="button">
                      <img src={photo} alt="reply" class="photo" loading="lazy" />
                    </button>
                  {/each}
                </div>
              {/if}
              <div class="reply-footer">
                <span class="reply-time">{formatDate(reply.createdAt)}</span>
                <button class="reply-action" onclick={() => startNestedReply(reply)} aria-label={`Balas ${reply.userName}`}>Balas</button>
                {#if isOwner}
                  <button class="reply-delete" onclick={() => requestDeleteReply(reply)} title="Hapus komentar">Hapus</button>
                {/if}
              </div>

              {#if replyTarget?.id === reply.id}
                <div class="nested-composer">
                  <div class="nested-header">
                    Balas ke <strong>@{replyTarget.userName || ''}</strong>
                    <button class="nested-cancel" onclick={cancelNestedReply} type="button" aria-label="Batal">×</button>
                  </div>
                  {#if nestedPhotos.length > 0}
                    <div class="reply-previews">
                      {#each nestedPhotos as photo, i (photo)}
                        <div class="reply-preview">
                          <img src={photo} alt="preview" />
                          <button class="reply-preview-remove" onclick={() => nestedRemovePhoto(i)} aria-label="Hapus foto">×</button>
                        </div>
                      {/each}
                    </div>
                  {/if}
                  <div class="nested-input-row">
                    <button class="cb-icon" type="button" aria-label="Lampirkan foto"
                      onclick={() => nestedFileInput?.click()}>
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
                    </button>
                    <input bind:this={nestedFileInput} type="file" accept="image/*" multiple hidden onchange={onNestedFilesSelected} />
                    <input
                      class="cb-field"
                      type="text"
                      bind:value={nestedText}
                      placeholder={`Tulis balasan ke @${replyTarget.userName || 'user'}...`}
                      disabled={nestedSubmitting}
                      onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!nestedSubmitting) sendNestedReply(); } }}
                    />
                    {#if nestedText.trim() || nestedPhotos.length > 0}
                      <button class="cb-send" type="button" aria-label="Kirim balasan"
                        disabled={nestedSubmitting} onclick={sendNestedReply}>
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                      </button>
                    {/if}
                  </div>
                  {#if nestedError}
                    <div class="reply-error">{nestedError}</div>
                  {/if}
                </div>
              {/if}

              {#if childrenOf(reply.id).length > 0}
                <div class="reply-children">
                  {#each childrenOf(reply.id) as child (child.id)}
                    {@render replyNode(child, depth + 1)}
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        {/snippet}

<article class="feed-post">
  <header class="post-header">
    <div class="author-info">
      {#if post.avatarUrl}
        <a href={`/${post.userName}`} tabindex="-1" aria-hidden="true">
          <img class="avatar avatar-img" src={post.avatarUrl} alt={post.userName || 'author'} />
        </a>
      {:else}
        <a href={`/${post.userName}`} tabindex="-1" aria-hidden="true">
          <div class="avatar">{initials}</div>
        </a>
      {/if}
      <div class="author-meta">
        <div class="author-row">
          <a class="author" href={`/${post.userName}`}>{post.userName || 'Unknown'}</a>
        </div>
        <div class="meta-row">
          <time class="timestamp" datetime={post.createdAt}>{formatDate(post.createdAt)}</time>
          {#if post.editedAt}
            <span class="meta-sep">·</span>
            <button
              class="edit-badge"
              type="button"
              onclick={(e) => { e.stopPropagation(); openHistory(); }}
              title="Lihat riwayat edit"
            >Diedit</button>
          {/if}
          {#if post.trackToCalendar}
            <span class="meta-sep">·</span>
            <span class="meta-item" title="Tersimpan ke kalender">
              <svg class="meta-icon" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
              Agenda
            </span>
          {/if}
          {#if placeLabel}
            <span class="meta-sep">·</span>
            {#if post.placeId}
              <a class="meta-item meta-link" href={`/map?place_id=${post.placeId}`}>
                <svg class="meta-icon" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                @{placeLabel}
              </a>
            {:else}
              <span class="meta-item">
                <svg class="meta-icon" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                @{placeLabel}
              </span>
            {/if}
          {/if}
        </div>
      </div>
    </div>
    {#if canEdit || canDelete}
      <div class="menu-wrap">
        <button class="menu-btn" onclick={(e) => { e.stopPropagation(); menuOpen = !menuOpen; }} aria-label="Post menu" title="Menu">⋯</button>
        {#if menuOpen}
          <div class="menu-pop" role="menu">
            {#if canEdit}
              <button class="menu-item" onclick={openEdit} role="menuitem">Edit post</button>
            {/if}
            {#if post.editedAt}
              <button class="menu-item" onclick={openHistory} role="menuitem">Lihat riwayat edit</button>
            {/if}
            {#if canDelete}
              <button class="menu-item danger" onclick={requestDeletePost} role="menuitem">Hapus post</button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  </header>

  <div class="post-content" class:clamped={contentLong && !contentExpanded}>
    {#each contentParts(post.content, placeExclusions) as part (part.value + ':' + String(part.type))}
      {#if part.type === 'mention'}
        <a class="mention" href={`/${part.value}`}>@{part.value}</a>
      {:else}
        {part.value}
      {/if}
    {/each}
  </div>
  {#if contentLong}
    <button class="readmore" type="button" onclick={() => (contentExpanded = !contentExpanded)} aria-expanded={contentExpanded}>
      {contentExpanded ? 'Sembunyikan' : 'Baca lebih lanjut'}
    </button>
  {/if}

  {#if post.photos && post.photos.length > 0}
    <div class="photo-grid" data-count={photoCount}>
      {#each visiblePhotos as photo, i}
        <button
          class="photo-cell"
          onclick={() => openPostPhoto(i)}
          type="button"
          aria-label={`Foto ${i + 1} dari ${post.photos.length}`}
        >
          <img src={photo} alt={`Foto ${i + 1}`} loading="lazy" />
          {#if i === 4 && extraCount > 0}
            <span class="more-overlay">+{extraCount}</span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  <footer class="post-actions">
    <div class="action-row" role="group" aria-label="Post actions">
      <div
        class="like-wrap"
        onmouseenter={onLikeHoverStart}
        onmouseleave={onLikeHoverEnd}
      >
        <button
          class="action-btn like"
          class:active={likedByMe}
          onclick={onLikeClick}
          onpointerdown={onLikePointerDown}
          onpointerup={cancelLongPress}
          onpointercancel={cancelLongPress}
          oncontextmenu={(e) => e.preventDefault()}
          title={likedByMe ? 'Batalkan suka' : 'Suka (tahan untuk emoji lain)'}
          aria-pressed={likedByMe}
          aria-expanded={pickerOpen}
          aria-haspopup="menu"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v10" /><path d="M7 10c0-1.5 1-3 2.5-3s2 1.5 2 3" /><path d="M11.5 7c1.5-1.5 3-1.5 4.5 0v4" /><path d="M16 7c1.5-1.5 3-1.5 4.5 0v11a2.5 2.5 0 0 1-2.5 2.5h-10A2.5 2.5 0 0 1 3 18v-9" /></svg>
          <span class="action-count" class:pop={reactAnim}>{totalReactions || ''}</span>
          <span class="action-label">Suka</span>
        </button>

        <ReactionPicker
          bind:open={pickerOpen}
          onReact={(emoji) => { pulseReaction(); onReact?.(emoji); }}
          onUnreact={(emoji) => { pulseReaction(); onUnreact?.(emoji); }}
          {userReactions}
          {reactions}
        />
      </div>

      <button class="action-btn" onclick={focusComment} title="Komentar">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4c-1 0-2-.1-2.9-.5L4 21l1.5-5.2A8.4 8.4 0 1 1 21 11.5z" /></svg>
        <span class="action-label">{commentCount} Komentar</span>
      </button>
    </div>

    <div class="comment-bar">
      {#if currentUser?.avatarUrl}
        <img class="cb-avatar avatar-img" src={currentUser.avatarUrl} alt={meName} />
      {:else}
        <div class="cb-avatar cb-fallback">{meInitials}</div>
      {/if}
      <div class="cb-input">
        <input
          class="cb-field"
          type="text"
          bind:this={commentInput}
          bind:value={replyText}
          placeholder={`Tulis komentar sebagai ${meName}...`}
          disabled={submitting}
          onfocus={openReplyBox}
          onclick={openReplyBox}
          onkeydown={onCommentKey}
        />
        <button
          class="cb-icon"
          type="button"
          aria-label="Lampirkan foto"
          title="Lampirkan foto"
          onclick={() => replyFileInput?.click()}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
        </button>
        {#if replyText.trim() || replyPhotos.length > 0}
          <button
            class="cb-send"
            type="button"
            aria-label="Kirim komentar"
            disabled={submitting || uploadingReply}
            title="Kirim"
            onclick={sendReply}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
          </button>
        {/if}
      </div>
      <input
        bind:this={replyFileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onchange={onReplyFilesSelected}
      />
    </div>

    {#if replyPhotos.length > 0}
      <div class="reply-previews">
        {#each replyPhotos as photo, i}
          <div class="reply-preview">
            <img src={photo} alt="reply preview" />
            <button class="reply-preview-remove" onclick={() => removeReplyPhoto(i)} aria-label="Hapus foto">×</button>
          </div>
        {/each}
      </div>
    {/if}

    {#if replyError}
      <div class="reply-error">{replyError}</div>
    {/if}
  </footer>

  

      {#if showReplies}
    {#if replies.length > 0}
      <div class="replies-section">
        
        {#each topLevelReplies() as reply (reply.id)}
          {@render replyNode(reply, 0)}
        {/each}
      </div>
    {/if}
  {/if}
</article>

{#if confirmDelete}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="confirm-backdrop" onclick={closeDeleteConfirm} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="confirm-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div class="confirm-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M10.3 3.6 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      </div>
      <h3 class="confirm-title" id="confirm-title">{confirmDelete.title}</h3>
      <p class="confirm-text">{confirmDelete.message}</p>
      <div class="confirm-actions">
        <button class="confirm-btn cancel" type="button" onclick={closeDeleteConfirm} disabled={confirmDeleting}>Batal</button>
        <button class="confirm-btn danger" type="button" onclick={runConfirmedDelete} disabled={confirmDeleting}>
          {#if confirmDeleting}
            <span class="spinner" aria-hidden="true"></span>
            Menghapus…
          {:else}
            Hapus
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if editMode}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="modal-backdrop" onclick={closeEdit} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="edit-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-title"
    >
      <header class="edit-head">
        <h3 id="edit-title">Edit post</h3>
        <button class="edit-close" type="button" onclick={closeEdit} aria-label="Tutup" disabled={editBusy}>×</button>
      </header>
      <textarea
        class="edit-textarea"
        bind:value={editContent}
        maxlength={500}
        rows={5}
        placeholder="Tulis sesuatu..."
      ></textarea>
      <div class="edit-charcount">{editContent.length}/500</div>
      <div class="edit-controls">
        <PlacePicker
          bind:value={editPlaceMention}
          bind:lat={editPlaceLat}
          bind:lng={editPlaceLng}
          placeholder="@Place (opsional)"
        />
        <label class="edit-track">
          <input type="checkbox" bind:checked={editTrackToCalendar} />
          Track to calendar
        </label>
      </div>
      {#if editError}
        <p class="edit-error">{editError}</p>
      {/if}
      <div class="edit-actions">
        <button class="edit-btn cancel" type="button" onclick={closeEdit} disabled={editBusy}>Batal</button>
        <button class="edit-btn save" type="button" onclick={saveEdit} disabled={editBusy || !editContent.trim()}>
          {#if editBusy}
            <span class="spinner" aria-hidden="true"></span>
            Menyimpan…
          {:else}
            Simpan
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if historyOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="modal-backdrop" onclick={closeHistory} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="history-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-title"
    >
      <header class="history-head">
        <h3 id="history-title">Riwayat Edit</h3>
        <button class="edit-close" type="button" onclick={closeHistory} aria-label="Tutup">×</button>
      </header>
      <div class="history-body">
        <section class="history-current">
          <div class="history-badge">Terbaru</div>
          <p class="history-text">{post.content}</p>
          <div class="history-meta">
            <span class="history-chip" class:on={!!normPlace(post.placeMention)}>
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
              {normPlace(post.placeMention) ? '@' + normPlace(post.placeMention) : 'Tanpa lokasi'}
            </span>
            <span class="history-chip" class:on={post.trackToCalendar === true}>
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
              {post.trackToCalendar === true ? 'Tracked to calendar' : 'Tidak di kalender'}
            </span>
          </div>
          {#if post.editedAt}
            <time class="history-time">{formatFullDate(post.editedAt)}</time>
          {/if}
        </section>
        {#if historyLoading}
          <p class="history-empty">Memuat riwayat…</p>
        {:else if historyVersions.length === 0}
          <p class="history-empty">Belum ada versi sebelumnya.</p>
        {:else}
          {#each historyVersions as version, i (version.id)}
            {@const newer = historyNewer(i)}
            {@const placeChanged = normPlace(version.previousPlace) !== normPlace(newer.place)}
            {@const trackChanged = (version.previousTrackToCalendar === true) !== newer.track}
            {@const contentChanged = version.previousContent !== newer.content}
            <section class="history-item">
              <div class="history-meta">
                <span class="history-chip" class:changed={placeChanged}>
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                  {normPlace(version.previousPlace) ? '@' + normPlace(version.previousPlace) : 'Tanpa lokasi'}
                </span>
                <span class="history-chip" class:changed={trackChanged}>
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
                  {version.previousTrackToCalendar === true ? 'Tracked to calendar' : 'Tidak di kalender'}
                </span>
              </div>
              <p class="history-text" class:changed-text={contentChanged}>{version.previousContent}</p>
              <time class="history-time">{formatFullDate(version.editedAt)}</time>
            </section>
          {/each}
        {/if}
      </div>
    </div>
  </div>
{/if}

{#if lightbox}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="lightbox" onclick={closeLightbox} role="dialog" aria-modal="true" aria-label="Photo viewer">
    <div class="lightbox-card" onclick={(e) => e.stopPropagation()}>
      <button class="lb-close" onclick={closeLightbox} aria-label="Close">×</button>

      <div class="lb-photo">
        <div class="lb-stage">
          {#key lightbox.index}
            <img class="lb-img" src={lightbox.photos[lightbox.index]} alt={`Foto ${lightbox.index + 1}`} />
          {/key}
        </div>

        {#if lightbox.photos.length > 1}
          <button class="nav-arrow lb-arrow left" onclick={() => stepLightbox(-1)} type="button" aria-label="Previous photo">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <button class="nav-arrow lb-arrow right" onclick={() => stepLightbox(1)} type="button" aria-label="Next photo">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        {/if}
        <div class="lb-counter">{lightbox.index + 1} / {lightbox.photos.length}</div>

        {#if lightbox.photos.length > 1}
          <div class="lb-thumbs" role="tablist" aria-label="Pilih foto">
            {#each lightbox.photos as photo, i (photo + i)}
              <button
                class="lb-thumb"
                class:on={i === lightbox.index}
                type="button"
                role="tab"
                aria-selected={i === lightbox.index}
                aria-label={`Foto ${i + 1}`}
                onclick={() => goLightbox(i)}
              >
                <img src={photo} alt={`thumb ${i + 1}`} />
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <aside class="lb-panel">
        <div class="lb-author">
          {#if lightbox.avatarUrl}
            <img class="lb-avatar avatar-img" src={lightbox.avatarUrl} alt={lightbox.authorName} />
          {:else}
            <div class="lb-avatar avatar-fallback">{(lightbox.authorName || '?').slice(0, 2).toUpperCase()}</div>
          {/if}
          <div>
            <div class="lb-name">{lightbox.authorName}</div>
            <div class="lb-time">{formatFullDate(lightbox.createdAt)}</div>
          </div>
        </div>

        {#if lightbox.content}
          <p class="lb-content">{lightbox.content}</p>
        {/if}

        {#if lightbox.placeName}
          <div class="lb-row">
            <span class="lb-row-icon">📍</span>
            <span>{lightbox.placeName}</span>
          </div>
        {/if}

        <div class="lb-reactions">
          <button
            class="lb-like"
            class:active={likedByMe}
            type="button"
            onclick={toggleLike}
            aria-pressed={likedByMe}
            title={likedByMe ? 'Batalkan suka' : 'Suka'}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 22V11" /><path d="M2 13.5A2.5 2.5 0 0 1 4.5 11H7v11H4.5A2.5 2.5 0 0 1 2 19.5v-6z" /><path d="M7 11l4.2-8.4A2 2 0 0 1 13 1.6l.8.4a2 2 0 0 1 1.1 2.3L14 8h5.2a2.8 2.8 0 0 1 2.8 3.3l-1 6.2A3 3 0 0 1 18 20H7" /></svg>
            <span>Suka</span>
            {#if totalReactions > 0}<span class="lb-like-count">{totalReactions}</span>{/if}
          </button>
          <span class="lb-comment-total">{lbLoading ? 'Memuat…' : `${lbReplies.length} komentar`}</span>
        </div>

        <div class="lb-comments">
          {#if lbLoading && lbReplies.length === 0}
            <p class="lb-empty">Memuat komentar…</p>
          {:else if lbError}
            <p class="lb-empty error">{lbError}</p>
          {:else if lbReplies.length === 0}
            <p class="lb-empty">Belum ada komentar. Jadilah yang pertama.</p>
          {:else}
            {#each lbReplies.filter((r) => !r.parentId) as reply (reply.id)}
              {@render replyNode(reply, 0)}
            {/each}
          {/if}
        </div>

        {#if replyPhotos.length > 0}
          <div class="reply-previews lb-previews">
            {#each replyPhotos as photo, i (photo + i)}
              <div class="reply-preview">
                <img src={photo} alt="preview" />
                <button class="reply-preview-remove" onclick={() => removeReplyPhoto(i)} aria-label="Hapus foto">×</button>
              </div>
            {/each}
          </div>
        {/if}

        {#if replyError}
          <div class="reply-error">{replyError}</div>
        {/if}

        <div class="lb-composer">
          {#if currentUser?.avatarUrl}
            <img class="cb-avatar avatar-img" src={currentUser.avatarUrl} alt={meName} />
          {:else}
            <div class="cb-avatar cb-fallback">{meInitials}</div>
          {/if}
          <div class="cb-input">
            <input
              class="cb-field"
              type="text"
              bind:value={replyText}
              placeholder={`Tulis komentar sebagai ${meName}...`}
              disabled={submitting}
              onfocus={openReplyBox}
              onkeydown={onCommentKey}
            />
            <button class="cb-icon" type="button" aria-label="Lampirkan foto" title="Lampirkan foto" onclick={() => lbFileInput?.click()}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
            </button>
            {#if replyText.trim() || replyPhotos.length > 0}
              <button class="cb-send" type="button" aria-label="Kirim komentar" disabled={submitting || uploadingReply} onclick={sendReply}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
              </button>
            {/if}
          </div>
          <input bind:this={lbFileInput} type="file" accept="image/*" multiple hidden onchange={onReplyFilesSelected} />
        </div>
      </aside>
    </div>
  </div>
{/if}

<style>
  .feed-post {
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    background: linear-gradient(135deg, var(--bg-elevated) 0%, rgba(var(--accent-rgb), 0.015) 100%);
    box-shadow: 0 1px 2px rgba(var(--accent-rgb), 0.08), var(--shadow-soft);
    transition: box-shadow var(--dur) var(--ease), border-color var(--dur) var(--ease);
  }

  .feed-post:hover {
    box-shadow: 0 2px 6px rgba(var(--accent-rgb), 0.12), var(--shadow-strong);
    border-color: rgba(var(--accent-rgb), 0.3);
  }

  .post-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
  }

  .author-info {
    display: flex;
    gap: 12px;
    align-items: center;
    min-width: 0;
  }

  .avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: #ffffff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    flex-shrink: 0;
    user-select: none;
  }

  .avatar-img {
    object-fit: cover;
    border: 1px solid var(--border);
  }

  .author-meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .author-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .meta-row {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-wrap: wrap;
    font-size: 12px;
    line-height: 1.3;
    color: var(--text-muted);
    min-width: 0;
  }

  .meta-item {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-weight: 500;
    color: var(--text-muted);
  }

  .meta-icon {
    color: #2563eb;
    flex-shrink: 0;
  }

  .meta-sep {
    color: var(--text-dim);
    flex-shrink: 0;
  }

  .meta-link {
    text-decoration: none;
  }

  .meta-link:hover {
    color: #2563eb;
    text-decoration: underline;
  }

  .author {
    font-weight: 600;
    font-size: 14px;
    color: var(--text);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-decoration: none;
  }

  .author:hover {
    text-decoration: underline;
  }

  .timestamp {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.3;
    white-space: nowrap;
  }

  .menu-wrap {
    position: relative;
    flex-shrink: 0;
    margin-left: auto;
  }

  .menu-btn {
    background: none;
    border: none;
    font-size: 20px;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    line-height: 1;
    cursor: pointer;
    color: var(--text-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .menu-btn:hover {
    background: #f1f5f9;
    color: #2563eb;
  }

  .menu-pop {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 30;
    min-width: 150px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 4px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
  }

  .menu-item {
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    border-radius: 7px;
    padding: 8px 10px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    color: var(--text);
    transition: background var(--dur-fast) var(--ease);
  }

  .menu-item:hover {
    background: #f1f5f9;
  }

  .menu-item.danger {
    color: #dc2626;
  }

  .menu-item.danger:hover {
    background: #fee2e2;
  }

  .post-content {
    margin-bottom: 14px;
    font-size: 15px;
    line-height: 1.6;
    color: var(--text);
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .post-content.clamped {
    display: -webkit-box;
    -webkit-line-clamp: 6;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-bottom: 4px;
  }

  .readmore {
    display: block;
    margin: 0 0 14px;
    padding: 0;
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    text-align: left;
  }

  .readmore:hover {
    text-decoration: underline;
  }

  .nav-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--bg-elevated);
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: var(--shadow-soft);
    opacity: 0.9;
    z-index: 2;
    transition: opacity var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
  }

  .nav-arrow:hover:not(:disabled) {
    opacity: 1;
    background: var(--accent-bg);
  }

  .nav-arrow:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .nav-arrow.left {
    left: 10px;
  }

  .nav-arrow.right {
    right: 10px;
  }

  /* ===== Photo collage (Facebook-style grid) ===== */
  .photo-grid {
    display: grid;
    gap: 4px;
    width: 100%;
    min-width: 0;
    margin-bottom: 12px;
    border-radius: 12px;
    overflow: hidden;
  }

  .photo-cell {
    position: relative;
    padding: 0;
    border: none;
    background: var(--border);
    cursor: zoom-in;
    overflow: hidden;
    display: block;
    min-width: 0;
    min-height: 0;
  }

  .photo-cell img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  /* 1 photo: full width, 4/3 capped */
  .photo-grid[data-count="1"] {
    grid-template-columns: 1fr;
    aspect-ratio: 4 / 3;
    max-height: 460px;
  }

  /* 2 photos: two columns */
  .photo-grid[data-count="2"] {
    grid-template-columns: 1fr 1fr;
    aspect-ratio: 16 / 10;
  }

  /* 3 photos: one wide on top, two below */
  .photo-grid[data-count="3"] {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    aspect-ratio: 4 / 3;
  }
  .photo-grid[data-count="3"] .photo-cell:first-child {
    grid-column: span 2;
  }

  /* 4 photos: 2x2 */
  .photo-grid[data-count="4"] {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    aspect-ratio: 1 / 1;
  }

  /* 5+ photos: 2 on top, 3 below (6-column spans) */
  .photo-grid[data-count="5"] {
    grid-template-columns: repeat(6, 1fr);
    grid-template-rows: 1fr 1fr;
    aspect-ratio: 3 / 2;
  }
  .photo-grid[data-count="5"] .photo-cell:nth-child(1),
  .photo-grid[data-count="5"] .photo-cell:nth-child(2) {
    grid-column: span 3;
  }
  .photo-grid[data-count="5"] .photo-cell:nth-child(n + 3) {
    grid-column: span 2;
  }

  .more-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.5);
    color: #fff;
    font-size: 30px;
    font-weight: 700;
    letter-spacing: 0.5px;
  }

  /* ===== Action bar + comment bar ===== */
  .feed-post {
    width: 100%;
    max-width: 672px;
    margin: 0 auto;
    overflow: hidden;
    min-width: 0;
  }

  .post-content {
    margin-bottom: 14px;
    font-size: 15px;
    line-height: 1.6;
    color: var(--text);
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .post-actions {
    border-top: 1px solid #e2e8f0;
    padding-top: 10px;
    margin-top: 8px;
  }

  .action-row {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  /* Anchor for the hover / long-press reaction popup */
  .like-wrap {
    position: relative;
    display: inline-flex;
  }

  .action-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border: none;
    background: transparent;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .action-btn:hover {
    background: #f1f5f9;
    color: #2563eb;
  }

  .action-btn:active {
    transform: scale(0.98);
  }

  /* Long-press on touch must not select text or pop the native callout */
  .action-btn.like {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }

  .action-btn.like.active {
    color: #2563eb;
  }

  .action-btn svg {
    flex-shrink: 0;
    stroke-width: 1.8;
  }

  .action-count {
    font-size: 12px;
    font-weight: 600;
    color: inherit;
  }

  .action-label {
    font-size: 13px;
    font-weight: 500;
    color: inherit;
  }

  .comment-bar {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding-top: 8px;
    margin-top: 4px;
    border-top: 1px solid #e2e8f0;
  }

  .cb-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    flex-shrink: 0;
    object-fit: cover;
  }

  .cb-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    color: #fff;
    font-size: 11px;
    font-weight: 700;
  }

  .cb-input {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    background: #f1f5f9;
    border-radius: 999px;
    padding: 6px 12px;
  }

  .cb-field {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    font-size: 14px;
    color: var(--text);
    padding: 2px 0;
  }

  .cb-field::placeholder {
    color: #94a3b8;
  }

  .cb-icon {
    background: none;
    border: none;
    padding: 2px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: #64748b;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }

  .cb-icon:hover {
    background: #e2e8f0;
    color: #2563eb;
  }

  .cb-send {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    border: none;
    border-radius: 50%;
    background: #2563eb;
    color: #fff;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease), opacity var(--dur-fast) var(--ease);
  }

  .cb-send:hover:not(:disabled) {
    background: #1d4ed8;
  }

  .cb-send:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .reply-previews {
    display: flex;
    gap: 6px;
    margin-top: 8px;
    flex-wrap: wrap;
  }

  .reply-preview {
    position: relative;
    width: 64px;
    height: 64px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid #e2e8f0;
  }

  .reply-preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .reply-preview-remove {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    border: none;
    font-size: 11px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .reply-preview-remove:hover {
    background: #000;
  }

  .reply-error {
    margin-top: 8px;
    font-size: 12px;
    color: #dc2626;
  }

  .replies-section {
    border-top: 1px solid var(--border);
    margin-top: 14px;
    padding-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .reply-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
  }

  .reply-avatar-link {
    flex-shrink: 0;
    display: block;
  }

  .reply-avatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    flex-shrink: 0;
    display: block;
  }

  .reply-action {
    background: none;
    border: none;
    padding: 0;
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
    cursor: pointer;
  }

  .reply-action:hover {
    color: #2563eb;
    text-decoration: underline;
  }

  /* Nested replies: indented thread under parent */
  .reply-children {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-left: 38px;
    margin-top: 4px;
    min-width: 0;
  }

  .nested-composer {
    width: 100%;
    min-width: 0;
    margin-top: 6px;
    padding: 10px 12px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
  }

  .nested-header {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--text-muted);
    margin-bottom: 8px;
  }

  .nested-header strong {
    color: #2563eb;
  }

  .nested-cancel {
    margin-left: auto;
    background: none;
    border: none;
    color: var(--text-muted);
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 6px;
  }

  .nested-cancel:hover {
    color: var(--text);
    background: #e2e8f0;
  }

  .nested-input-row {
    display: flex;
    align-items: center;
    gap: 6px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 999px;
    padding: 4px 8px;
  }

  /* Blue @username mentions (text-blue-600, hover underline) */
  .mention {
    color: #2563eb;
    font-weight: 600;
    text-decoration: none;
  }

  .mention:hover {
    text-decoration: underline;
  }

  .post-content .mention,
  .reply-text .mention {
    color: #2563eb;
  }

  .reply-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  /* Soft bubble holding the author name + comment text */
  .reply-bubble {
    max-width: 100%;
    min-width: 0;
    background: #f1f5f9;
    border-radius: 16px;
    padding: 8px 14px;
    display: flex;
    flex-direction: column;
    gap: 1px;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .reply-author {
    font-weight: 600;
    font-size: 13px;
    color: var(--text);
    line-height: 1.35;
  }

  .reply-text {
    font-size: 14px;
    color: var(--text-muted);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .reply-footer {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-left: 14px;
  }

  .reply-time {
    font-size: 11px;
    color: var(--text-dim);
  }

  .reply-delete {
    background: none;
    border: none;
    padding: 0;
    font-size: 11px;
    font-weight: 600;
    color: #dc2626;
    cursor: pointer;
  }

  .reply-delete:hover {
    text-decoration: underline;
  }

  /* Reply attachments: half the comment width, opens the lightbox on click */
  .reply-photos {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    width: 100%;
    min-width: 0;
  }

  .photo-btn {
    width: 50%;
    max-width: 240px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    display: block;
    line-height: 0;
    border-radius: 12px;
    overflow: hidden;
  }

  .photo {
    display: block;
    width: 100%;
    max-height: 192px;
    border-radius: 12px;
    object-fit: cover;
    border: 1px solid #e2e8f0;
    background: var(--bg);
  }

  .photo-btn:hover .photo {
    border-color: #cbd5e1;
    filter: brightness(0.97);
  }

  /* lightbox with status panel */
  .lightbox {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.78);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .lightbox-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0;
    width: 95vw;
    max-width: 1280px;
    height: 88dvh;
    max-height: 88dvh;
    background: var(--bg-elevated);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
  }

  @media (min-width: 768px) {
    .lightbox-card {
      flex-direction: row;
      width: 95vw;
      max-width: 1280px;
      height: 88dvh;
      max-height: 88dvh;
    }
  }

  .lb-close {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 3;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: none;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .lb-close:hover {
    background: rgba(0, 0, 0, 0.75);
  }

  .lb-photo {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    background: #000;
    display: flex;
    flex-direction: column;
  }

  .lb-stage {
    flex: 1 1 auto;
    min-height: 0;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .lb-photo img {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
  }

  .lb-img {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
  }

  .lb-arrow.left {
    left: 12px;
  }

  .lb-arrow.right {
    right: 12px;
  }

  .lb-counter {
    position: absolute;
    top: 12px;
    left: 12px;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: rgba(0, 0, 0, 0.5);
    border-radius: 999px;
    padding: 4px 10px;
  }

  .lb-panel {
    width: 100%;
    flex-shrink: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    background: var(--bg-elevated);
    min-height: 0;
    overflow: hidden;
  }

  @media (min-width: 768px) {
    .lb-panel {
      width: 400px;
      flex: 0 0 400px;
      max-width: 400px;
    }
  }

  @media (min-width: 1024px) {
    .lb-panel {
      width: 440px;
      flex-basis: 440px;
      max-width: 440px;
    }
  }

  .lb-reactions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 0;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }

  .lb-like {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: none;
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-muted);
    cursor: pointer;
    transition: transform 0.15s ease, color 0.15s ease, background 0.15s ease;
  }

  .lb-like:hover {
    background: var(--bg);
    color: var(--accent);
  }

  .lb-like:active {
    transform: scale(0.95);
  }

  .lb-like.active {
    color: var(--accent);
  }

  .lb-like-count {
    background: var(--bg);
    border-radius: 999px;
    padding: 1px 7px;
    font-size: 11px;
    font-weight: 700;
  }

  .lb-comment-total {
    font-size: 12px;
    color: var(--text-muted);
    font-weight: 600;
  }

  .lb-comments {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-right: 2px;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
  }

  .lb-empty {
    font-size: 13px;
    color: var(--text-muted);
    margin: 8px 0;
  }

  .lb-composer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--border);
    flex-shrink: 0;
  }

  .lb-previews {
    flex-shrink: 0;
  }

  .lb-author {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .lb-avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    user-select: none;
  }

  .lb-name {
    font-weight: 700;
    font-size: 14px;
    color: var(--text);
    line-height: 1.3;
  }

  .lb-time {
    font-size: 12px;
    color: var(--text-muted);
  }

  .lb-content {
    font-size: 14px;
    line-height: 1.55;
    color: var(--text);
    white-space: pre-wrap;
    overflow-wrap: break-word;
    margin: 0;
  }

  .lb-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-muted);
  }

  .lb-row-icon {
    font-size: 14px;
    width: 20px;
    text-align: center;
  }

  .lb-thumbs {
    flex-shrink: 0;
    display: flex;
    gap: 8px;
    padding: 10px 16px;
    overflow-x: auto;
    scrollbar-width: thin;
    background: rgba(0, 0, 0, 0.85);
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }

  .lb-thumb {
    padding: 0;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-radius: 8px;
    overflow: hidden;
    width: 52px;
    height: 52px;
    flex: 0 0 auto;
    cursor: pointer;
    background: rgba(0, 0, 0, 0.3);
    opacity: 0.6;
    transition: transform 0.2s ease, opacity 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .lb-thumb:hover {
    opacity: 1;
  }

  .lb-thumb:active {
    transform: scale(0.95);
  }

  .lb-thumb.on {
    opacity: 1;
    transform: scale(1.05);
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px #3b82f6;
  }

  .lb-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .lb-img {
    animation: lbPhotoIn 0.24s ease-out;
  }

  @media (max-width: 760px) {
    .lightbox {
      padding: 8px;
    }

    .lightbox-card {
      flex-direction: column;
      width: 95vw;
      height: 88dvh;
      max-height: 88dvh;
      overflow: hidden;
      border-radius: 16px;
    }

    .lb-photo {
      flex: 0 0 40dvh;
      min-height: 140px;
      max-height: 46dvh;
    }

    .lb-photo img {
      max-height: 100%;
    }

    .lb-panel {
      height: auto;
      max-height: none;
      flex: 1 1 0;
      min-height: 0;
    }

    .lb-arrow {
      width: 40px;
      height: 40px;
    }

    .lb-arrow.left { left: 8px; }
    .lb-arrow.right { right: 8px; }

    .lb-counter {
      top: 10px;
      left: 10px;
      font-size: 11px;
      padding: 3px 8px;
    }

    .lb-thumbs {
      gap: 6px;
      padding: 8px 10px;
    }

    .lb-thumb {
      width: 44px;
      height: 44px;
    }

    .lb-panel {
      flex: 1 1 auto;
      max-width: none;
      width: 100%;
      box-sizing: border-box;
      padding: 14px;
      min-height: 0;
      overflow: hidden;
    }

    .lb-author {
      gap: 8px;
    }

    .lb-avatar {
      width: 36px;
      height: 36px;
    }

    .lb-content {
      max-height: 84px;
      overflow-y: auto;
      font-size: 13px;
    }

    .lb-reactions {
      padding: 6px 0;
    }

    .lb-comments {
      min-height: 72px;
    }

    .confirm-card {
      padding: 20px;
    }
  }


  @media (max-width: 760px) {
    .reply-children {
      margin-left: 24px;
    }

    .reply-item {
      min-width: 0;
    }

    .reply-body {
      min-width: 0;
    }

    .reply-action,
    .reply-delete {
      font-size: 12px;
      padding: 4px 6px;
      min-height: 32px;
    }

    .nested-composer {
      min-width: 0;
    }

    .lb-close {
      width: 44px;
      height: 44px;
      font-size: 22px;
    }

    .action-btn {
      min-height: 40px;
    }

    .cb-icon {
      width: 32px;
      height: 32px;
    }

    .lb-like {
      min-height: 42px;
    }

    .confirm-btn {
      min-height: 42px;
    }

    .lb-composer {
      min-height: 46px;
    }

    .lb-arrow {
      width: 40px;
      height: 40px;
    }
  }

  /* ---------- micro-interactions & motion ---------- */
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes popIn {
    from { transform: scale(0.95) translateY(6px); }
    to { transform: scale(1) translateY(0); }
  }

  @keyframes slideUpIn {
    from { transform: translateY(10px); }
    to { transform: translateY(0); }
  }

  @keyframes lbPhotoIn {
    from { transform: scale(0.985); }
    to { transform: scale(1); }
  }

  @keyframes reactionPop {
    0% { transform: scale(1); }
    40% { transform: scale(1.35); }
    70% { transform: scale(0.94); }
    100% { transform: scale(1); }
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .feed-post {
    transition: box-shadow 0.2s ease;
  }

  .feed-post:hover {
    box-shadow: 0 6px 18px rgba(15, 23, 42, 0.09);
  }

  .photo-cell img {
    transition: transform 0.3s ease;
  }

  .photo-cell:hover img {
    transform: scale(1.02);
  }

  .action-btn:active,
  .btn.primary:active,
  .cb-send:active,
  .reply-action:active,
  .lb-close:active,
  .nav-arrow:active {
    transform: scale(0.95);
  }

  .action-btn,
  .cb-send,
  .reply-action,
  .lb-close {
    transition: transform 0.12s ease, background 0.15s ease, color 0.15s ease;
  }

  .action-btn.pop {
    animation: reactionPop 0.32s ease-out;
  }

  .menu-pop {
    animation: popIn 0.18s ease-out;
  }

  .reaction-pop {
    animation: popIn 0.16s ease-out;
  }

  .comment-item,
  .reply-item {
    animation: slideUpIn 0.22s ease-out;
  }

  .lightbox {
    /* no opacity fade: animated opacity can freeze at 0 in backgrounded tabs */
  }

  .lightbox-card {
    animation: popIn 0.2s ease-out;
  }

  /* ---------- custom confirm dialog ---------- */
  .confirm-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1200;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
  }

  .confirm-card {
    width: 100%;
    max-width: 384px;
    background: #ffffff;
    border-radius: 16px;
    padding: 24px;
    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    animation: popIn 0.2s ease-out;
  }

  .confirm-icon {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #fee2e2;
    color: #dc2626;
    margin-bottom: 2px;
  }

  .confirm-title {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    color: #111827;
  }

  .confirm-text {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: #6b7280;
  }

  .confirm-actions {
    display: flex;
    gap: 10px;
    width: 100%;
    margin-top: 8px;
  }

  .confirm-btn {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    border: 1px solid transparent;
    transition: transform 0.12s ease, background 0.15s ease;
  }

  .confirm-btn:active {
    transform: scale(0.97);
  }

  .confirm-btn:disabled {
    opacity: 0.7;
    cursor: not-allowed;
  }

  .confirm-btn.cancel {
    background: #f3f4f6;
    border-color: #e5e7eb;
    color: #374151;
  }

  .confirm-btn.cancel:hover:not(:disabled) {
    background: #e5e7eb;
  }

  .confirm-btn.danger {
    background: #dc2626;
    color: #ffffff;
  }

  .confirm-btn.danger:hover:not(:disabled) {
    background: #b91c1c;
  }

  .spinner {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.4);
    border-top-color: #ffffff;
    animation: spin 0.7s linear infinite;
  }

  /* ---- Diedit badge ---- */
  .edit-badge {
    background: none;
    border: none;
    padding: 0;
    font-size: 12px;
    color: #64748b;
    cursor: pointer;
    line-height: inherit;
  }

  .edit-badge:hover {
    text-decoration: underline;
  }

  /* ---- Edit / History modal ---- */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1200;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
  }

  .edit-card {
    width: 100%;
    max-width: 480px;
    background: #ffffff;
    border-radius: 16px;
    padding: 20px;
    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
    display: flex;
    flex-direction: column;
    gap: 10px;
    animation: popIn 0.2s ease-out;
  }

  .edit-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 2px;
  }

  .edit-head h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #111827;
  }

  .edit-close {
    background: none;
    border: none;
    font-size: 22px;
    line-height: 1;
    color: #9ca3af;
    cursor: pointer;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .edit-close:hover {
    background: #f1f5f9;
    color: #374151;
  }

  .edit-textarea {
    width: 100%;
    border: 1px solid var(--border, #e2e8f0);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    line-height: 1.5;
    font-family: inherit;
    resize: vertical;
    min-height: 100px;
    color: #111827;
    outline: none;
  }

  .edit-textarea:focus {
    border-color: var(--accent, #2563eb);
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.08);
  }

  .edit-charcount {
    text-align: right;
    font-size: 11px;
    color: #9ca3af;
    margin-top: -4px;
  }

  .edit-controls {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }

  .edit-track {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #4b5563;
    white-space: nowrap;
    cursor: pointer;
  }

  .edit-track input {
    accent-color: var(--accent, #2563eb);
    cursor: pointer;
  }

  .edit-error {
    margin: 0;
    font-size: 12px;
    color: #dc2626;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    padding: 8px 10px;
  }

  .edit-actions {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 4px;
  }

  .edit-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 10px;
    padding: 9px 18px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    border: 1px solid transparent;
    transition: transform 0.12s ease, background 0.15s ease;
  }

  .edit-btn:active {
    transform: scale(0.97);
  }

  .edit-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .edit-btn.cancel {
    background: #f3f4f6;
    border-color: #e5e7eb;
    color: #374151;
  }

  .edit-btn.cancel:hover:not(:disabled) {
    background: #e5e7eb;
  }

  .edit-btn.save {
    background: var(--accent, #2563eb);
    color: #ffffff;
  }

  .edit-btn.save:hover:not(:disabled) {
    background: var(--accent-hover, #1d4ed8);
  }

  /* ---- History modal ---- */
  .history-card {
    width: 100%;
    max-width: 448px;
    max-height: 80vh;
    background: #ffffff;
    border-radius: 16px;
    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
    display: flex;
    flex-direction: column;
    animation: popIn 0.2s ease-out;
    overflow: hidden;
  }

  .history-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    border-bottom: 1px solid #f1f5f9;
    flex-shrink: 0;
  }

  .history-head h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #111827;
  }

  .history-body {
    padding: 16px 20px 20px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .history-current {
    background: #eff6ff;
    border: 1px solid #dbeafe;
    border-radius: 12px;
    padding: 12px 14px;
  }

  .history-badge {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #1d4ed8;
    background: #dbeafe;
    border-radius: 999px;
    padding: 2px 8px;
    margin-bottom: 8px;
  }

  .history-item {
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 12px 14px;
    background: #fafafa;
  }

  .history-text {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: #1f2937;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .history-place {
    margin: 6px 0 0;
    font-size: 12px;
    color: #2563eb;
    font-weight: 500;
  }

  .history-time {
    display: block;
    margin-top: 8px;
    font-size: 11px;
    color: #9ca3af;
  }

  .history-empty {
    margin: 0;
    text-align: center;
    font-size: 13px;
    color: #9ca3af;
    padding: 12px 0;
  }

  .history-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin: 6px 0 4px;
    font-size: 12px;
  }

  .history-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #f1f5f9;
    color: #475569;
    font-weight: 500;
    font-size: 11px;
    line-height: 1;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
  }

  .history-chip.on {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .history-chip.changed {
    background: #fef3c7;
    color: #b45309;
    box-shadow: 0 0 0 1px #fcd34d;
  }

  .history-text.changed-text {
    border-left: 3px solid #f59e0b;
    padding-left: 8px;
    margin-left: -8px;
  }
</style>