<script lang="ts">
  import { onMount } from 'svelte';

  type Ev = {
    id: string; title: string; date: string; content?: string;
    startTime?: string | null; endTime?: string | null;
    allDay: boolean; location?: string; photos?: string[];
    rating?: number | null; review?: string | null;
  };

  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  let currentView = $state('month');
  let currentDate = $state(new Date());
  let selectedDate = $state(new Date());
  let events = $state<Ev[]>([]);
  let miniDate = $state(new Date());
  let modalOpen = $state(false);
  let editingId = $state<string | null>(null);
  let error = $state('');
  let sidebarOpen = $state(false);

  function toggleSidebar() { sidebarOpen = !sidebarOpen; }
  function closeSidebar() { sidebarOpen = false; }

  let form = $state({ title: '', date: '', allDay: true, description: '', location: '', rating: '', review: '', photos: [] as File[] });
  let photoPreviews = $state<string[]>([]);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const sameDay = (a: Date, b: Date) =>
    a.getDate()===b.getDate() && a.getMonth()===b.getMonth() && a.getFullYear()===b.getFullYear();

  async function loadEvents() {
    try {
      const res = await fetch('/api/posts?limit=500', { credentials: 'include' });
      if (!res.ok) { events = []; return; }
      const json = await res.json();
      events = (json.data || []).map((p: any) => ({
        id: p.id, title: p.title, date: p.date_key || p.dateKey, content: p.content || '',
        startTime: p.startTime || null, endTime: p.endTime || null,
        allDay: p.allDay ?? true, location: p.location || '',
        rating: p.rating ?? null, review: p.review ?? null,
        photos: p.photos || [],
      }));
    } catch { events = []; }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && modalOpen) {
      closeModal();
    }
  }

  onMount(() => {
    loadEvents();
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
    const work = currentView === 'workweek';
    const n = work ? 5 : 7, off = work ? 1 : 0;
    const out: Date[] = [];
    for (let i = 0; i < n; i++) { const d = new Date(start); d.setDate(d.getDate() + i + off); out.push(d); }
    return out;
  });

  const navTitle = $derived.by(() => {
    if (currentView === 'day') {
      return `${DAYS[currentDate.getDay()]}, ${MONTHS[currentDate.getMonth()]} ${currentDate.getDate()}, ${currentDate.getFullYear()}`;
    }
    if (currentView === 'week' || currentView === 'workweek') {
      if (weekDays.length === 0) return '';
      const f = weekDays[0], l = weekDays[weekDays.length - 1];
      if (f.getMonth() === l.getMonth()) {
        return `${MONTHS[f.getMonth()]} ${f.getDate()} – ${l.getDate()}, ${f.getFullYear()}`;
      }
      return `${MONTHS[f.getMonth()]} ${f.getDate()} – ${MONTHS[l.getMonth()]} ${l.getDate()}, ${l.getFullYear()}`;
    }
    return `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  });

  function eventsOn(key: string) { return events.filter(e => e.date === key); }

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
      return e.allDay || !e.startTime || getEventHour(e.startTime) === null;
    });
  }

  function getEventsForHour(date: Date, hour: number) {
    const key = fmt(date);
    return events.filter(e => {
      if (e.date !== key) return false;
      if (e.allDay || !e.startTime) return false;
      return getEventHour(e.startTime) === hour;
    });
  }

  function openNew(date?: Date, hour?: number) {
    const target = date ? new Date(date) : (currentView === 'day' ? new Date(currentDate) : new Date(selectedDate));
    selectedDate = new Date(target);
    currentDate = new Date(target);
    miniDate = new Date(target);
    editingId = null;
    error = '';
    photoPreviews = [];
    form = {
      title: '',
      date: fmt(target),
      allDay: true,
      startTime: '',
      endTime: '',
      description: '',
      location: '',
      rating: '',
      review: '',
      photos: [],
    };
    modalOpen = true;
  }

  function openEdit(ev: Ev, e: Event) {
    e.stopPropagation();
    editingId = ev.id;
    error = '';
    photoPreviews = ev.photos ? [...ev.photos] : [];
    const parts = ev.date.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const evDate = new Date(parts[0], parts[1] - 1, parts[2]);
      selectedDate = evDate;
      currentDate = evDate;
      miniDate = evDate;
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
    if (form.photos.length + newFiles.length > 5) {
      error = 'Maksimal 5 foto';
      return;
    }
    for (const file of newFiles) {
      form.photos.push(file);
      photoPreviews.push(URL.createObjectURL(file));
    }
    input.value = '';
  }

  function removePhoto(previewUrl: string) {
    const idx = photoPreviews.indexOf(previewUrl);
    if (idx !== -1) {
      photoPreviews.splice(idx, 1);
      form.photos.splice(idx, 1);
      URL.revokeObjectURL(previewUrl);
    }
  }

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    if (!form.rating || !form.review.trim()) { error = 'Rating dan ulasan wajib diisi'; return; }
    // Auto-generate title from review if empty
    const title = form.title.trim() || form.review.trim().slice(0, 50);
    const formData = new FormData();
    formData.append('title', title);
    formData.append('dateKey', form.date);
    formData.append('content', form.description);
    formData.append('allDay', String(form.allDay));
    formData.append('startTime', form.startTime);
    formData.append('endTime', form.endTime);
    formData.append('location', form.location);
    formData.append('rating', String(form.rating));
    formData.append('review', form.review.trim());
    for (const file of form.photos) {
      formData.append('photos', file);
    }
    const url = editingId ? `/api/posts/${editingId}` : '/api/posts';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await fetch(url, { method, credentials: 'include', body: formData });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      error = j?.error?.message || `Save failed (${res.status})`;
      return;
    }
    await loadEvents();
    const parts = form.date.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const evDate = new Date(parts[0], parts[1] - 1, parts[2]);
      selectedDate = evDate;
      currentDate = evDate;
      miniDate = evDate;
    }
    closeModal();
  }

  async function remove() {
    if (!editingId || !confirm('Delete this event?')) return;
    const res = await fetch(`/api/posts/${editingId}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) { error = 'Delete failed'; return; }
    await loadEvents();
    closeModal();
  }

  function switchView(v: string) {
    currentView = v;
    if (v === 'day') {
      currentDate = new Date(selectedDate);
    }
    closeSidebar();
  }

  function goToday() { currentDate = new Date(); selectedDate = new Date(); miniDate = new Date(); }

  function navDate(dir: number) {
    const d = new Date(currentDate);
    if (currentView === 'day') {
      d.setDate(d.getDate() + dir);
    } else if (currentView === 'week' || currentView === 'workweek') {
      d.setDate(d.getDate() + dir * 7);
    } else {
      d.setMonth(d.getMonth() + dir);
    }
    currentDate = d;
    selectedDate = new Date(d);
    miniDate = new Date(d);
  }
</script>

<svelte:head>
  <title>Calendar - Hub App</title>
  <link rel="stylesheet" href="/assets/css/outlook-calendar.css" />
</svelte:head>

<div class="cal-app">
  <header class="calendar-toolbar">
    <div class="toolbar-left">
      <button class="toolbar-btn sidebar-toggle" onclick={toggleSidebar} aria-label="Toggle sidebar">☰</button>
      <button class="btn-primary" onclick={() => openNew()}><span>+ New event</span></button>
    </div>
    <div class="toolbar-center">
      {#each ['day','workweek','week','month'] as v}
        <button class="view-btn" data-icon={v === 'day' ? '📅' : v === 'workweek' ? '💼' : v === 'week' ? '📆' : '🗓️'} class:active={currentView === v} onclick={() => switchView(v)}>{v === 'workweek' ? 'Work week' : v[0].toUpperCase() + v.slice(1)}</button>
      {/each}
    </div>
    <div class="toolbar-right">
      <button class="toolbar-btn" onclick={() => window.print()}><span>Print</span></button>
    </div>
  </header>

  <div class="sidebar-overlay" class:visible={sidebarOpen} onclick={closeSidebar}></div>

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
                 onclick={() => { selectedDate = new Date(c.date); currentDate = new Date(c.date); miniDate = new Date(c.date); closeSidebar(); }}>
              {c.date.getDate()}
            </div>
          {/each}
        </div>
      </div>
    </aside>

    <main class="calendar-main">
      <div class="calendar-header">
        <div class="calendar-nav">
          <button class="nav-btn" onclick={goToday}>Today</button>
          <button class="nav-btn-icon" onclick={() => navDate(-1)}>‹</button>
          <button class="nav-btn-icon" onclick={() => navDate(1)}>›</button>
          <div class="current-month">{navTitle}</div>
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
                   onclick={() => openNew(c.date)}>
                <div class="day-number">{c.date.getDate()}</div>
                {#if eventsOn(c.key).length}
                  <div class="day-events">
                    {#each eventsOn(c.key).slice(0,3) as ev}
                      <div class="event-item" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEdit(ev, e)}>
                        {#if ev.startTime}<span class="event-time">{ev.startTime}</span>{/if}
                        <span class="event-name">{ev.title}</span>
                      </div>
                    {/each}
                    {#if eventsOn(c.key).length > 3}
                      <div class="more-events">+{eventsOn(c.key).length - 3} more</div>
                    {/if}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {:else if currentView === 'week' || currentView === 'workweek'}
        <div class="week-view">
          <div class="week-header">
            <div class="week-day-header empty-corner"></div>
            {#each weekDays as d}
              <div class="week-day-header clickable" onclick={() => { selectedDate = new Date(d); currentDate = new Date(d); currentView = 'day'; }}>
                <div class="week-day-name">{DAYS[d.getDay()]}</div>
                <div class="week-day-date">{d.getDate()}</div>
              </div>
            {/each}
          </div>

          <div class="week-allday-row">
            <div class="time-slot allday-slot">All day</div>
            {#each weekDays as d}
              <div class="week-allday-cell" onclick={() => openNew(d)}>
                {#each getDayAllDayEvents(d) as ev}
                  <div class="event-item mini allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEdit(ev, e)}>
                    <span class="event-name">{ev.title}</span>
                  </div>
                {/each}
              </div>
            {/each}
          </div>

          <div class="week-grid">
            {#each Array(24) as _, hour}
              <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
              {#each weekDays as d}
                <div class="hour-cell" onclick={() => openNew(d, hour)}>
                  {#each getEventsForHour(d, hour) as ev}
                    <div class="event-item mini timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEdit(ev, e)}>
                      {#if ev.startTime}<span class="event-time">{ev.startTime}</span>{/if}
                      <span class="event-name">{ev.title}</span>
                    </div>
                  {/each}
                </div>
              {/each}
            {/each}
          </div>
        </div>
      {:else}
        <div class="day-view">
          <div class="day-header">
            <div class="day-title">{DAYS[currentDate.getDay()]}, {MONTHS[currentDate.getMonth()]} {currentDate.getDate()}, {currentDate.getFullYear()}</div>
            <button class="btn-primary mini" onclick={() => openNew(currentDate)}>+ Event hari ini</button>
          </div>

          <div class="day-allday-row">
            <div class="time-slot allday-slot">All day</div>
            <div class="allday-cell" onclick={() => openNew(currentDate)}>
              {#if getDayAllDayEvents(currentDate).length === 0}
                <span class="allday-placeholder">+ Klik untuk tambah event harian</span>
              {:else}
                {#each getDayAllDayEvents(currentDate) as ev}
                                  <div class="event-item allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEdit(ev, e)}>
                                    <span class="event-name">{ev.title}</span>
                                    {#if ev.rating}<span class="event-rating">{"★".repeat(Math.min(ev.rating, 5))}</span>{/if}
                                  </div>
                                {/each}
              {/if}
            </div>
          </div>

          <div class="day-grid">
            {#each Array(24) as _, hour}
              <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
              <div class="hour-cell" onclick={() => openNew(currentDate, hour)}>
                {#each getEventsForHour(currentDate, hour) as ev}
                                  <div class="event-item timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEdit(ev, e)}>
                                    <span class="event-time">{ev.startTime}{ev.endTime ? ' – ' + ev.endTime : ''}</span>
                                    <span class="event-name">{ev.title}</span>
                                    {#if ev.rating}<span class="event-rating">{"★".repeat(Math.min(ev.rating, 5))}</span>{/if}
                                  </div>
                                {/each}
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </main>
  </div>
</div>

{#if modalOpen}
  <div class="modal">
    <div class="modal-backdrop" onclick={closeModal}></div>
    <div class="modal-dialog review-modal">
      <div class="modal-header">
        <h3>{editingId ? 'Edit Momen' : 'Tambah Momen'}</h3>
        <button class="modal-close" onclick={closeModal}>×</button>
      </div>
      <form class="modal-body" onsubmit={save} enctype="multipart/form-data">
        {#if error}<p class="form-error">{error}</p>{/if}
        
        <!-- Time planning - for scheduling -->
        <div class="form-group time-group">
          <label class="checkbox-label">
            <input type="checkbox" bind:checked={form.allDay} onchange={() => form.allDay = !form.allDay} />
            Sepanjang hari
          </label>
          <div class="time-inputs" class:hidden={form.allDay}>
            <div class="form-row">
              <div class="form-group">
                <label>Mulai</label>
                <input type="time" class="form-control" bind:value={form.startTime} />
              </div>
              <div class="form-group">
                <label>Selesai</label>
                <input type="time" class="form-control" bind:value={form.endTime} />
              </div>
            </div>
          </div>
        </div>
        
        <!-- Rating - prominent like Google Reviews -->
        <div class="form-group rating-group">
          <label>Rating</label>
          <div class="star-rating" role="radiogroup" aria-label="Rating">
            {#each [1,2,3,4,5] as star}
              <button type="button" class="star-btn" class:filled={form.rating >= star} 
                      onclick={() => form.rating = star} aria-label={`${star} bintang`}>
                ★
              </button>
            {/each}
          </div>
          <input type="hidden" bind:value={form.rating} />
        </div>
        
        <!-- Review text - main focus -->
        <div class="form-group">
          <label>Ulasan <span class="required" style="display:none">*</span></label>
          <textarea class="form-control review-text" rows="4" bind:value={form.review} 
                    placeholder="Ceritakan pengalamanmu... (aktivitas, catatan, rencana)" required></textarea>
          <div class="char-count">{form.review.length}/1000</div>
        </div>
        
        <!-- Photos -->
        <div class="form-group">
          <label>Foto (maks 5)</label>
          <input type="file" class="form-control" accept="image/*" multiple onchange={handlePhotos} />
          <div class="photo-previews">
            {#each photoPreviews as preview}
              <div class="photo-preview">
                <img src={preview} alt="Preview" />
                <button type="button" class="remove-photo" onclick={() => removePhoto(preview)}>×</button>
              </div>
            {/each}
          </div>
        </div>
        
        <!-- Location - optional -->
        <div class="form-group">
          <label>Lokasi (opsional)</label>
          <input type="text" class="form-control" bind:value={form.location} placeholder="Nama tempat / alamat" />
        </div>
        
        <!-- Hidden fields for compatibility -->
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

<style>
  .cal-app { height: 100%; display: flex; flex-direction: column; background: var(--bg); flex: 1; }
  .form-error { color: var(--accent); font-size: 13px; margin-bottom: 8px; font-weight: 600; }

  /* ===== Review Modal (Google Review style) ===== */
  .review-modal { max-width: 520px; }
  .rating-group { margin-bottom: 16px; }
  .rating-group label { display: block; font-weight: 600; margin-bottom: 8px; color: var(--text); }
  .star-rating { display: flex; gap: 4px; }
  .star-btn { background: none; border: none; font-size: 28px; color: var(--border); cursor: pointer; transition: transform 0.1s, color 0.1s; padding: 0; line-height: 1; }
  .star-btn:hover { transform: scale(1.15); }
  .star-btn.filled { color: #f5a623; }
  .star-btn:focus { outline: 2px solid var(--accent); border-radius: 4px; }
  .review-text { resize: vertical; min-height: 100px; }
  .char-count { font-size: 11px; color: var(--text-muted); text-align: right; margin-top: 4px; }
  .modal-dialog.review-modal .modal-body { padding: 20px 24px; }
  .modal-dialog.review-modal .form-group { margin-bottom: 16px; }
  .modal-dialog.review-modal .modal-footer { padding-top: 8px; border-top: 1px solid var(--border); margin-top: 8px; }
  .modal-dialog.review-modal .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

  /* ===== Time Planning ===== */
  .time-group { margin-bottom: 16px; }
  .time-inputs.hidden { display: none; }
  .time-inputs .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .time-inputs label { font-size: 13px; font-weight: 500; color: var(--text-muted); }
  input[type="time"].form-control { padding: 10px 12px; font-size: 14px; }

  /* ===== Mobile Responsive ===== */
  @media (max-width: 768px) {
    /* Toolbar: stack, hide labels on view btns, compact */
    .calendar-toolbar {
      height: auto;
      padding: 8px 12px;
      gap: 8px;
      flex-wrap: wrap;
    }
    .toolbar-left { order: 1; width: 100%; justify-content: flex-start; }
    .toolbar-center { order: 3; width: 100%; justify-content: center; gap: 4px; }
    .toolbar-right { order: 2; }
    .btn-primary span { display: none; }
    .btn-primary { padding: 8px; min-width: 44px; justify-content: center; }
    .view-btn { padding: 6px 8px; font-size: 11px; min-height: 44px; }
    .view-btn span { display: none; }
    .view-btn::before { content: attr(data-icon); font-size: 14px; }
    .toolbar-btn span { display: none; }
    .toolbar-btn { padding: 8px; min-width: 44px; }

    /* Sidebar: drawer overlay */
    .calendar-sidebar {
      position: fixed;
      left: -250px;
      top: 48px;
      bottom: 0;
      width: 250px;
      z-index: 200;
      box-shadow: var(--shadow-lg);
      transition: left 0.25s ease;
    }
    .calendar-sidebar.open { left: 0; }
    .sidebar-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.3);
      z-index: 199;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
    }
    .sidebar-overlay.visible { opacity: 1; pointer-events: auto; }

    /* Main area: full width */
    .calendar-layout { flex-direction: column; }
    .calendar-main { width: 100%; }

    /* Month view: horizontal scroll */
    .month-view { overflow-x: auto; }
    .weekday-headers { min-width: 600px; }
    .calendar-grid { min-width: 600px; }
    .calendar-day { min-width: 85px; min-height: 70px; padding: 3px; }
    .day-number { font-size: 11px; padding: 2px 4px; }
    .calendar-day.today .day-number { width: 20px; height: 20px; font-size: 11px; }
    .event-item { font-size: 10px; padding: 2px 6px; border-left-width: 2px; }
    .event-time { display: none; }
    .more-events { font-size: 10px; padding: 1px 4px; }

    /* Week view: horizontal scroll, compact time labels */
    .week-view { overflow-x: auto; }
    .week-header { min-width: 600px; }
    .week-grid { min-width: 600px; }
    .week-day-header { min-width: 85px; padding: 6px 2px; }
    .week-day-name { font-size: 9px; }
    .week-day-date { font-size: 13px; }
    .week-day-header.today .week-day-date { width: 24px; height: 24px; font-size: 11px; }
    .time-slot { display: none; }
    .week-allday-row { min-width: 600px; }
    .week-allday-cell { min-width: 85px; padding: 3px; min-height: 30px; }
    .hour-cell { min-width: 85px; min-height: 48px; padding: 2px 4px; }
    .event-item.mini { font-size: 9px; padding: 1px 4px; }

    /* Day view: horizontal scroll */
    .day-view { overflow-x: auto; }
    .day-header { padding: 10px 12px; flex-wrap: wrap; gap: 8px; }
    .day-title { font-size: 16px; }
    .btn-primary.mini { padding: 8px 12px; font-size: 12px; }
    .day-allday-row { min-width: 320px; }
    .allday-slot { display: none; }
    .allday-cell { min-width: 260px; padding: 6px 8px; }
    .day-grid { min-width: 320px; }
    .hour-cell { min-width: 260px; min-height: 52px; padding: 4px 6px; }
    .event-item { font-size: 11px; padding: 3px 8px; }

    /* Modal: full screen on mobile */
    .modal { align-items: flex-end; padding: 0; }
    .modal-dialog {
      width: 100%;
      max-width: 100%;
      max-height: 90vh;
      height: 90vh;
      border-radius: 16px 16px 0 0;
      margin: 0;
    }
    .modal-body { padding: 16px; max-height: calc(90vh - 120px); }
    .form-row { grid-template-columns: 1fr; gap: 0; }
    .form-control { font-size: 16px; padding: 12px; /* prevent zoom on iOS */ }
    textarea.form-control { font-size: 16px; }
    .modal-footer { padding: 12px 16px; flex-wrap: wrap; }
    .modal-footer button { flex: 1; min-height: 44px; justify-content: center; }

    /* Photo previews: wrap */
    .photo-previews { display: flex; flex-wrap: wrap; gap: 6px; }
    .photo-preview { width: 60px; height: 60px; }
    .photo-preview img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
    .remove-photo { width: 24px; height: 24px; font-size: 16px; line-height: 1; }

    /* Touch targets: min 44px */
    .calendar-day, .week-allday-cell, .hour-cell, .week-day-header.clickable,
    .allday-cell, .mini-date, .nav-btn, .nav-btn-icon,
    .view-btn, .toolbar-btn, .btn-primary, .btn-secondary, .btn-danger,
    .modal-close, .mini-nav-btn { min-height: 44px; min-width: 44px; }

    /* Form labels stacked */
    .form-group label { font-size: 13px; margin-bottom: 4px; }
    .checkbox-label { font-size: 14px; }

    /* Calendar nav compact */
    .calendar-header { height: auto; padding: 8px 12px; }
    .calendar-nav { gap: 8px; flex-wrap: wrap; }
    .current-month { font-size: 16px; margin-left: 0; }
    .nav-btn, .nav-btn-icon { min-height: 40px; }
  }

  /* Extra small: < 480px */
  @media (max-width: 480px) {
    .calendar-toolbar { padding: 6px 8px; }
    .btn-primary { padding: 6px; min-width: 40px; }
    .view-btn { padding: 5px 6px; min-height: 40px; }
    .calendar-sidebar { width: 100%; left: -100%; }
    .calendar-sidebar.open { left: 0; }
    .month-view, .week-view, .day-view { font-size: 12px; }
    .modal-dialog { height: 95vh; max-height: 95vh; border-radius: 12px 12px 0 0; }
    .modal-body { padding: 12px; }
    .form-control { padding: 10px; }
  }

  /* Landscape mobile */
  @media (max-width: 768px) and (orientation: landscape) {
    .modal-dialog { height: 80vh; max-height: 80vh; }
    .modal-body { max-height: calc(80vh - 100px); }
    .calendar-sidebar { top: 48px; height: calc(100vh - 48px); }
  }
</style>
