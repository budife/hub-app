<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '#lib/api';
  import './calendar.css';

  // Extended event type with author info from calendar-events endpoint
  type Ev = {
    id: string; title: string; date: string; content?: string;
    startTime?: string | null; endTime?: string | null;
    allDay: boolean; location?: string; photos?: string[];
    rating?: number | null; review?: string | null;
    isPlan?: boolean; planStatus?: string; tags?: string | null;
    // Schedule/rundown for plans (replaces checklist)
    schedule?: { startTime: string; endTime?: string; activity: string }[];
    // Legacy checklist for backward compat
    checklist?: any[];
    trackFromPost?: string | null; completedAt?: string | null;
    // Author info from /api/posts/calendar-events
    userId?: string; username?: string; displayName?: string; avatarUrl?: string; color?: string;
  };

  // Type for feed post detail (from /api/feed/:id)
  type FeedPost = {
    id: string; content: string; photos: string[]; placeMention?: string;
    placeName?: string; createdAt?: string; username: string; displayName: string;
    avatarUrl: string; rating?: number; review?: string;
  };

  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const DAYS_ID = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  const todayISO = () => new Date().toISOString().slice(0, 10);

  // Color palette for user stars (30 distinct colors from API user-colors pool)
  const COLOR_POOL = [
    '#c9184a', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4',
    '#00bcd4', '#009688', '#4caf50', '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107',
    '#ff9800', '#ff5722', '#795548', '#607d8b', '#00796b', '#5d4037', '#311b92',
    '#1a237e', '#01579b', '#006064', '#1b5e20', '#827717', '#f57f17', '#e65100',
    '#3e2723', '#263238'
  ];

  // Deterministic color from username/userId
  function getUserColor(userId: string, username: string): string {
    const seed = userId || username;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = ((hash << 5) - hash) + seed.charCodeAt(i);
      hash |= 0;
    }
    return COLOR_POOL[Math.abs(hash) % COLOR_POOL.length];
  }

  let mode = $state<'calendar' | 'planning'>('calendar');
  let currentView = $state<'month' | 'week' | 'day'>('month');
  let currentDate = $state(new Date());
  let selectedDate = $state(new Date());
  let miniDate = $state(new Date());
  let events = $state<Ev[]>([]);
  let loading = $state(true);
  // Current user (from /api/auth/me)
  let currentUser = $state<{ id: string; username: string; role: string } | null>(null);
  let sidebarOpen = $state(false);

  // Daily detail modal
  let dayModalOpen = $state(false);
  let dayModalDate = $state<Date | null>(null);
  let dayModalEvents = $state<Ev[]>([]);
  let dayModalFeedPosts = $state<Record<string, FeedPost>>({});
  let dayModalLoading = $state(false);

  // Event detail / edit modal (existing)
  let modalOpen = $state(false);
  let editingId = $state<string | null>(null);
  let error = $state('');

  // Add-plan modal (planning mode)
  let planModalOpen = $state(false);
  let editingPlanId = $state<string | null>(null);
  let planDate = $state<string>('');
  type PlanPhoto = { kind: 'existing'; ref: string; index: number; keep: boolean } | { kind: 'new'; file: File; preview: string; blobUrl: string };
  let planForm = $state({
    title: '', location: '', tags: '', content: '',
    schedule: [] as { startTime: string; activity: string }[],
    photos: [] as PlanPhoto[],
  });
  let planError = $state('');
  let planBusy = $state('');
  let planDeleteConfirm = $state<string | null>(null);
  // Lightbox for photos (plan or feed)
  let lightbox: { photos: string[]; index: number } | null = $state(null);
  function openLightbox(photos: string[], index: number = 0) {
    if (!photos || photos.length === 0) return;
    lightbox = { photos, index };
  }
  function closeLightbox() { lightbox = null; }
  function lbStep(delta: number) {
    if (!lightbox) return;
    const n = lightbox.photos.length;
    lightbox = { ...lightbox, index: (lightbox.index + delta + n) % n };
  }

  // Feed detail modal (trackFromPost)
  let feedDetail: any = $state(null);

  let form = $state({ title: '', date: '', allDay: true, description: '', location: '', rating: '', review: '', photos: [] as File[], startTime: '', endTime: '' });
  let photoPreviews = $state<string[]>([]);

  // Member filter
  let allMembers = $state<{userId: string; username: string; displayName: string; avatarUrl: string; color: string}[]>([]);
  let filteredUserId = $state<string | null>(null); // null = all

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const sameDay = (a: Date, b: Date) =>
    a.getDate()===b.getDate() && a.getMonth()===b.getMonth() && a.getFullYear()===b.getFullYear();

  async function loadEvents() {
    loading = true;
    try {
      const res = await fetch('/api/posts/calendar-events?limit=500', { credentials: 'include' });
      if (!res.ok) { events = []; return; }
      const json = await res.json();
      const raw = json.data || [];
      events = raw.map((p: any) => ({
        id: p.id, title: p.title, date: p.date_key || p.dateKey, content: p.content || '',
        startTime: p.startTime || null, endTime: p.endTime || null,
        allDay: p.allDay ?? true, location: p.location || '',
        rating: p.rating ?? null, review: p.review ?? null,
        photos: p.photos || [],
        isPlan: p.is_plan ?? false, planStatus: p.plan_status || 'scheduled',
        tags: p.tags || null,
        // Schedule/rundown for plans (new format) or legacy checklist
        schedule: p.checklist?.length && p.checklist[0]?.startTime !== undefined
          ? p.checklist : undefined,
        checklist: p.checklist || [],
        trackFromPost: p.track_from_post || null, completedAt: p.completed_at || null,
        userId: p.userId, username: p.username, displayName: p.displayName,
        avatarUrl: p.avatarUrl, color: p.color,
      }));
      // Build unique member list
      const seen = new Set<string>();
      allMembers = raw
        .filter((p: any) => p.username && !seen.has(p.userId) && (seen.add(p.userId), true))
        .map((p: any) => ({
          userId: p.userId,
          username: p.username,
          displayName: p.displayName || p.username,
          avatarUrl: p.avatarUrl,
          color: getUserColor(p.userId, p.username),
        }));
    } catch { events = []; allMembers = []; }
    finally { loading = false; }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') { closeModal(); closePlanModal(); closeDayModal(); }
  }

  function toggleSidebar() { sidebarOpen = !sidebarOpen; }
  function closeSidebar() { sidebarOpen = false; }

  onMount(() => {
    loadEvents();
    fetch('/api/auth/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(j => currentUser = j?.data || null)
      .catch(() => currentUser = null);
    window.addEventListener('keydown', handleKeydown);
    const handleResize = () => { if (window.innerWidth > 768) closeSidebar(); };
    window.addEventListener('resize', handleResize);
    return () => { window.removeEventListener('keydown', handleKeydown); window.removeEventListener('resize', handleResize); };
  });

  const monthCells = $derived.by(() => {
    const y = currentDate.getFullYear(), m = currentDate.getMonth();
    const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    const start = new Date(first); start.setDate(start.getDate() - first.getDay());
    const end = new Date(last); end.setDate(end.getDate() + (6 - last.getDay()));
    const out: { date: Date; key: string; other: boolean; today: boolean; selected: boolean }[] = [];
    const today = new Date(); today.setHours(0,0,0,0);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) {
      out.push({ date: new Date(d), key: fmt(d), other: d.getMonth() !== m, today: sameDay(d, today), selected: sameDay(d, selectedDate) });
    }
    return out;
  });

  const miniCells = $derived.by(() => {
    const y = miniDate.getFullYear(), m = miniDate.getMonth();
    const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
    const start = new Date(first); start.setDate(start.getDate() - first.getDay());
    const end = new Date(last); end.setDate(end.getDate() + (6 - last.getDay()));
    const out: { date: Date; other: boolean; today: boolean; selected: boolean }[] = [];
    const today = new Date(); today.setHours(0,0,0,0);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) {
      out.push({ date: new Date(d), other: d.getMonth() !== m, today: sameDay(d, today), selected: sameDay(d, selectedDate) });
    }
    return out;
  });

  const weekDays = $derived.by(() => {
    const start = new Date(currentDate); start.setDate(start.getDate() - start.getDay());
    const out: Date[] = [];
    for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); out.push(d); }
    return out;
  });

  const navTitle = $derived.by(() => {
    if (currentView === 'day') {
      return `${DAYS[currentDate.getDay()]}, ${MONTHS[currentDate.getMonth()]} ${currentDate.getDate()}, ${currentDate.getFullYear()}`;
    }
    if (currentView === 'week') {
      if (weekDays.length === 0) return '';
      const f = weekDays[0], l = weekDays[weekDays.length - 1];
      if (f.getMonth() === l.getMonth()) {
        return `${MONTHS[f.getMonth()]} ${f.getDate()} – ${l.getDate()}, ${f.getFullYear()}`;
      }
      return `${MONTHS[f.getMonth()]} ${f.getDate()} – ${MONTHS[l.getMonth()]} ${l.getDate()}, ${l.getFullYear()}`;
    }
    return `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  });

  function eventsOn(key: string) {
    let evs = events.filter(e => e.date === key);
    if (filteredUserId) evs = evs.filter(e => e.userId === filteredUserId);
    return evs;
  }

  function getEventHour(startTime?: string | null): number | null {
    if (!startTime) return null;
    const match = startTime.match(/^(\d{1,2})/);
    if (!match) return null;
    const h = parseInt(match[1], 10);
    return isNaN(h) ? null : h;
  }

  function getDayAllDayEvents(date: Date) {
    const key = fmt(date);
    return events.filter(e => {
      if (e.date !== key) return false;
      if (filteredUserId && e.userId !== filteredUserId) return false;
      return e.allDay || !e.startTime || getEventHour(e.startTime) === null;
    });
  }

  function getEventsForHour(date: Date, hour: number) {
    const key = fmt(date);
    // Regular events with startTime
    const regularEvents = events.filter(e => {
      if (e.date !== key) return false;
      if (filteredUserId && e.userId !== filteredUserId) return false;
      if (e.allDay || !e.startTime) return false;
      return getEventHour(e.startTime) === hour;
    });
    // Schedule items from plans (isPlan with schedule)
    const scheduleEvents = events.filter(e => {
      if (e.date !== key) return false;
      if (filteredUserId && e.userId !== filteredUserId) return false;
      if (!e.isPlan || !e.schedule?.length) return false;
      // Check if any schedule item falls in this hour
      return e.schedule.some(s => {
        if (!s.startTime) return false;
        const startH = getEventHour(s.startTime);
        const endH = s.endTime ? getEventHour(s.endTime) : startH;
        return startH !== null && hour >= startH && hour <= (endH ?? startH);
      });
    });
    return [...regularEvents, ...scheduleEvents];
  }

  function switchView(v: string) {
    currentView = v as any;
    if (v === 'day') currentDate = new Date(selectedDate);
    closeSidebar();
  }

  function goToday() { currentDate = new Date(); selectedDate = new Date(); miniDate = new Date(); }

  function navDate(dir: number) {
    const d = new Date(currentDate);
    if (currentView === 'day') d.setDate(d.getDate() + dir);
    else if (currentView === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    currentDate = d;
    selectedDate = new Date(d);
    miniDate = new Date(d);
  }

  // ---- Cell click behavior ----
  function onCellClick(date: Date) {
    if (mode === 'planning') {
      selectedDate = new Date(date); currentDate = new Date(date); miniDate = new Date(date);
      openPlanModal(fmt(date));
    } else {
      openDayModal(date);
    }
  }

  function openEdit(ev: Ev, e: Event) {
    e.stopPropagation();
    editingId = ev.id;
    error = '';
    photoPreviews = ev.photos ? [...ev.photos] : [];
    const parts = ev.date.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const evDate = new Date(parts[0], parts[1] - 1, parts[2]);
      selectedDate = evDate; currentDate = evDate; miniDate = evDate;
    }
    form = {
      title: ev.title,
      date: ev.date,
      allDay: ev.allDay,
      startTime: (ev as any).startTime || '',
      endTime: (ev as any).endTime || '',
      description: ev.content || '',
      location: ev.location || '',
      rating: (ev as any).rating ? String((ev as any).rating) : '',
      review: (ev as any).review || '',
      photos: [],
    };
    modalOpen = true;
  }

  async function openFeedPost(id: string, e: Event) {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/feed/${id}`, { credentials: 'include' });
      if (!res.ok) return;
      const json = await res.json();
      feedDetail = json.data || json;
    } catch { /* ignore */ }
  }

  function openEvent(ev: Ev, e: Event) {
    e.stopPropagation();
    if (ev.trackFromPost) { openFeedPost(ev.trackFromPost, e); return; }
    if (ev.isPlan) { openEditPlan(ev, e); return; }
    openEdit(ev, e);
  }

  function closeModal() {
    modalOpen = false;
    editingId = null;
    error = '';
    photoPreviews = [];
  }

  function handlePhotos(e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.files) return;
    const newFiles = Array.from(input.files);
    if (form.photos.length + newFiles.length > 5) { error = 'Maksimal 5 foto'; return; }
    for (const file of newFiles) {
      form.photos.push(file);
      photoPreviews.push(URL.createObjectURL(file));
    }
    input.value = '';
  }

  function removePhoto(previewUrl: string) {
    const idx = photoPreviews.indexOf(previewUrl);
    if (idx !== -1) { photoPreviews.splice(idx, 1); form.photos.splice(idx, 1); URL.revokeObjectURL(previewUrl); }
  }

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    if (!form.rating || !form.review.trim()) { error = 'Rating dan ulasan wajib diisi'; return; }
    const title = form.title.trim() || form.review.trim().slice(0, 50);
    const fd = new FormData();
    fd.append('title', title);
    fd.append('dateKey', form.date);
    fd.append('content', form.description);
    fd.append('allDay', String(form.allDay));
    fd.append('startTime', form.startTime);
    fd.append('endTime', form.endTime);
    fd.append('location', form.location);
    fd.append('rating', String(form.rating));
    fd.append('review', form.review.trim());
    for (const file of form.photos) fd.append('photos', file);
    const url = editingId ? `/api/posts/${editingId}` : '/api/posts';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await fetch(url, { method, credentials: 'include', body: fd });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      error = j?.error?.message || `Save failed (${res.status})`; return;
    }
    await loadEvents();
    const parts = form.date.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const evDate = new Date(parts[0], parts[1] - 1, parts[2]);
      selectedDate = evDate; currentDate = evDate; miniDate = evDate;
    }
    closeModal();
  }

  async function remove() {
    if (!editingId || !confirm('Delete this event?')) return;
    const res = await fetch(`/api/posts/${editingId}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) { error = 'Delete failed'; return; }
    await loadEvents(); closeModal();
  }

  // ---- Plan modal (planning mode) ----
  function openEditPlan(ev: Ev, e: Event) {
    e.stopPropagation();
    editingPlanId = ev.id;
    planDate = ev.date;
    // Map existing photos (refs from serialize) to keepable objects
    const existingPhotos = (ev.photos || []).map((ref, index) => ({
      kind: 'existing' as const,
      ref,
      index,
      keep: true,
    }));
    planForm = {
      title: ev.title,
      location: ev.location || '',
      tags: ev.tags || '',
      content: ev.content || '',
      schedule: (ev.schedule || []).map(s => ({ startTime: s.startTime, activity: s.activity || '' })),
      photos: existingPhotos,
    };
    if (planForm.schedule.length === 0) planForm.schedule = [{ startTime: '', activity: '' }];
    planError = '';
    planModalOpen = true;
    closeSidebar();
  }

  function openPlanModal(dateKey: string) {
    editingPlanId = null;
    planDate = dateKey;
    planForm = {
      title: '', location: '', tags: '', content: '',
      schedule: [
        { startTime: '', activity: '' },
        { startTime: '', activity: '' },
      ],
      photos: [],
    };
    planError = '';
    planModalOpen = true;
  }

  function closePlanModal() {
    planModalOpen = false;
    editingPlanId = null;
    // Revoke blob URLs for new photos
    for (const p of planForm.photos) {
      if (p.kind === 'new' && p.blobUrl) URL.revokeObjectURL(p.blobUrl);
    }
    planForm = { title: '', location: '', tags: '', content: '', schedule: [], photos: [] };
    planError = '';
  }

  // Photo handlers for plan modal
  function handlePlanPhotos(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;
    const files = Array.from(input.files);
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      // Client-side compress: canvas toDataURL JPEG 0.82, max 1200px
      const img = new Image();
      img.src = URL.createObjectURL(file);
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round(height * maxDim / width); width = maxDim; }
          else { width = Math.round(width * maxDim / height); height = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(img.src); return; }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(img.src);
        // Convert dataUrl to File
        const byteStr = atob(dataUrl.split(',')[1]);
        const mime = dataUrl.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
        const ab = new ArrayBuffer(byteStr.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteStr.length; i++) ia[i] = byteStr.charCodeAt(i);
        const compressedFile = new File([ab], file.name.replace(/\.[^.]+$/, '.jpg'), { type: mime });
        const blobUrl = URL.createObjectURL(compressedFile);
        planForm.photos = [...planForm.photos, { kind: 'new', file: compressedFile, preview: dataUrl, blobUrl }];
      };
    }
    input.value = '';
  }

  function removePlanPhoto(i: number) {
    const p = planForm.photos[i];
    if (p && p.kind === 'existing') {
      planForm.photos = planForm.photos.map((ph, idx) => idx === i ? { ...ph, keep: false } : ph);
    } else if (p && p.kind === 'new') {
      if (p.blobUrl) URL.revokeObjectURL(p.blobUrl);
      planForm.photos = planForm.photos.filter((_, idx) => idx !== i);
    }
  }

  function addScheduleItem() {
    planForm.schedule = [...planForm.schedule, { startTime: '', activity: '' }];
  }

  function removeScheduleItem(i: number) {
    planForm.schedule = planForm.schedule.filter((_, idx) => idx !== i);
  }

  async function submitPlan(e: Event) {
    e.preventDefault();
    planError = '';
    if (!planForm.title.trim()) { planError = 'Judul rencana wajib diisi'; return; }
    const fd = new FormData();
    fd.append('title', planForm.title.trim());
    fd.append('location', planForm.location);
    fd.append('tags', planForm.tags);
    fd.append('content', planForm.content);
    fd.append('isPlan', 'true');
    fd.append('planStatus', 'scheduled');
    fd.append('dateKey', planDate);
    // Send schedule as checklist field (API accepts any JSON array).
    // Single time per row: sort ascending by startTime before persisting.
    const schedulePayload = planForm.schedule
      .filter(s => s.startTime || s.activity)
      .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''))
      .map(s => ({ startTime: s.startTime, activity: s.activity }));
    fd.append('checklist', JSON.stringify(schedulePayload));
    // Photos: keepPhotoIndices for existing, photos for new files
    if (editingPlanId) {
      const keepIndices = planForm.photos
        .filter((p): p is PlanPhoto & { kind: 'existing'; index: number } => p.kind === 'existing' && p.keep)
        .map(p => p.index);
      fd.append('keepPhotoIndices', keepIndices.join(','));
    }
    for (const p of planForm.photos) {
      if (p.kind === 'new') fd.append('photos', p.file);
    }
    planBusy = 'create';
    try {
      if (editingPlanId) {
        await api(`/api/posts/${editingPlanId}`, { method: 'PATCH', body: fd });
      } else {
        await api('/api/posts', { method: 'POST', body: fd });
      }
    } catch (err: any) {
      planBusy = '';
      planError = err?.message || 'Gagal simpan rencana';
      return;
    }
    planBusy = '';
    editingPlanId = null;
    await loadEvents();
    closePlanModal();
  }

  // Plan delete: open confirm, then delete
  function requestDeletePlan(id: string, e: Event) {
    e.stopPropagation();
    planDeleteConfirm = id;
  }

  async function confirmDeletePlan() {
    if (!planDeleteConfirm) return;
    planBusy = `delete:${planDeleteConfirm}`;
    try {
      await api(`/api/posts/${planDeleteConfirm}`, { method: 'DELETE' });
    } catch (err: any) {
      planBusy = '';
      alert(err?.message || 'Gagal hapus rencana');
      return;
    }
    planBusy = '';
    planDeleteConfirm = null;
    await loadEvents();
    closePlanModal();
    closeDayModal();
  }

  function cancelDeletePlan() { planDeleteConfirm = null; }

  async function togglePlanDone(ev: Ev) {
    const next = ev.planStatus === 'done' ? 'scheduled' : 'done';
    planBusy = `done:${ev.id}`;
    const fd = new FormData();
    fd.append('planStatus', next);
    fd.append('completedAt', next === 'done' ? new Date().toISOString() : '');
    try {
      await api(`/api/posts/${ev.id}`, { method: 'PATCH', body: fd });
    } catch {
      planBusy = '';
      alert('Gagal ubah status');
      return;
    }
    planBusy = '';
    await loadEvents();
  }

  async function postPlanToFeed(ev: Ev) {
    planBusy = `feed:${ev.id}`;
    try {
      await api(`/api/posts/${ev.id}/to-feed`, { method: 'POST' });
    } catch (err: any) {
      planBusy = '';
      alert(err?.message || 'Gagal post ke feed');
      return;
    }
    planBusy = '';
    await loadEvents();
  }

  function planChecklistDone(ev: Ev) {
    const list = ev.checklist || [];
    return list.filter((c: any) => c.done).length;
  }

  // ---- Member filter ----
  function toggleUserFilter(userId: string | null) {
    filteredUserId = filteredUserId === userId ? null : userId;
  }

  // ---- Daily detail modal ----
  async function openDayModal(date: Date) {
    dayModalDate = new Date(date);
    selectedDate = new Date(date);
    currentDate = new Date(date);
    miniDate = new Date(date);
    dayModalEvents = eventsOn(fmt(date));
    dayModalFeedPosts = {};
    dayModalLoading = true;
    dayModalOpen = true;
    closeSidebar();

    // Fetch feed post details for events with trackFromPost
    const feedIds = dayModalEvents.filter(e => e.trackFromPost).map(e => e.trackFromPost!);
    await Promise.all(feedIds.map(async (id) => {
      try {
        const res = await fetch(`/api/feed/${id}`, { credentials: 'include' });
        if (res.ok) {
          const json = await res.json();
          const fp = json.data || json;
          dayModalFeedPosts = { ...dayModalFeedPosts, [id]: fp };
        }
      } catch {}
    }));
    dayModalLoading = false;
  }

  function closeDayModal() {
    dayModalOpen = false;
    dayModalDate = null;
    dayModalEvents = [];
    dayModalFeedPosts = {};
    dayModalLoading = false;
  }

  function formatDateID(date: Date): string {
    return `${DAYS_ID[date.getDay()]}, ${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
  }

  function formatTime12(h?: string | null): string {
    if (!h) return '';
    const m = h.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return h;
    let hh = parseInt(m[1], 10);
    const mm = m[2];
    const ampm = hh >= 12 ? 'PM' : 'AM';
    if (hh === 0) hh = 12;
    else if (hh > 12) hh -= 12;
    return `${hh}:${mm} ${ampm}`;
  }
</script>

<svelte:head>
  <title>Calendar - Hub App</title>
  <link rel="stylesheet" href="/assets/css/outlook-calendar.css" />
</svelte:head>

<div class="cal-app">
  <div class="calendar-page">
    <header class="calendar-toolbar">
      <div class="toolbar-left">
        <div class="mode-toggle">
          <button class="mode-btn" class:active={mode === 'calendar'} onclick={() => mode = 'calendar'}>Calendar View</button>
          <button class="mode-btn" class:active={mode === 'planning'} onclick={() => mode = 'planning'}>Planning Mode</button>
        </div>
      </div>
      {#if mode === 'calendar'}
        <div class="toolbar-center">
          {#each ['day','week','month'] as v}
            <button class="view-btn" class:active={currentView === v} onclick={() => switchView(v)}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          {/each}
        </div>
      {/if}
      {#if allMembers.length > 0}
        <div class="toolbar-right">
          <span class="filter-badge" class:active={filteredUserId !== null}>
            {filteredUserId
              ? (() => { const m = allMembers.find(x => x.userId === filteredUserId); return m ? m.displayName : 'Filtered'; })()
              : 'Semua'}
          </span>
        </div>
      {/if}
    </header>

    <div class="sidebar-overlay" class:visible={sidebarOpen} aria-label="Tutup sidebar" onclick={closeSidebar} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>

    <div class="calendar-layout">
      <aside class="calendar-sidebar" class:open={sidebarOpen}>
        <div class="mini-calendar">
          <div class="mini-calendar-header">
            <button class="mini-nav-btn" onclick={() => { const d = new Date(miniDate); d.setMonth(d.getMonth()-1); miniDate = d; }}>‹</button>
            <div class="mini-month-display">{MONTHS[miniDate.getMonth()]} {miniDate.getFullYear()}</div>
            <button class="mini-nav-btn" onclick={() => { const d = new Date(miniDate); d.setMonth(d.getMonth()+1); miniDate = d; }}>›</button>
          </div>
          <div class="mini-weekdays">
            {#each ['S','M','T','W','T','F','S'] as d}<div class="mini-weekday">{d}</div>{/each}
          </div>
          <div class="mini-dates">
            {#each miniCells as c}
              <div class="mini-date" class:other-month={c.other} class:today={c.today} class:selected={c.selected}
                   onclick={() => { selectedDate = new Date(c.date); currentDate = new Date(c.date); miniDate = new Date(c.date); closeSidebar(); }} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                {c.date.getDate()}
              </div>
            {/each}
          </div>
        </div>

        {#if allMembers.length > 0}
          <div class="member-legend">
            <h4>Member &amp; Warna Bintang</h4>
            <button class="legend-filter-btn" class:active={filteredUserId === null} onclick={() => toggleUserFilter(null)}>Semua</button>
            {#each allMembers as m}
              <button
                class="legend-member" class:active={filteredUserId === m.userId}
                onclick={() => toggleUserFilter(m.userId)}
                style="--user-color: {m.color}"
              >
                <span class="legend-star" style="color: var(--user-color)">★</span>
                <span class="legend-name">{m.displayName}</span>
              </button>
            {/each}
          </div>
        {/if}
      </aside>

      <main class="calendar-main">
        <div class="calendar-header">
          <div class="calendar-nav">
            <button class="nav-btn" onclick={goToday}>Today</button>
            <button class="nav-btn-icon" onclick={() => navDate(-1)}>‹</button>
            <button class="nav-btn-icon" onclick={() => navDate(1)}>›</button>
            <div class="current-month" style="min-width: 160px;">{navTitle}</div>
          </div>
        </div>

        {#if currentView === 'month'}
          <div class="month-view">
            <div class="weekday-headers">
              {#each ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'] as d}
                <div class="weekday-header">{d}</div>
              {/each}
            </div>
            <div class="calendar-grid">
              {#each monthCells as c}
                <div class="calendar-day" class:other-month={c.other} class:today={c.today} class:selected={c.selected}
                     onclick={() => onCellClick(c.date)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                  <div class="day-number">{c.date.getDate()}</div>
                  {#if loading}
                    <div class="day-events">
                      {#each [0,1,2,3] as _}<div class="skeleton-loading" aria-hidden="true"></div>{/each}
                    </div>
                  {:else}
                    {#if eventsOn(c.key).length}
                      <div class="day-events">
                        {#each eventsOn(c.key).slice(0, 8) as ev}
                          <span
                            class="star-indicator"
                            style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}"
                            title={ev.isPlan ? (ev.title + ' (Rencana)') : (ev.title + ' (Feed)')}
                            onclick={(e) => { e.stopPropagation(); openEvent(ev, e); }}
                           role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                            {ev.isPlan ? '☆' : '★'}
                          </span>
                        {/each}
                        {#if eventsOn(c.key).length > 8}
                          <button class="more-badge" onclick={(e) => { e.stopPropagation(); onCellClick(c.date); }}>
                            +{eventsOn(c.key).length - 8}
                          </button>
                        {/if}
                      </div>
                    {:else if mode === 'planning'}
                      <div class="day-events">
                        <div class="add-plan-hint">+ Rencana</div>
                      </div>
                    {/if}
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {:else if currentView === 'week'}
          <div class="week-view">
            <div class="week-header">
              <div class="week-day-header empty-corner"></div>
              {#each weekDays as d}
                <div class="week-day-header clickable" onclick={() => { selectedDate = new Date(d); currentDate = new Date(d); currentView = 'day'; }} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                  <div class="week-day-name">{DAYS[d.getDay()]}</div>
                  <div class="week-day-date">{d.getDate()}</div>
                </div>
              {/each}
            </div>

            <div class="week-allday-row">
              <div class="time-slot allday-slot">All day</div>
              {#each weekDays as d}
                <div class="week-allday-cell" onclick={() => onCellClick(d)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                  {#if loading}
                    <div class="event-item skeleton-loading" aria-hidden="true"></div>
                  {:else if getDayAllDayEvents(d).length}
                    {#each getDayAllDayEvents(d) as ev}
                      <div class="event-item mini allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                        <span class="star-indicator" style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}">
                          {ev.isPlan ? '☆' : '★'}
                        </span>
                        <span class="event-name">{ev.title}</span>
                      </div>
                    {/each}
                  {:else if mode === 'planning'}
                    <div class="add-plan-hint">+ Rencana</div>
                  {/if}
                </div>
              {/each}
            </div>

            <div class="week-grid">
              {#each Array(24) as _, hour}
                <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
                {#each weekDays as d}
                  <div class="hour-cell" onclick={() => onCellClick(d)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                    {#if loading}
                      <div class="event-item skeleton-loading" aria-hidden="true"></div>
                    {:else if getEventsForHour(d, hour).length}
                      {#each getEventsForHour(d, hour) as ev}
                        <div class="event-item mini timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                          <span class="star-indicator" style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}">
                            {ev.isPlan ? '☆' : '★'}
                          </span>
                          <span class="event-time">{ev.startTime}</span>
                          <span class="event-name">{ev.title}</span>
                        </div>
                      {/each}
                    {:else if mode === 'planning'}
                      <div class="add-plan-hint">+</div>
                    {/if}
                  </div>
                {/each}
              {/each}
            </div>
          </div>
        {:else}
          <div class="day-view">
            <div class="day-header">
              <div class="day-title">{DAYS[currentDate.getDay()]}, {MONTHS[currentDate.getMonth()]} {currentDate.getDate()}, {currentDate.getFullYear()}</div>
            </div>

            <div class="day-allday-row">
              <div class="time-slot allday-slot">All day</div>
              <div class="allday-cell" onclick={() => onCellClick(currentDate)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                {#if loading}
                  <div class="event-item skeleton-loading" aria-hidden="true"></div>
                {:else if getDayAllDayEvents(currentDate).length === 0}
                  <span class="allday-placeholder">Tidak ada event</span>
                {:else}
                  {#each getDayAllDayEvents(currentDate) as ev}
                    <div class="event-item allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                      <span class="star-indicator" style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}">
                        {ev.isPlan ? '☆' : '★'}
                      </span>
                      <span class="event-name">{ev.title}</span>
                    </div>
                  {/each}
                {/if}
              </div>
            </div>

            <div class="day-grid">
              {#each Array(24) as _, hour}
                <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
                <div class="hour-cell" onclick={() => onCellClick(currentDate)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                  {#if loading}
                    <div class="event-item skeleton-loading" aria-hidden="true"></div>
                  {:else if getEventsForHour(currentDate, hour).length}
                    {#each getEventsForHour(currentDate, hour) as ev}
                      {#if ev.isPlan && ev.schedule?.length}
                        {#each ev.schedule as s}
                          {#if s.startTime}
                            {@const startH = getEventHour(s.startTime)}
                            {@const endH = s.endTime ? getEventHour(s.endTime) : startH}
                            {#if startH !== null && hour >= startH && hour <= (endH ?? startH)}
                              <div class="event-item timed schedule-item" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                                <span class="star-indicator" style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}">
                                  {ev.isPlan ? '☆' : '★'}
                                </span>
                                <span class="schedule-time-badge">{s.startTime}</span>
                                <span class="schedule-activity">{s.activity || ev.title}</span>
                              </div>
                            {/if}
                          {/if}
                        {/each}
                      {:else}
                        <div class="event-item timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                          <span class="star-indicator" style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}">
                            {ev.isPlan ? '☆' : '★'}
                          </span>
                          <span class="event-time">{ev.startTime}{ev.endTime ? ' – ' + ev.endTime : ''}</span>
                          <span class="event-name">{ev.title}</span>
                        </div>
                      {/if}
                    {/each}
                  {:else if mode === 'planning'}
                    <div class="add-plan-hint">+</div>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </main>
    </div>
  </div>
</div>

{#if feedDetail}
  <div class="modal">
    <div class="modal-backdrop" aria-label="Tutup detail" onclick={() => feedDetail = null} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>
    <div class="modal-dialog feed-detail-dialog">
      <div class="modal-header">
        <h3>Detail Feed</h3>
        <button class="modal-close" onclick={() => feedDetail = null}>×</button>
      </div>
      <div class="modal-body feed-detail-body">
        {#if feedDetail.photos?.length}
          <div class="feed-detail-photos">
            {#each feedDetail.photos as src}<img src={src} alt="Momen" />{/each}
          </div>
        {/if}
        <p class="feed-detail-content">{feedDetail.content}</p>
        <div class="feed-detail-meta">
          <span>{feedDetail.createdAt ? feedDetail.createdAt.slice(0, 10) : ''}</span>
          {#if feedDetail.placeMention}<span>{feedDetail.placeMention}</span>{/if}
          {#if feedDetail.placeName}<span>{feedDetail.placeName}</span>{/if}
        </div>
        {#if feedDetail.rating}<div class="feed-detail-rating">{"★".repeat(feedDetail.rating)}{feedDetail.rating} / 5</div>{/if}
        {#if feedDetail.review}<p class="feed-detail-review">{feedDetail.review}</p>{/if}
        <div class="feed-detail-actions">
          <a href={`/feed?post=${feedDetail.id}`} class="btn-primary small">Buka di Feed</a>
          <button class="btn-secondary small" onclick={() => feedDetail = null}>Tutup</button>
        </div>
      </div>
    </div>
  </div>
{/if}

{#if modalOpen}
  <div class="modal">
    <div class="modal-backdrop" aria-label="Tutup dialog" onclick={closeModal} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>
    <div class="modal-dialog review-modal">
      <div class="modal-header">
        <h3>{editingId ? 'Edit Momen' : 'Tambah Momen'}</h3>
        <button class="modal-close" onclick={closeModal}>×</button>
      </div>
      <form class="modal-body" onsubmit={save} enctype="multipart/form-data">
        {#if error}<p class="form-error">{error}</p>{/if}
        <div class="form-group time-group">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={form.allDay} onchange={() => form.allDay = !form.allDay} />
            Sepanjang hari
          </label>
          <div class="time-inputs" class:hidden={form.allDay}>
            <div class="form-row">
              <div class="form-group">
                <label for="ev-start">Mulai</label>
                <input type="time" class="form-control" id="ev-start" bind:value={form.startTime} />
              </div>
              <div class="form-group">
                <label for="ev-end">Selesai</label>
                <input type="time" class="form-control" id="ev-end" bind:value={form.endTime} />
              </div>
            </div>
          </div>
        </div>
        <div class="form-group rating-group">
          <label for="rating-value">Rating</label>
          <div class="star-rating" role="radiogroup" aria-label="Rating">
            {#each [1,2,3,4,5] as star}
              <button type="button" class="star-btn" class:filled={Number(form.rating) >= star}
                      onclick={() => form.rating = String(star)} aria-label={`${star} bintang`}>★</button>
            {/each}
          </div>
          <input id="rating-value" type="hidden" bind:value={form.rating} />
        </div>
        <div class="form-group">
          <label for="ev-review">Ulasan</label>
          <textarea class="form-control review-text" rows="4" id="ev-review" bind:value={form.review}
                    placeholder="Ceritakan pengalamanmu..." required></textarea>
          <div class="char-count">{form.review.length}/1000</div>
        </div>
        <div class="form-group">
          <label for="ev-photos">Foto (maks 5)</label>
          <input type="file" class="form-control" accept="image/*" multiple id="ev-photos" onchange={handlePhotos} />
          <div class="photo-previews">
            {#each photoPreviews as preview}
              <div class="photo-preview">
                <img src={preview} alt="Preview" />
                <button type="button" class="remove-photo" onclick={() => removePhoto(preview)}>×</button>
              </div>
            {/each}
          </div>
        </div>
        <div class="form-group">
          <label for="ev-location">Lokasi (opsional)</label>
          <input type="text" class="form-control" id="ev-location" bind:value={form.location} placeholder="Nama tempat / alamat" />
        </div>
        <input type="hidden" bind:value={form.title} />
        <input type="hidden" bind:value={form.date} />
        <input type="hidden" bind:value={form.allDay} />
        <input type="hidden" bind:value={form.description} />
        <div class="modal-footer">
          <button type="button" class="btn-secondary" onclick={closeModal}>Batal</button>
          {#if editingId}<button type="button" class="btn-danger" onclick={remove}>Hapus</button>{/if}
          <button type="submit" class="btn-primary" disabled={!form.rating || !form.review.trim()}>Simpan</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if planModalOpen}
  <div class="modal">
    <div class="modal-backdrop" aria-label="Tutup dialog rencana" onclick={closePlanModal} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>
    <div class="modal-dialog plan-modal">
      <div class="modal-header">
        <h3>{editingPlanId ? 'Edit Rencana' : 'Tambah Rencana'}</h3>
        <button class="modal-close" onclick={closePlanModal}>×</button>
      </div>
      <form class="modal-body" onsubmit={submitPlan}>
        {#if planError}<p class="plan-error">{planError}</p>{/if}
        <div class="form-group">
          <label for="plan-date">Tanggal</label>
          <input type="date" class="form-control" id="plan-date" bind:value={planDate} readonly />
        </div>
        <div class="form-group">
          <label for="plan-title">Judul</label>
          <input class="form-control" id="plan-title" bind:value={planForm.title} placeholder="Mis. Koki bulan ini" maxlength="255" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="plan-place">@Place</label>
            <input class="form-control" id="plan-place" bind:value={planForm.location} placeholder="Nama tempat" />
          </div>
          <div class="form-group">
            <label for="plan-tags">Kategori / Tag</label>
            <input class="form-control" id="plan-tags" bind:value={planForm.tags} placeholder="masak, keluarga" />
          </div>
        </div>
        <div class="form-group">
          <label for="plan-notes">Catatan</label>
          <textarea class="form-control" rows="3" id="plan-notes" bind:value={planForm.content} placeholder="Detail, referensi, atau ide..."></textarea>
        </div>
        <div class="form-group">
          <div class="form-label">Jadwal Kegiatan</div>
          <div class="schedule-input">
            {#each planForm.schedule as item, i}
              <div class="schedule-row">
                <input type="time" class="form-control time-input w-32 shrink-0 rounded-lg border-slate-200 text-sm" bind:value={item.startTime} placeholder="07:01" />
                <input type="text" class="form-control flex-1 min-w-0 rounded-lg border-slate-200 text-sm" bind:value={item.activity} placeholder="Mis. Ketemu di sini / Sarapan pagi" />
                <button type="button" class="icon-btn" onclick={() => removeScheduleItem(i)} aria-label="Hapus baris jadwal">×</button>
              </div>
            {/each}
            <button type="button" class="add-item-btn" onclick={addScheduleItem}>+ Tambah jadwal</button>
          </div>
        </div>
        <div class="form-group">
          <div class="form-label">Foto</div>
          <div class="photo-upload">
            <label class="file-btn" for="plan-photos">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></svg>
              <span>Foto</span>
              {#if planForm.photos.filter(p => p.kind === 'new').length > 0}<span class="count">+{planForm.photos.filter(p => p.kind === 'new').length}</span>{/if}
            </label>
            <input type="file" id="plan-photos" accept="image/*" multiple onchange={handlePlanPhotos} hidden />
            {#if planForm.photos.length > 0}
              <div class="photo-previews">
                {#each planForm.photos as photo, i}
                  <div class="preview-wrap">
                    <img src={photo.kind === 'existing' ? photo.ref : photo.preview} alt="preview" />
                    <button type="button" class="remove" onclick={() => removePlanPhoto(i)}>×</button>
                    {#if photo.kind === 'existing' && !photo.keep}<span class="deleted-badge">Akan dihapus</span>{/if}
                  </div>
                {/each}
              </div>
            {/if}
            <p class="photo-hint">PNG/JPG, max 25MB per foto. Foto dikompres otomatis (max 1200px).</p>
          </div>
        </div>
        <div class="modal-footer">
          {#if editingPlanId}
            <button type="button" class="btn-danger" onclick={(e) => requestDeletePlan(editingPlanId!, e)}>Hapus rencana</button>
          {/if}
          <button type="button" class="btn-secondary" onclick={closePlanModal}>Batal</button>
          <button type="submit" class="btn-primary plan-submit" disabled={planBusy === 'create' || planBusy === 'update'}>
            {planBusy ? 'Menyimpan...' : (editingPlanId ? 'Simpan perubahan' : 'Simpan rencana')}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if dayModalOpen}
  <div class="modal day-modal">
    <div class="modal-backdrop" aria-label="Tutup dialog" onclick={closeDayModal} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>
    <div class="modal-dialog day-modal-dialog">
      <div class="modal-header">
        <h3>{dayModalDate ? formatDateID(dayModalDate) : 'Detail Hari'}</h3>
        <span class="event-count">{dayModalEvents.length} aktivitas</span>
        <button class="modal-close" onclick={closeDayModal}>×</button>
      </div>
      <div class="modal-body day-modal-body">
        {#if dayModalLoading}
          <div class="day-modal-loading">Memuat detail...</div>
        {:else if dayModalEvents.length === 0}
          <div class="day-modal-empty">
            <p>Tidak ada aktivitas pada tanggal ini.</p>
            {#if mode === 'planning'}
              <button class="btn-primary mini" onclick={() => { closeDayModal(); if (dayModalDate) openPlanModal(fmt(dayModalDate)); }}>
                + Tambah Rencana
              </button>
            {/if}
          </div>
        {:else}
          <div class="day-event-list">
            {#each dayModalEvents as ev}
              <div class="day-event-item">
                <div class="day-event-header">
                  <span
                    class="day-event-star"
                    style="color: {(ev.color && /^#[0-9a-fA-F]{6}$/.test(ev.color)) ? ev.color : getUserColor(ev.userId || '', ev.username || '')}"
                  >
                    {ev.isPlan ? '☆' : '★'}
                  </span>
                  <div class="day-event-author">
                    {#if ev.avatarUrl}
                      <img class="day-event-avatar" src={ev.avatarUrl} alt={ev.displayName || ev.username || ''} />
                    {:else if ev.userId}
                      <img class="day-event-avatar" src={"/api/users/avatar/" + ev.userId} alt={ev.displayName || ev.username || ''} />
                    {/if}
                    <span class="day-event-name">{ev.displayName || ev.username || 'Unknown'}</span>
                  </div>
                </div>
                {#if ev.startTime && !ev.allDay}
                  <div class="day-event-time">{formatTime12(ev.startTime)}{ev.endTime ? ' – ' + formatTime12(ev.endTime) : ''}</div>
                {/if}
                {#if ev.location}
                  <div class="day-event-location">@{ev.location}</div>
                {/if}
                {#if ev.trackFromPost && dayModalFeedPosts[ev.trackFromPost]}
                  {@const fp = dayModalFeedPosts[ev.trackFromPost]}
                    {#if fp.content}
                      <div class="day-event-content">{fp.content}</div>
                    {/if}
                    {#if fp.photos?.length}
                      <div class="day-event-photos">
                        {#each fp.photos.slice(0, 3) as src}
                          <img src={src} alt="Momen" />
                        {/each}
                      </div>
                    {/if}
                    {#if fp.placeMention || fp.placeName}
                      <div class="day-event-place">
                        {#if fp.placeMention}@{fp.placeMention}{/if}
                        {#if fp.placeName && fp.placeMention !== fp.placeName} · {fp.placeName}{/if}
                      </div>
                    {/if}
                    <a href={`/feed?post=${fp.id}`} class="day-event-link" target="_blank">Buka postingan &rarr;</a>
                {:else}
                  {#if ev.content}
                    <div class="day-event-content">{ev.content}</div>
                  {/if}
                  {#if ev.photos?.length}
                    <div class="day-event-photos-collage" aria-label="Buka galeri foto" onclick={() => openLightbox(ev.photos!, 0)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
                      {#if ev.photos.length <= 4}
                        {#each ev.photos as src}
                          <div class="collage-item" style="width: {ev.photos.length === 1 ? '120px' : ev.photos.length === 2 ? '140px' : '100px'}; height: {ev.photos.length === 1 ? '120px' : '90px'};">
                            <img src={src} alt="Foto rencana" />
                          </div>
                        {/each}
                      {:else}
                        {#each ev.photos.slice(0, 4) as src}
                          <div class="collage-item" style="width: 80px; height: 80px;">
                            <img src={src} alt="Foto rencana" />
                          </div>
                        {/each}
                        <div class="collage-item" style="width: 80px; height: 80px; display: flex; align-items: center; justify-content: center; background: #f1f5f9; color: #64748b; font-size: 14px; font-weight: 600;">+{ev.photos.length - 4}</div>
                      {/if}
                    </div>
                  {/if}
                  {#if ev.isPlan && ev.schedule?.length}
                    <div class="day-event-schedule">
                      {#each ev.schedule as item}
                        <div class="schedule-rundown">
                          {#if item.startTime}
                            <span class="schedule-time-badge">{item.startTime}</span>
                          {/if}
                          {#if item.activity}
                            <span class="schedule-activity">{item.activity}</span>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  {:else if ev.isPlan && ev.checklist?.length}
                    <div class="day-event-checklist">
                      {#each ev.checklist as item}
                        <div class="check-item">
                          <input type="checkbox" checked={item.done} disabled />
                          <span class:done={item.done}>{item.text}</span>
                        </div>
                      {/each}
                    </div>
                  {/if}
                {/if}
                <div class="day-event-footer">
                  {#if ev.isPlan && ev.planStatus}
                    <span class="plan-status" class:done={ev.planStatus === 'done'}>
                      {ev.planStatus === 'done' ? '✓ Selesai' : 'Rencana'}
                    </span>
                  {/if}
                  {#if currentUser && (ev.isPlan || ev.userId === currentUser.id) && (currentUser.id || currentUser.role === 'admin')}
                    <div class="day-event-actions">
                      <button class="btn-mini" onclick={() => { closeDayModal(); openEditPlan(ev, new Event('click')); }}>Edit</button>
                      <button class="btn-mini danger" onclick={() => requestDeletePlan(ev.id, new Event('click'))}>Hapus</button>
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

{#if lightbox}
  <div class="lb-backdrop" aria-label="Tutup galeri" onclick={closeLightbox} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
    <div class="lb-card">
      <button class="lb-close" onclick={closeLightbox}>×</button>
      <div class="lb-stage">
        <button class="lb-nav" onclick={() => lbStep(-1)}>‹</button>
        <img src={lightbox.photos[lightbox.index]} alt={`Galeri acara ${lightbox.index + 1} dari ${lightbox.photos.length}`} />
        <button class="lb-nav" style="right: 8px; left: auto;" onclick={() => lbStep(1)}>›</button>
      </div>
      <div class="lb-thumbs">
        {#each lightbox.photos as src, i}
          <div class="lb-thumb" class:active={i === lightbox.index} aria-label={`Thumbnail ${i + 1}`} onclick={() => { const lb = lightbox; if (lb) lightbox = { photos: lb.photos, index: i }; }} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
            <img src={src} alt="Thumb" />
          </div>
        {/each}
      </div>
      <div class="lb-count">{lightbox.index + 1} / {lightbox.photos.length}</div>
    </div>
  </div>
{/if}

{#if planDeleteConfirm}
  <div class="modal" style="z-index: 1100;">
    <div class="modal-backdrop" aria-label="Batalkan hapus rencana" onclick={cancelDeletePlan} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}></div>
    <div class="modal-dialog delete-confirm">
      <div class="confirm-text">
        <h3>Hapus rencana ini?</h3>
        <p>Tindakan ini tidak dapat dibatalkan. Semua foto, jadwal, dan catatan terkait akan dihapus permanen.</p>
      </div>
      <div class="confirm-actions">
        <button class="btn-secondary" onclick={cancelDeletePlan}>Batal</button>
        <button class="btn-danger" disabled={!!planBusy} onclick={confirmDeletePlan}>
          {planBusy ? 'Menghapus...' : 'Hapus permanen'}
        </button>
      </div>
    </div>
  </div>
{/if}


