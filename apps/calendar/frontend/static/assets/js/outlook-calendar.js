/* ===================================
   Outlook Calendar - Main Script
   =================================== */

// State
let currentView = 'month';
let currentDate = new Date();
let selectedDate = new Date();
let events = [];
let editingEventId = null;

// Init
document.addEventListener('DOMContentLoaded', async () => {
  // Detect iframe
  if (window.self !== window.top) {
    document.body.classList.add('in-iframe');
  }
  
  await restoreSession();
  await loadEvents();
  renderCalendar();
  renderMiniCalendar();
  attachEventListeners();
});

// Restore auth session
async function restoreSession() {
  const inIframe = window.self !== window.top;
  try {
    const user = await AUTH.restoreSession();
    if (!user && !inIframe) {
      window.location.href = '/';
    }
  } catch (err) {
    console.error('Session restore failed:', err);
    if (!inIframe) window.location.href = '/';
  }
}

// Load events from API
async function loadEvents() {
  try {
    const token = localStorage.getItem('calendar_token');
    if (!token) return;
    
    const response = await fetch('/api/posts', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!response.ok) throw new Error('Failed to load events');
    
    const result = await response.json();
    events = (result.data || result || []).map(post => ({
      id: post.id,
      title: post.title,
      date: post.date_key,
      content: post.content,
      startTime: post.time || null,
      endTime: post.end_time || null,
      allDay: !post.time,
      location: post.location || '',
      color: '#0078d4'
    }));
  } catch (err) {
    console.error('Load events error:', err);
    events = [];
  }
}

// Attach event listeners
function attachEventListeners() {
  // Toolbar
  document.getElementById('newEventBtn').addEventListener('click', openNewEventModal);
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', (e) => switchView(e.target.dataset.view));
  });
  document.getElementById('filterBtn').addEventListener('click', () => alert('Filter not implemented'));
  document.getElementById('printBtn').addEventListener('click', () => window.print());
  
  // Calendar navigation
  document.getElementById('todayBtn').addEventListener('click', goToToday);
  document.getElementById('prevMonthBtn').addEventListener('click', () => navigateMonth(-1));
  document.getElementById('nextMonthBtn').addEventListener('click', () => navigateMonth(1));
  
  // Mini calendar navigation
  document.getElementById('miniPrevBtn').addEventListener('click', () => navigateMiniMonth(-1));
  document.getElementById('miniNextBtn').addEventListener('click', () => navigateMiniMonth(1));
  
  // Modal
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('cancelBtn').addEventListener('click', closeModal);
  document.getElementById('saveEventBtn').addEventListener('click', saveEvent);
  document.getElementById('deleteEventBtn').addEventListener('click', deleteEvent);
  document.querySelector('.modal-backdrop')?.addEventListener('click', closeModal);
  
  // All day toggle
  document.getElementById('eventAllDay').addEventListener('change', (e) => {
    const startTime = document.getElementById('eventStartTime');
    const endTime = document.getElementById('eventEndTime');
    startTime.disabled = e.target.checked;
    endTime.disabled = e.target.checked;
  });
}

// Render main calendar
function renderCalendar() {
  const view = document.getElementById(`${currentView}View`);
  
  // Hide all views
  document.querySelectorAll('.month-view, .week-view, .day-view').forEach(v => v.classList.add('hidden'));
  
  // Show active view
  if (view) view.classList.remove('hidden');
  
  // Update current month display
  updateMonthDisplay();
  
  // Render based on view
  if (currentView === 'month') {
    renderMonthView();
  } else if (currentView === 'week' || currentView === 'workweek') {
    renderWeekView();
  } else if (currentView === 'day') {
    renderDayView();
  }
}

// Update month display
function updateMonthDisplay() {
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'];
  const display = `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  document.getElementById('currentMonth').textContent = display;
}

// Render month view
function renderMonthView() {
  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = '';
  
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - firstDay.getDay());
  
  const endDate = new Date(lastDay);
  endDate.setDate(endDate.getDate() + (6 - lastDay.getDay()));
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let currentLoop = new Date(startDate);
  
  while (currentLoop <= endDate) {
    const dayDiv = document.createElement('div');
    dayDiv.className = 'calendar-day';
    
    const dateKey = formatDate(currentLoop);
    const isOtherMonth = currentLoop.getMonth() !== month;
    const isToday = currentLoop.getTime() === today.getTime();
    const isSelected = currentLoop.getTime() === selectedDate.getTime();
    
    if (isOtherMonth) dayDiv.classList.add('other-month');
    if (isToday) dayDiv.classList.add('today');
    if (isSelected) dayDiv.classList.add('selected');
    
    const dayNumber = document.createElement('div');
    dayNumber.className = 'day-number';
    dayNumber.textContent = currentLoop.getDate();
    dayDiv.appendChild(dayNumber);
    
    // Events for this day
    const dayEvents = events.filter(e => e.date === dateKey);
    if (dayEvents.length > 0) {
      const eventsContainer = document.createElement('div');
      eventsContainer.className = 'day-events';
      
      const maxVisible = 3;
      dayEvents.slice(0, maxVisible).forEach(event => {
        const eventItem = document.createElement('div');
        eventItem.className = 'event-item';
        eventItem.style.borderLeftColor = event.color;
        eventItem.innerHTML = event.startTime 
          ? `<span class="event-time">${event.startTime}</span>${event.title}`
          : event.title;
        eventItem.addEventListener('click', (e) => {
          e.stopPropagation();
          openEditEventModal(event);
        });
        eventsContainer.appendChild(eventItem);
      });
      
      if (dayEvents.length > maxVisible) {
        const moreDiv = document.createElement('div');
        moreDiv.className = 'more-events';
        moreDiv.textContent = `+${dayEvents.length - maxVisible} more`;
        moreDiv.addEventListener('click', (e) => {
          e.stopPropagation();
          alert('Show all events for this day (not implemented)');
        });
        eventsContainer.appendChild(moreDiv);
      }
      
      dayDiv.appendChild(eventsContainer);
    }
    
    // Click to create event
    dayDiv.addEventListener('click', () => {
      selectedDate = new Date(currentLoop);
      openNewEventModal();
      renderCalendar();
      renderMiniCalendar();
    });
    
    grid.appendChild(dayDiv);
    currentLoop.setDate(currentLoop.getDate() + 1);
  }
}

// Render week view
function renderWeekView() {
  const weekGrid = document.getElementById('weekGrid');
  const weekHeader = document.getElementById('weekHeader');
  
  weekGrid.innerHTML = '';
  weekHeader.innerHTML = '';
  
  // Get week start (Sunday)
  const weekStart = new Date(currentDate);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  
  const isWorkWeek = currentView === 'workweek';
  const daysToShow = isWorkWeek ? 5 : 7;
  const startOffset = isWorkWeek ? 1 : 0; // Monday for work week
  
  // Time label column
  const timeLabelHeader = document.createElement('div');
  timeLabelHeader.className = 'week-day-header';
  weekHeader.appendChild(timeLabelHeader);
  
  // Day headers
  const days = [];
  for (let i = 0; i < daysToShow; i++) {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + i + startOffset);
    days.push(day);
    
    const headerDiv = document.createElement('div');
    headerDiv.className = 'week-day-header';
    if (isToday(day)) headerDiv.classList.add('today');
    
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    headerDiv.innerHTML = `
      <div class="week-day-name">${dayNames[day.getDay()]}</div>
      <div class="week-day-date">${day.getDate()}</div>
    `;
    weekHeader.appendChild(headerDiv);
  }
  
  // Time slots
  for (let hour = 0; hour < 24; hour++) {
    const timeSlot = document.createElement('div');
    timeSlot.className = 'time-slot';
    timeSlot.textContent = hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    weekGrid.appendChild(timeSlot);
    
    for (let i = 0; i < daysToShow; i++) {
      const cell = document.createElement('div');
      cell.className = 'hour-cell';
      cell.dataset.hour = hour;
      cell.dataset.dayIndex = i;
      cell.addEventListener('click', () => {
        selectedDate = new Date(days[i]);
        openNewEventModal();
      });
      weekGrid.appendChild(cell);
    }
  }
}

// Render day view
function renderDayView() {
  const dayGrid = document.getElementById('dayGrid');
  const dayHeader = document.getElementById('dayHeader');
  
  dayGrid.innerHTML = '';
  dayHeader.innerHTML = `<div class="day-title">${formatLongDate(currentDate)}</div>`;
  
  // Time slots
  for (let hour = 0; hour < 24; hour++) {
    const timeSlot = document.createElement('div');
    timeSlot.className = 'time-slot';
    timeSlot.textContent = hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    dayGrid.appendChild(timeSlot);
    
    const cell = document.createElement('div');
    cell.className = 'hour-cell';
    cell.dataset.hour = hour;
    cell.addEventListener('click', () => openNewEventModal());
    dayGrid.appendChild(cell);
  }
}

// Render mini calendar
function renderMiniCalendar() {
  const miniDates = document.getElementById('miniDates');
  miniDates.innerHTML = '';
  
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'];
  document.getElementById('miniMonthDisplay').textContent = `${monthNames[month]} ${year}`;
  
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - firstDay.getDay());
  
  const endDate = new Date(lastDay);
  endDate.setDate(endDate.getDate() + (6 - lastDay.getDay()));
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let currentLoop = new Date(startDate);
  
  while (currentLoop <= endDate) {
    const dateDiv = document.createElement('div');
    dateDiv.className = 'mini-date';
    dateDiv.textContent = currentLoop.getDate();
    
    const isOtherMonth = currentLoop.getMonth() !== month;
    const isToday = currentLoop.getTime() === today.getTime();
    const isSelected = currentLoop.getTime() === selectedDate.getTime();
    
    if (isOtherMonth) dateDiv.classList.add('other-month');
    if (isToday) dateDiv.classList.add('today');
    if (isSelected) dateDiv.classList.add('selected');
    
    const dateForClick = new Date(currentLoop);
    dateDiv.addEventListener('click', () => {
      selectedDate = dateForClick;
      currentDate = new Date(dateForClick);
      renderCalendar();
      renderMiniCalendar();
    });
    
    miniDates.appendChild(dateDiv);
    currentLoop.setDate(currentLoop.getDate() + 1);
  }
}

// Navigation
function goToToday() {
  currentDate = new Date();
  selectedDate = new Date();
  renderCalendar();
  renderMiniCalendar();
}

function navigateMonth(direction) {
  currentDate.setMonth(currentDate.getMonth() + direction);
  renderCalendar();
}

function navigateMiniMonth(direction) {
  currentDate.setMonth(currentDate.getMonth() + direction);
  renderMiniCalendar();
  renderCalendar();
}

// View switching
function switchView(view) {
  currentView = view;
  document.querySelectorAll('.view-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
  renderCalendar();
}

// Modal functions
function openNewEventModal() {
  editingEventId = null;
  document.getElementById('modalTitle').textContent = 'New event';
  document.getElementById('eventTitle').value = '';
  document.getElementById('eventDate').value = formatDate(selectedDate);
  document.getElementById('eventStartTime').value = '';
  document.getElementById('eventEndTime').value = '';
  document.getElementById('eventAllDay').checked = true;
  document.getElementById('eventDescription').value = '';
  document.getElementById('eventLocation').value = '';
  document.getElementById('deleteEventBtn').classList.add('hidden');
  document.getElementById('eventModal').classList.remove('hidden');
}

function openEditEventModal(event) {
  editingEventId = event.id;
  document.getElementById('modalTitle').textContent = 'Edit event';
  document.getElementById('eventTitle').value = event.title;
  document.getElementById('eventDate').value = event.date;
  document.getElementById('eventStartTime').value = event.startTime || '';
  document.getElementById('eventEndTime').value = event.endTime || '';
  document.getElementById('eventAllDay').checked = event.allDay;
  document.getElementById('eventDescription').value = event.content || '';
  document.getElementById('eventLocation').value = event.location || '';
  document.getElementById('deleteEventBtn').classList.remove('hidden');
  document.getElementById('eventModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('eventModal').classList.add('hidden');
  editingEventId = null;
}

// Save event
async function saveEvent() {
  const title = document.getElementById('eventTitle').value.trim();
  const date = document.getElementById('eventDate').value;
  const startTime = document.getElementById('eventStartTime').value;
  const endTime = document.getElementById('eventEndTime').value;
  const allDay = document.getElementById('eventAllDay').checked;
  const description = document.getElementById('eventDescription').value.trim();
  const location = document.getElementById('eventLocation').value.trim();
  
  if (!title || !date) {
    alert('Title and date are required');
    return;
  }
  
  const token = localStorage.getItem('calendar_token');
  if (!token) {
    alert('Not authenticated');
    return;
  }
  
  const payload = {
    title,
    date_key: date,
    content: description,
    time: allDay ? null : startTime,
    end_time: allDay ? null : endTime,
    location
  };
  
  try {
    const url = editingEventId ? `/api/posts/${editingEventId}` : '/api/posts';
    const method = editingEventId ? 'PUT' : 'POST';
    
    const response = await fetch(url, {
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    if (!response.ok) throw new Error('Save failed');
    
    await loadEvents();
    renderCalendar();
    closeModal();
  } catch (err) {
    console.error('Save event error:', err);
    alert('Failed to save event');
  }
}

// Delete event
async function deleteEvent() {
  if (!confirm('Delete this event?')) return;
  
  const token = localStorage.getItem('calendar_token');
  if (!token || !editingEventId) return;
  
  try {
    const response = await fetch(`/api/posts/${editingEventId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!response.ok) throw new Error('Delete failed');
    
    await loadEvents();
    renderCalendar();
    closeModal();
  } catch (err) {
    console.error('Delete event error:', err);
    alert('Failed to delete event');
  }
}

// Utilities
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatLongDate(date) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
                  'July', 'August', 'September', 'October', 'November', 'December'];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function isToday(date) {
  const today = new Date();
  return date.getDate() === today.getDate() &&
         date.getMonth() === today.getMonth() &&
         date.getFullYear() === today.getFullYear();
}
