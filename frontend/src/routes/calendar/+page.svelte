<script lang="ts">
  import { onMount } from 'svelte';

  type Ev = {
    id: string; title: string; date: string; content?: string;
    startTime?: string | null; endTime?: string | null;
    allDay: boolean; location?: string; photos?: string[];
    rating?: number | null; review?: string | null;
    isPlan?: boolean; planStatus?: string; tags?: string | null;
    checklist?: any[]; trackFromPost?: string | null; completedAt?: string | null;
  };

  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const todayISO = () => new Date().toISOString().slice(0, 10);

  let mode = $state<'calendar' | 'planning'>('calendar');
  let currentView = $state<'month' | 'week' | 'workweek' | 'day'>('month');
  let currentDate = $state(new Date());
  let selectedDate = $state(new Date());
  let miniDate = $state(new Date());
  let events = $state<Ev[]>([]);
  let loading = $state(true);
  let sidebarOpen = $state(false);

  // Event detail / edit modal
  let modalOpen = $state(false);
  let editingId = $state<string | null>(null);
  let error = $state('');

  // Add-plan modal (planning mode)
  let planModalOpen = $state(false);
  let planDate = $state<string>('');
  let planForm = $state({
    title: '', location: '', tags: '', content: '',
    checklist: [] as { text: string; done: boolean }[],
  });
  let planError = $state('');
  let planBusy = $state('');

  // Feed detail modal (trackFromPost)
  let feedDetail: any = $state(null);

  let form = $state({ title: '', date: '', allDay: true, description: '', location: '', rating: '', review: '', photos: [] as File[], startTime: '', endTime: '' });
  let photoPreviews = $state<string[]>([]);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const sameDay = (a: Date, b: Date) =>
    a.getDate()===b.getDate() && a.getMonth()===b.getMonth() && a.getFullYear()===b.getFullYear();

  async function loadEvents() {
    loading = true;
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
        isPlan: p.is_plan ?? false, planStatus: p.plan_status || 'scheduled',
        tags: p.tags || null, checklist: p.checklist || [],
        trackFromPost: p.track_from_post || null, completedAt: p.completed_at || null,
      }));
    } catch { events = []; }
    finally { loading = false; }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') { closeModal(); closePlanModal(); }
  }

  function toggleSidebar() { sidebarOpen = !sidebarOpen; }
  function closeSidebar() { sidebarOpen = false; }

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

  function switchView(v: string) {
    currentView = v as any;
    if (v === 'day') currentDate = new Date(selectedDate);
    closeSidebar();
  }

  function goToday() { currentDate = new Date(); selectedDate = new Date(); miniDate = new Date(); }

  function navDate(dir: number) {
    const d = new Date(currentDate);
    if (currentView === 'day') d.setDate(d.getDate() + dir);
    else if (currentView === 'week' || currentView === 'workweek') d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    currentDate = d;
    selectedDate = new Date(d);
    miniDate = new Date(d);
  }

  // ---- Cell click behavior ----
  function onCellClick(date: Date, hour?: number) {
    if (mode === 'planning') {
      selectedDate = new Date(date); currentDate = new Date(date); miniDate = new Date(date);
      openPlanModal(fmt(date));
    }
    // calendar mode: empty cell does nothing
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

  async function openFeedPost(id: string) {
    try {
      const res = await fetch(`/api/feed/${id}`, { credentials: 'include' });
      if (!res.ok) return;
      const json = await res.json();
      feedDetail = json.data || json;
    } catch { /* ignore */ }
  }

  function openEvent(ev: Ev, e: Event) {
    e.stopPropagation();
    if (ev.trackFromPost) { openFeedPost(ev.trackFromPost); return; }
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
  function openPlanModal(dateKey: string) {
    planDate = dateKey;
    planForm = { title: '', location: '', tags: '', content: '', checklist: [] };
    planError = '';
    planModalOpen = true;
  }

  function closePlanModal() {
    planModalOpen = false;
    planForm = { title: '', location: '', tags: '', content: '', checklist: [] };
    planError = '';
  }

  function addCheckItem() {
    planForm.checklist = [...planForm.checklist, { text: '', done: false }];
  }

  function removeCheckItem(i: number) {
    planForm.checklist = planForm.checklist.filter((_, idx) => idx !== i);
  }

  function toggleCheck(i: number) {
    const item = planForm.checklist[i];
    if (item) item.done = !item.done;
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
    fd.append('checklist', JSON.stringify(planForm.checklist.map(c => ({ text: c.text, done: c.done }))));
    planBusy = 'create';
    const res = await fetch('/api/posts', { method: 'POST', credentials: 'include', body: fd });
    planBusy = '';
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      planError = j?.error?.message || `Gagal simpan rencana (${res.status})`; return;
    }
    await loadEvents();
    closePlanModal();
  }

  async function togglePlanDone(ev: Ev) {
    const next = ev.planStatus === 'done' ? 'scheduled' : 'done';
    planBusy = `done:${ev.id}`;
    const fd = new FormData();
    fd.append('planStatus', next);
    fd.append('completedAt', next === 'done' ? new Date().toISOString() : '');
    const res = await fetch(`/api/posts/${ev.id}`, { method: 'PATCH', credentials: 'include', body: fd });
    planBusy = '';
    if (!res.ok) { alert('Gagal ubah status'); return; }
    await loadEvents();
  }

  async function postPlanToFeed(ev: Ev) {
    planBusy = `feed:${ev.id}`;
    const res = await fetch(`/api/posts/${ev.id}/to-feed`, { method: 'POST', credentials: 'include' });
    planBusy = '';
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      alert(j?.error?.message || 'Gagal post ke feed');
      return;
    }
    await loadEvents();
  }

  function planChecklistDone(ev: Ev) {
    const list = ev.checklist || [];
    return list.filter((c: any) => c.done).length;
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
        <button class="toolbar-btn sidebar-toggle" onclick={toggleSidebar} aria-label="Toggle sidebar">☰</button>
        {#if mode === 'planning'}
          <button class="btn-primary" onclick={() => openPlanModal(todayISO())}><span>+ Tambah Rencana</span></button>
        {:else}
          <button class="btn-primary" disabled title="Buat rencana di Planning Mode"><span>+ New event</span></button>
        {/if}
      </div>
      <div class="toolbar-center">
        <div class="mode-toggle">
          <button class="mode-btn" class:active={mode === 'calendar'} onclick={() => mode = 'calendar'}>Calendar View</button>
          <button class="mode-btn" class:active={mode === 'planning'} onclick={() => mode = 'planning'}>Planning Mode</button>
        </div>
        {#if mode === 'calendar'}
          {#each ['day','workweek','week','month'] as v}
            <button class="view-btn" data-icon={v === 'day' ? '📅' : v === 'workweek' ? '💼' : v === 'week' ? '📆' : '🗓️'} class:active={currentView === v} onclick={() => switchView(v)}>{v === 'workweek' ? 'Work week' : v[0].toUpperCase() + v.slice(1)}</button>
          {/each}
        {/if}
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
                     onclick={() => onCellClick(c.date)}>
                  <div class="day-number">{c.date.getDate()}</div>
                  {#if loading}
                    <div class="day-events">
                      {#each [0,1,2,3] as _}<div class="skeleton-loading" aria-hidden="true"></div>{/each}
                    </div>
                  {:else if eventsOn(c.key).length}
                    <div class="day-events">
                      {#each eventsOn(c.key).slice(0,3) as ev}
                        <div class="event-item" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)}>
                          {#if ev.startTime}<span class="event-time">{ev.startTime}</span>{/if}
                          {#if ev.trackFromPost}<span class="event-badge" title="Tertaut ke feed">●</span>{/if}
                          <span class="event-name">{ev.title}</span>
                        </div>
                      {/each}
                      {#if eventsOn(c.key).length > 3}
                        <div class="more-events">+{eventsOn(c.key).length - 3} more</div>
                      {/if}
                    </div>
                  {:else if mode === 'planning'}
                    <div class="day-events">
                      <div class="add-plan-hint">+ Tambah rencana</div>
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
                <div class="week-allday-cell" onclick={() => onCellClick(d)}>
                  {#if loading}
                    <div class="event-item skeleton-loading" aria-hidden="true"></div>
                  {:else if getDayAllDayEvents(d).length}
                    {#each getDayAllDayEvents(d) as ev}
                      <div class="event-item mini allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)}>
                        <span class="event-name">{ev.title}</span>
                      </div>
                    {/each}
                  {:else if mode === 'planning'}
                    <div class="add-plan-hint">+ Tambah rencana</div>
                  {/if}
                </div>
              {/each}
            </div>

            <div class="week-grid">
              {#each Array(24) as _, hour}
                <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
                {#each weekDays as d}
                  <div class="hour-cell" onclick={() => onCellClick(d, hour)}>
                    {#if loading}
                      <div class="event-item skeleton-loading" aria-hidden="true"></div>
                    {:else if getEventsForHour(d, hour).length}
                      {#each getEventsForHour(d, hour) as ev}
                        <div class="event-item mini timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)}>
                          {#if ev.startTime}<span class="event-time">{ev.startTime}</span>{/if}
                          {#if ev.trackFromPost}<span class="event-badge" title="Tertaut ke feed">●</span>{/if}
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
              {#if mode === 'planning'}
                <button class="btn-primary mini" onclick={() => openPlanModal(fmt(currentDate))}>+ Tambah Rencana hari ini</button>
              {:else}
                <button class="btn-primary mini" disabled>+ Event hari ini</button>
              {/if}
            </div>

            <div class="day-allday-row">
              <div class="time-slot allday-slot">All day</div>
              <div class="allday-cell" onclick={() => onCellClick(currentDate)}>
                {#if loading}
                  <div class="event-item skeleton-loading" aria-hidden="true"></div>
                {:else if getDayAllDayEvents(currentDate).length === 0}
                  <span class="allday-placeholder">{mode === 'planning' ? '+ Klik untuk tambah rencana' : 'Tidak ada event harian'}</span>
                {:else}
                  {#each getDayAllDayEvents(currentDate) as ev}
                    <div class="event-item allday" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)}>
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
                <div class="hour-cell" onclick={() => onCellClick(currentDate, hour)}>
                  {#if loading}
                    <div class="event-item skeleton-loading" aria-hidden="true"></div>
                  {:else if getEventsForHour(currentDate, hour).length}
                    {#each getEventsForHour(currentDate, hour) as ev}
                      <div class="event-item timed" style="border-left-color: var(--accent)" onclick={(e: MouseEvent) => openEvent(ev, e)}>
                        <span class="event-time">{ev.startTime}{ev.endTime ? ' – ' + ev.endTime : ''}</span>
                        <span class="event-name">{ev.title}</span>
                        {#if ev.rating}<span class="event-rating">{"★".repeat(Math.min(ev.rating, 5))}</span>{/if}
                      </div>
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
    <div class="modal-backdrop" onclick={() => feedDetail = null}></div>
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
    <div class="modal-backdrop" onclick={closeModal}></div>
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
        <div class="form-group rating-group">
          <label>Rating</label>
          <div class="star-rating" role="radiogroup" aria-label="Rating">
            {#each [1,2,3,4,5] as star}
              <button type="button" class="star-btn" class:filled={Number(form.rating) >= star}
                      onclick={() => form.rating = String(star)} aria-label={`${star} bintang`}>★</button>
            {/each}
          </div>
          <input type="hidden" bind:value={form.rating} />
        </div>
        <div class="form-group">
          <label>Ulasan</label>
          <textarea class="form-control review-text" rows="4" bind:value={form.review}
                    placeholder="Ceritakan pengalamanmu..." required></textarea>
          <div class="char-count">{form.review.length}/1000</div>
        </div>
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
        <div class="form-group">
          <label>Lokasi (opsional)</label>
          <input type="text" class="form-control" bind:value={form.location} placeholder="Nama tempat / alamat" />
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
    <div class="modal-backdrop" onclick={closePlanModal}></div>
    <div class="modal-dialog plan-modal">
      <div class="modal-header">
        <h3>Tambah Rencana</h3>
        <button class="modal-close" onclick={closePlanModal}>×</button>
      </div>
      <form class="modal-body" onsubmit={submitPlan}>
        {#if planError}<p class="form-error">{planError}</p>{/if}
        <div class="form-group">
          <label>Tanggal</label>
          <input type="date" class="form-control" bind:value={planDate} readonly />
        </div>
        <div class="form-group">
          <label>Judul</label>
          <input class="form-control" bind:value={planForm.title} placeholder="Mis. Koki bulan ini" maxlength="255" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>@Place</label>
            <input class="form-control" bind:value={planForm.location} placeholder="Nama tempat" />
          </div>
          <div class="form-group">
            <label>Kategori / Tag</label>
            <input class="form-control" bind:value={planForm.tags} placeholder="masak, keluarga" />
          </div>
        </div>
        <div class="form-group">
          <label>Catatan</label>
          <textarea class="form-control" rows="3" bind:value={planForm.content} placeholder="Detail, referensi, atau ide..."></textarea>
        </div>
        <div class="form-group">
          <label>Checklist</label>
          <div class="checklist-input">
            {#each planForm.checklist as item, i}
              <div class="check-row">
                <label class="check-label">
                  <input type="checkbox" bind:checked={item.done} />
                </label>
                <input class="form-control" bind:value={item.text} placeholder="Item" />
                <button type="button" class="icon-btn" onclick={() => removeCheckItem(i)} aria-label="Hapus item">×</button>
              </div>
            {/each}
            <button type="button" class="add-item-btn" onclick={addCheckItem}>+ Tambah item</button>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" onclick={closePlanModal}>Batal</button>
          <button type="submit" class="btn-primary plan-submit" disabled={planBusy === 'create'}>
            {planBusy === 'create' ? 'Menyimpan...' : 'Simpan rencana'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .cal-app { height: 100%; display: flex; flex-direction: column; background: var(--bg); flex: 1; }
  .form-error { color: var(--accent); font-size: 13px; margin-bottom: 8px; font-weight: 600; }

  /* ===== Hub App redesign: blue accent, card container ===== */
  .calendar-page {
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 24px;
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
  }

  .cal-app {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 20px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    overflow: hidden;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .mode-toggle {
    display: flex;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 2px;
    gap: 2px;
  }

  .mode-btn {
    background: transparent;
    border: none;
    padding: 5px 14px;
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
    border-radius: 8px;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s;
  }

  .mode-btn.active {
    background: #fff;
    color: #1d4ed8;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  }

  .event-badge {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #2563eb;
    margin-right: 4px;
    flex-shrink: 0;
  }

  .calendar-toolbar {
    background: #fff;
    border-bottom: 1px solid #f1f5f9;
  }

  .calendar-toolbar .btn-primary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* Soft slate grid lines across views */
  .calendar-layout :global(.calendar-grid),
  .calendar-layout :global(.week-grid),
  .calendar-layout :global(.day-grid),
  .calendar-layout :global(.week-header),
  .calendar-layout :global(.day-header),
  .calendar-layout :global(.calendar-day),
  .calendar-layout :global(.week-day-header),
  .calendar-layout :global(.time-slot),
  .calendar-layout :global(.hour-cell),
  .calendar-layout :global(.week-allday-cell),
  .calendar-layout :global(.allday-cell) {
    border-color: #f1f5f9;
  }

  .calendar-layout :global(.week-day-header.today .week-day-date),
  .calendar-layout :global(.day-header) {
    color: #1d4ed8;
  }

  /* Fixed-height calendar container — grid renders instantly, no layout shift */
  .calendar-main {
    flex: 1;
    overflow: auto;
    min-height: 650px;
  }

  .month-view { flex: 1; min-height: 650px; }

  .calendar-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 0;
  }

  .calendar-day {
    border-left: 1px solid #f1f5f9;
    border-top: 1px solid #f1f5f9;
    padding: 8px 6px;
    min-height: 115px;
    height: 115px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    transition: background 0.15s;
    overflow: hidden;
    position: relative;
  }

  .calendar-day:hover { background: #f8fafc; }

  .calendar-day.other-month { background: #f8fafc; color: #94a3b8; }

  .day-number {
    font-size: 13px;
    color: #334155;
    font-weight: 500;
    padding: 4px 6px;
    display: inline-block;
    align-self: flex-start;
    z-index: 1;
  }

  .calendar-day.other-month .day-number { color: #94a3b8; }

  .calendar-day.today { background: #eff6ff; }

  .calendar-day.today .day-number {
    background: #2563eb;
    color: #fff;
    border-radius: 50%;
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  .calendar-day.selected {
    background: #eff6ff;
    box-shadow: inset 0 0 0 2px #93c5fd;
  }

  .day-events {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    overflow: hidden;
    flex: 1;
    min-height: 0;
  }

  .event-item {
    background: #eff6ff;
    border-left: 3px solid #2563eb;
    padding: 4px 8px;
    font-size: 12px;
    color: #0f172a;
    border-radius: 6px;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: all 0.15s;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .event-item:hover { background: #dbeafe; transform: translateY(-1px); }

  .event-item.mini { font-size: 11px; padding: 2px 6px; border-radius: 4px; }

  .event-item.allday {
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-left: 3px solid #2563eb;
    font-weight: 500;
  }

  .event-item.timed {
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-left: 3px solid #2563eb;
  }

  .event-time { font-size: 10px; color: #1d4ed8; font-weight: 600; white-space: nowrap; }

  .event-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }

  .event-rating { color: #2563eb; font-size: 10px; margin-left: auto; letter-spacing: 1px; }

  .more-events {
    font-size: 11px;
    color: #64748b;
    padding: 2px 6px;
    background: #f1f5f9;
    border-radius: 999px;
    align-self: flex-start;
    cursor: default;
  }

  /* Add plan hint in empty cells (planning mode) */
  .add-plan-hint {
    font-size: 11px;
    color: #94a3b8;
    padding: 2px 6px;
    background: #f1f5f9;
    border-radius: 999px;
    align-self: flex-start;
    cursor: pointer;
    transition: all 0.15s;
    opacity: 0;
  }
  .calendar-day:hover .add-plan-hint,
  .week-allday-cell:hover .add-plan-hint,
  .hour-cell:hover .add-plan-hint,
  .allday-cell:hover .add-plan-hint { opacity: 1; }
  .add-plan-hint:hover { background: #dbeafe; color: #1d4ed8; }

  /* Skeleton loading */
  .skeleton-loading {
    height: 14px;
    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
    background-size: 200% 100%;
    animation: shimmer 1.5s infinite;
    border-radius: 4px;
    margin: 2px 0;
  }
  @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

  /* Week / day fixed heights */
  .week-view { flex: 1; min-height: 650px; overflow: auto; }
  .week-header { min-height: 60px; }
  .week-grid { flex: 1; min-height: 550px; }
  .week-allday-row { min-height: 60px; }
  .week-allday-cell { min-height: 50px; padding: 4px; }
  .hour-cell { min-height: 42px; padding: 4px; }
  .time-slot { width: 60px; flex-shrink: 0; padding: 4px 8px; font-size: 11px; color: #64748b; }

  .day-view { flex: 1; min-height: 650px; overflow: auto; }
  .day-header { padding: 12px 16px; }
  .day-allday-row { min-height: 50px; }
  .allday-cell { min-height: 40px; padding: 8px; }
  .day-grid { flex: 1; min-height: 550px; }

  /* ===== Review Modal ===== */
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

  .time-group { margin-bottom: 16px; }
  .time-inputs.hidden { display: none; }
  .time-inputs .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .time-inputs label { font-size: 13px; font-weight: 500; color: var(--text-muted); }
  input[type="time"].form-control { padding: 10px 12px; font-size: 14px; }

  /* ===== Plan Modal ===== */
  .plan-modal { max-width: 480px; }
  .plan-modal .modal-body { padding: 20px 24px; }
  .plan-modal .form-group { margin-bottom: 14px; }
  .plan-modal label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 4px; }
  .plan-modal .checklist-input { display: flex; flex-direction: column; gap: 6px; }
  .plan-modal .check-row { display: flex; align-items: center; gap: 6px; }
  .plan-modal .check-row .form-control { flex: 1; }
  .plan-modal .check-label { display: flex; align-items: center; margin: 0; }
  .plan-modal .check-label input { width: 18px; height: 18px; accent-color: #2563eb; }
  .plan-modal .icon-btn {
    border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 8px;
    width: 34px; min-width: 34px; height: 34px; cursor: pointer; color: #64748b; font-size: 16px;
  }
  .plan-modal .icon-btn:hover { background: #fee2e2; color: #dc2626; border-color: #fecaca; }
  .plan-modal .add-item-btn {
    background: #eff6ff; color: #1d4ed8; border: 1px dashed #bfdbfe;
    border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer; align-self: flex-start;
  }
  .plan-modal .add-item-btn:hover { background: #dbeafe; }
  .plan-modal .plan-submit { align-self: flex-start; margin-top: 2px; }
  .plan-modal .modal-footer { padding-top: 8px; border-top: 1px solid var(--border); margin-top: 8px; display: flex; gap: 8px; justify-content: flex-end; align-items: center; }

  /* ===== Feed detail dialog ===== */
  .feed-detail-dialog { max-width: 460px; }
  .feed-detail-body { display: flex; flex-direction: column; gap: 12px; }
  .feed-detail-photos { display: flex; gap: 8px; flex-wrap: wrap; }
  .feed-detail-photos img {
    width: 96px; height: 96px; object-fit: cover;
    border-radius: 10px; border: 1px solid #e2e8f0;
  }
  .feed-detail-content { margin: 0; font-size: 14px; color: #0f172a; white-space: pre-wrap; }
  .feed-detail-meta { display: flex; gap: 8px; font-size: 12px; color: #64748b; flex-wrap: wrap; }
  .feed-detail-rating { font-size: 13px; color: #2563eb; font-weight: 600; }
  .feed-detail-review { margin: 0; font-size: 13px; color: #475569; white-space: pre-wrap; }
  .feed-detail-actions { display: flex; gap: 8px; align-items: center; }

  /* ===== Mobile Responsive ===== */
  @media (max-width: 768px) {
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

    .calendar-layout { flex-direction: column; }
    .calendar-main { width: 100%; min-height: 500px; }

    .month-view { overflow-x: auto; min-height: 500px; }
    .weekday-headers { min-width: 600px; }
    .calendar-grid { min-width: 600px; }
    .calendar-day { min-width: 85px; min-height: 70px; height: 70px; padding: 4px; }
    .day-number { font-size: 11px; padding: 2px 4px; }
    .calendar-day.today .day-number { width: 20px; height: 20px; font-size: 11px; }
    .event-item { font-size: 10px; padding: 2px 6px; border-left-width: 2px; }
    .event-time { display: none; }
    .more-events { font-size: 10px; padding: 1px 4px; }
    .add-plan-hint { font-size: 9px; padding: 1px 4px; opacity: 1; }

    .week-view { overflow-x: auto; min-height: 500px; }
    .week-header { min-width: 600px; }
    .week-grid { min-width: 600px; min-height: 450px; }
    .week-day-header { min-width: 85px; padding: 6px 2px; }
    .week-day-name { font-size: 9px; }
    .week-day-date { font-size: 13px; }
    .week-day-header.today .week-day-date { width: 24px; height: 24px; font-size: 11px; }
    .time-slot { display: none; }
    .week-allday-row { min-width: 600px; min-height: 50px; }
    .week-allday-cell { min-width: 85px; padding: 3px; min-height: 30px; }
    .hour-cell { min-width: 85px; min-height: 38px; padding: 2px 4px; }
    .event-item.mini { font-size: 9px; padding: 1px 4px; }

    .day-view { overflow-x: auto; min-height: 500px; }
    .day-header { padding: 10px 12px; flex-wrap: wrap; gap: 8px; }
    .day-title { font-size: 16px; }
    .btn-primary.mini { padding: 8px 12px; font-size: 12px; }
    .day-allday-row { min-width: 320px; min-height: 40px; }
    .allday-slot { display: none; }
    .allday-cell { min-width: 260px; padding: 6px 8px; min-height: 35px; }
    .day-grid { min-width: 320px; min-height: 450px; }
    .hour-cell { min-width: 260px; min-height: 42px; padding: 4px 6px; }
    .event-item { font-size: 11px; padding: 3px 8px; }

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
    .form-control { font-size: 16px; padding: 12px; }
    textarea.form-control { font-size: 16px; }
    .modal-footer { padding: 12px 16px; flex-wrap: wrap; }
    .modal-footer button { flex: 1; min-height: 44px; justify-content: center; }

    .photo-previews { display: flex; flex-wrap: wrap; gap: 6px; }
    .photo-preview { width: 60px; height: 60px; }
    .photo-preview img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
    .remove-photo { width: 24px; height: 24px; font-size: 16px; line-height: 1; }

    .calendar-day, .week-allday-cell, .hour-cell, .week-day-header.clickable,
    .allday-cell, .mini-date, .nav-btn, .nav-btn-icon,
    .view-btn, .toolbar-btn, .btn-primary, .btn-secondary, .btn-danger,
    .modal-close, .mini-nav-btn { min-height: 44px; min-width: 44px; }

    .form-group label { font-size: 13px; margin-bottom: 4px; }
    .checkbox-label { font-size: 14px; }

    .calendar-header { height: auto; padding: 8px 12px; }
    .calendar-nav { gap: 8px; flex-wrap: wrap; }
    .current-month { font-size: 16px; margin-left: 0; }
    .nav-btn, .nav-btn-icon { min-height: 40px; }
  }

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

  @media (max-width: 768px) and (orientation: landscape) {
    .modal-dialog { height: 80vh; max-height: 80vh; }
    .modal-body { max-height: calc(80vh - 100px); }
    .calendar-sidebar { top: 48px; height: calc(100vh - 48px); }
  }

  @media (max-width: 900px) {
    .calendar-page { padding: 12px; }
  }
</style>
