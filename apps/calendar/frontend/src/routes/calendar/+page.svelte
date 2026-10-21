<script lang="ts">
  import { onMount } from 'svelte';

  type Ev = {
    id: string; title: string; date: string; content?: string;
    startTime?: string | null; endTime?: string | null;
    allDay: boolean; location?: string; color: string;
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

  let form = $state({ title: '', date: '', startTime: '', endTime: '', allDay: true, description: '', rating: '', review: '' });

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
        startTime: p.time || null, endTime: p.end_time || null,
        allDay: !p.time, location: p.location || '', color: '#0078d4',
        rating: p.rating ?? null, review: p.review ?? null,
      }));
    } catch { events = []; }
  }

  onMount(loadEvents);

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

  function eventsOn(key: string) { return events.filter(e => e.date === key); }

  function openNew(date?: Date) {
    if (date) selectedDate = new Date(date);
    editingId = null;
    error = '';
    form = { title: '', date: fmt(selectedDate), startTime: '', endTime: '', allDay: true, description: '', rating: '', review: '' };
    modalOpen = true;
  }

  function openEdit(ev: Ev, e: Event) {
    e.stopPropagation();
    editingId = ev.id;
    error = '';
    form = {
      title: ev.title, date: ev.date,
      startTime: ev.startTime || '', endTime: ev.endTime || '',
      allDay: ev.allDay, description: ev.content || '',
      rating: (ev as any).rating ? String((ev as any).rating) : '',
      review: (ev as any).review || '',
    };
    modalOpen = true;
  }

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    if (!form.title.trim() || !form.date) { error = 'Title and date required'; return; }
    const payload: any = {
      title: form.title.trim(),
      dateKey: form.date,
      content: form.description,
      time: form.allDay ? null : form.startTime || null,
      end_time: form.allDay ? null : form.endTime || null,
      rating: form.rating ? Number(form.rating) : null,
      review: form.review.trim() || null,
    };
    const url = editingId ? `/api/posts/${editingId}` : '/api/posts';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method, credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      error = j?.error?.message || `Save failed (${res.status})`;
      return;
    }
    await loadEvents();
    modalOpen = false;
  }

  async function remove() {
    if (!editingId || !confirm('Delete this event?')) return;
    const res = await fetch(`/api/posts/${editingId}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) { error = 'Delete failed'; return; }
    await loadEvents();
    modalOpen = false;
  }

  function goToday() { currentDate = new Date(); selectedDate = new Date(); miniDate = new Date(); }
  function navMonth(dir: number) {
    const d = new Date(currentDate); d.setMonth(d.getMonth() + dir); currentDate = d;
  }
</script>

<svelte:head>
  <title>Calendar - Hub</title>
  <link rel="stylesheet" href="/assets/css/outlook-calendar.css" />
</svelte:head>

<div class="cal-app">
  <a class="back-home" href="/">← Dashboard</a>
  <header class="calendar-toolbar">
    <div class="toolbar-left">
      <button class="btn-primary" onclick={() => openNew()}>+ New event</button>
    </div>
    <div class="toolbar-center">
      {#each ['day','workweek','week','month'] as v}
        <button class="view-btn" class:active={currentView === v} onclick={() => (currentView = v)}>{v === 'workweek' ? 'Work week' : v[0].toUpperCase() + v.slice(1)}</button>
      {/each}
    </div>
    <div class="toolbar-right">
      <button class="toolbar-btn" onclick={() => window.print()}>Print</button>
    </div>
  </header>

  <div class="calendar-layout">
    <aside class="calendar-sidebar">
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
                 onclick={() => { selectedDate = new Date(c.date); currentDate = new Date(c.date); miniDate = new Date(c.date); }}>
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
          <button class="nav-btn-icon" onclick={() => navMonth(-1)}>‹</button>
          <button class="nav-btn-icon" onclick={() => navMonth(1)}>›</button>
          <div class="current-month">{MONTHS[currentDate.getMonth()]} {currentDate.getFullYear()}</div>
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
                      <div class="event-item" style="border-left-color:{ev.color}" onclick={(e) => openEdit(ev, e)}>
                        {#if ev.startTime}<span class="event-time">{ev.startTime}</span>{/if}{ev.title}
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
            <div class="week-day-header"></div>
            {#each weekDays as d}
              <div class="week-day-header">
                <div class="week-day-name">{DAYS[d.getDay()]}</div>
                <div class="week-day-date">{d.getDate()}</div>
              </div>
            {/each}
          </div>
          <div class="week-grid">
            {#each Array(24) as _, hour}
              <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
              {#each weekDays as d}
                <div class="hour-cell" onclick={() => openNew(d)}></div>
              {/each}
            {/each}
          </div>
        </div>
      {:else}
        <div class="day-view">
          <div class="day-header">
            <div class="day-title">{DAYS[currentDate.getDay()]}, {MONTHS[currentDate.getMonth()]} {currentDate.getDate()}, {currentDate.getFullYear()}</div>
          </div>
          <div class="day-grid">
            {#each Array(24) as _, hour}
              <div class="time-slot">{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM'}</div>
              <div class="hour-cell" onclick={() => openNew(currentDate)}></div>
            {/each}
          </div>
        </div>
      {/if}
    </main>
  </div>
</div>

{#if modalOpen}
  <div class="modal">
    <div class="modal-backdrop" onclick={() => (modalOpen = false)}></div>
    <div class="modal-dialog">
      <div class="modal-header">
        <h3>{editingId ? 'Edit event' : 'New event'}</h3>
        <button class="modal-close" onclick={() => (modalOpen = false)}>×</button>
      </div>
      <form class="modal-body" onsubmit={save}>
        {#if error}<p class="form-error">{error}</p>{/if}
        <div class="form-group">
          <input type="text" class="form-control" placeholder="Add title" bind:value={form.title} required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Date</label>
            <input type="date" class="form-control" bind:value={form.date} required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Start</label>
            <input type="time" class="form-control" bind:value={form.startTime} disabled={form.allDay} />
          </div>
          <div class="form-group">
            <label>End</label>
            <input type="time" class="form-control" bind:value={form.endTime} disabled={form.allDay} />
          </div>
        </div>
        <div class="form-group">
          <label class="checkbox-label"><input type="checkbox" bind:checked={form.allDay} /> All day</label>
        </div>
        <div class="form-group">
          <label>Description</label>
          <textarea class="form-control" rows="3" bind:value={form.description}></textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Rating (opsional)</label>
            <select class="form-control" bind:value={form.rating}>
              <option value="">—</option>
              <option value="1">★ 1</option>
              <option value="2">★ 2</option>
              <option value="3">★ 3</option>
              <option value="4">★ 4</option>
              <option value="5">★ 5</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Review (opsional)</label>
          <textarea class="form-control" rows="3" placeholder="Cerita / ulasan tempat..." bind:value={form.review}></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" onclick={() => (modalOpen = false)}>Cancel</button>
          {#if editingId}<button type="button" class="btn-danger" onclick={remove}>Delete</button>{/if}
          <button type="submit" class="btn-primary">Save</button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .cal-app { position: fixed; inset: 0; display: flex; flex-direction: column; background: #faf9f8; }
  .form-error { color: #a00; font-size: 13px; margin-bottom: 8px; }
  .back-home { position: fixed; top: 10px; right: 14px; z-index: 3000; background: rgba(255,255,255,0.94); color: #a8738b; border: 1px solid rgba(185,139,160,0.35); border-radius: 999px; padding: 6px 14px; font-size: 12px; text-decoration: none; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  .back-home:hover { background: #fff; }
</style>
