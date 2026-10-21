// Global variables
let events = [];
let currentFilter = 'all';

// DOM Elements
const timeline = document.getElementById('timeline');
const filterBtns = document.querySelectorAll('.filter-btn');
const searchInput = document.getElementById('searchInput');
const detailModal = document.getElementById('detailModal');
const detailBody = document.getElementById('detailBody');
const noEvents = document.getElementById('noEvents');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    setupEventListeners();
    
    // Set initial filter to 'all' before loading
    currentFilter = 'all';
    console.log('Initial filter set to:', currentFilter);
    
    // Load events (calendar posts are loaded async from parent)
    loadEvents();
    
    // Apply initial filter (default to 'all')
    const allFilterBtn = document.querySelector('[data-filter="all"]');
    if (allFilterBtn) {
        allFilterBtn.classList.add('active');
    }
    // filterEvents() will be triggered after calendar posts arrive
    // (or after timeout fallback)

    // Safety: if posts never arrive, re-render once after a short delay
    setTimeout(() => {
        try { filterEvents(); } catch (e) { /* ignore */ }
    }, 2500);
});

// Setup event listeners
function setupEventListeners() {
    // Filter buttons
    filterBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            filterBtns.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentFilter = this.dataset.filter;
            filterEvents();
        });
    });
    
    // Search input
    searchInput.addEventListener('input', filterEvents);
    
    // Close modal buttons
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', function() {
            const modal = this.closest('.modal');
            if (modal) {
                modal.classList.remove('show');
            }
        });
    });
    
    // Close modal on outside click
    document.addEventListener('click', function(e) {
        if (e.target.classList.contains('modal')) {
            e.target.classList.remove('show');
        }
    });
}


// Render timeline
function renderTimeline(eventsToRender) {
    // Clear existing events
    const existingEvents = timeline.querySelectorAll('.timeline-event');
    existingEvents.forEach(event => event.remove());
    
    if (eventsToRender.length === 0) {
        noEvents.style.display = 'block';
        return;
    }
    
    noEvents.style.display = 'none';
    
    eventsToRender.forEach((event, index) => {
        const eventEl = createTimelineEvent(event, index);
        timeline.appendChild(eventEl);
    });
}

// Create timeline event element
function createTimelineEvent(event, index) {
    const eventDiv = document.createElement('div');
    eventDiv.className = `timeline-event ${index % 2 === 0 ? 'left' : 'right'}`;
    eventDiv.style.animationDelay = `${index * 0.1}s`;
    
    // Use event.date for calendar posts, event.timestamp for timeline events
    const dateToUse = event.type === 'calendar' ? event.date : event.timestamp;
    const dateObj = new Date(dateToUse + (event.type === 'calendar' ? 'T00:00:00' : ''));
    const dateStr = dateObj.toLocaleDateString('id-ID', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    });
    
    let eventContent = `
        <div class="event-header">
            <h3 class="event-title">${escapeHtml(event.title)}</h3>
            ${event.type === 'calendar' ? '<span class="event-badge calendar"><i class="fas fa-calendar-day"></i> Calendar</span>' : ''}
        </div>
        ${event.description ? `<p class="event-description">${escapeHtml(event.description)}</p>` : ''}
        ${event.location ? `<div class="event-location">${escapeHtml(event.location)}</div>` : ''}
        ${event.image ? `<img src="${event.image}" alt="${escapeHtml(event.title)}" class="event-image">` : ''}
    `;
    
    eventDiv.innerHTML = `
        <div class="timeline-dot"></div>
        <div class="timeline-content" onclick="showEventDetail('${event.id}')">
            <div class="event-date">${dateStr}</div>
            ${eventContent}
        </div>
    `;
    
    return eventDiv;
}

// Show event detail
function showEventDetail(eventId) {
    const event = events.find(e => e.id === eventId);
    if (!event) return;
    
    const detailBody = document.getElementById('detailBody');
    const detailModal = document.getElementById('detailModal');
    
    const dateObj = new Date(event.type === 'calendar' ? event.date : event.timestamp);
    const dateStr = dateObj.toLocaleDateString('id-ID', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    });
    
    detailBody.innerHTML = `
        <div class="detail-event">
            <div class="detail-header">
                <h2>${escapeHtml(event.title)}</h2>
                ${event.type === 'calendar' ? '<span class="event-badge calendar"><i class="fas fa-calendar-day"></i> Calendar</span>' : ''}
            </div>
            <div class="detail-date">${dateStr}</div>
            ${event.time ? `<div class="detail-time">🕐 ${event.time}</div>` : ''}
            ${event.location ? `<div class="detail-location"><i class="fas fa-map-pin"></i> ${escapeHtml(event.location)}</div>` : ''}
            ${event.description ? `<div class="detail-description">${escapeHtml(event.description)}</div>` : ''}
            ${event.image ? `<img src="${event.image}" alt="${escapeHtml(event.title)}" class="detail-image">` : ''}
            ${event.type !== 'calendar' ? `
                <div class="detail-actions">
                    <button class="btn-edit" onclick="editEvent('${event.id}')">Edit</button>
                    <button class="btn-delete" onclick="deleteEvent('${event.id}')">Delete</button>
                </div>
            ` : '<div class="detail-info">This is a calendar post and cannot be edited here.</div>'}
        </div>
    `;
    
    detailModal.classList.add('show');
}

// Delete event
function deleteEvent(eventId) {
    if (!confirm('Are you sure you want to delete this event?')) {
        return;
    }
    
    // Remove from events array
    events = events.filter(event => event.id !== eventId);
    
    // Update storage and UI
    saveEventsToStorage();
    renderTimeline();
    
    // Close detail modal
    detailModal.classList.remove('show');
    
    showNotification('Event deleted successfully!');
}

// Filter events based on current filter and search
function filterEvents() {
    console.log('=== Filtering events ===');
    console.log('Current filter:', currentFilter);
    console.log('Total events before filter:', events.length);
    console.log('Events:', events);
    
    let filtered = [...events];
    
    // Apply date filter
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    console.log('Today is:', today.toDateString());
    
    switch(currentFilter) {
        case 'today':
            filtered = filtered.filter(event => {
                const eventDate = new Date(event.type === 'calendar' ? event.date : event.timestamp);
                eventDate.setHours(0, 0, 0, 0);
                console.log(`Checking if ${eventDate.toDateString()} == ${today.toDateString()}`);
                return eventDate.getTime() === today.getTime();
            });
            console.log('After "today" filter:', filtered.length);
            break;
        case 'week':
            const weekFromNow = new Date(today);
            weekFromNow.setDate(weekFromNow.getDate() + 7);
            console.log('Date range:', today.toDateString(), 'to', weekFromNow.toDateString());
            filtered = filtered.filter(event => {
                const eventDate = new Date(event.type === 'calendar' ? event.date : event.timestamp);
                const inRange = eventDate >= today && eventDate <= weekFromNow;
                if (!inRange) console.log(`${eventDate.toDateString()} is outside range`);
                return inRange;
            });
            console.log('After "week" filter:', filtered.length);
            break;
        case 'month':
            const monthFromNow = new Date(today);
            monthFromNow.setMonth(monthFromNow.getMonth() + 1);
            console.log('Date range:', today.toDateString(), 'to', monthFromNow.toDateString());
            filtered = filtered.filter(event => {
                const eventDate = new Date(event.type === 'calendar' ? event.date : event.timestamp);
                const inRange = eventDate >= today && eventDate <= monthFromNow;
                if (!inRange) console.log(`${eventDate.toDateString()} is outside range`);
                return inRange;
            });
            console.log('After "month" filter:', filtered.length);
            break;
        default:
            // 'all' - no filtering
            console.log('Using "all" filter - no date filtering applied');
            break;
    }
    
    // Apply search filter
    const searchTerm = searchInput.value.toLowerCase();
    console.log('Search term:', searchTerm);
    if (searchTerm) {
        filtered = filtered.filter(event => 
            event.title.toLowerCase().includes(searchTerm) ||
            event.description.toLowerCase().includes(searchTerm) ||
            (event.location && event.location.toLowerCase().includes(searchTerm))
        );
        console.log('After search filter:', filtered.length);
    }
    
    console.log('Final filtered events:', filtered.length);
    
    // Sort filtered events to maintain newest first order
    filtered.sort((a, b) => {
        try {
            // Create proper date objects
            const dateA = new Date(a.date + 'T' + (a.time || '00:00:00'));
            const dateB = new Date(b.date + 'T' + (b.time || '00:00:00'));
            
            // Check if dates are valid
            if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) {
                console.error('Invalid date in filter:', { a: a.date, b: b.date });
                // Fallback to string comparison if dates are invalid
                return b.date.localeCompare(a.date);
            }
            
            return dateB.getTime() - dateA.getTime(); // Newest first
        } catch (error) {
            console.error('Error sorting filtered dates:', error);
            return 0;
        }
    });
    
    renderTimeline(filtered);
}

// Storage functions
function saveEventsToStorage() {
    localStorage.setItem('timelineEvents', JSON.stringify(events));
}

function loadEvents() {
    const stored = localStorage.getItem('timelineEvents');
    if (stored) {
        try {
            events = JSON.parse(stored);
        } catch (e) {
            console.error('Error loading timeline events:', e);
            events = [];
        }
    }
    
    // Debug: Check all localStorage items
    console.log('All localStorage items:');
    const debugStorage = window.parent !== window ? window.parent.localStorage : window.localStorage;
    for (let i = 0; i < debugStorage.length; i++) {
        const key = debugStorage.key(i);
        console.log(`- ${key}: ${debugStorage.getItem(key)?.substring(0, 50)}...`);
    }
    
    // Load calendar posts and convert to timeline events
    loadCalendarPosts();
    
    // Apply current filter and render
    filterEvents();
}

// Load posts from calendar and convert to timeline events
function loadCalendarPosts() {
    const calendarEvents = [];
    
    console.log('=== Loading calendar posts ===');
    console.log('Window location:', window.location.href);
    console.log('Has parent:', window.parent !== window);
    console.log('Parent origin:', window.parent.location?.href);
    
    // Try to get calendar posts from parent via postMessage
    if (window.parent !== window) {
        console.log('Requesting calendar data from parent...');
        
        // Add timeout to check if we get a response
        const timeout = setTimeout(() => {
            console.log('No response from parent within 2 seconds');
            filterEvents();
        }, 2000);
        
        window.parent.postMessage({
            type: 'REQUEST_CALENDAR_POSTS'
        }, '*');
        
        // Listen for response
        window.addEventListener('message', function handleMessage(e) {
            console.log('Received message:', e.data);
            
            if (e.data.type === 'CALENDAR_POSTS_RESPONSE') {
                clearTimeout(timeout);
                console.log('Received calendar posts from parent:', e.data.posts.length);
                
                if (e.data.posts.length === 0) {
                    console.log('No posts found in parent');
                } else {
                    e.data.posts.forEach(post => {
                        console.log('Post data:', post);
                        console.log('Post dateKey:', post.dateKey);
                        console.log('Post createdAt:', post.createdAt);
                        
                        // Convert time format from dots to colons
                        const timeString = post.createdAt ? new Date(post.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
                        const timeFixed = timeString.replace(/\./g, ':');
                        
                        const timelineEvent = {
                            id: `calendar-${post.id}`,
                            title: post.title,
                            description: post.content,
                            date: post.dateKey,
                            time: timeFixed,
                            location: '',
                            image: post.image || '',
                            type: 'calendar',
                            calendarId: post.id
                        };
                        console.log('Created timeline event:', timelineEvent);
                        calendarEvents.push(timelineEvent);
                    });
                    
                    // Update events
                    events = events.filter(e => e.type !== 'calendar');
                    events = [...events, ...calendarEvents];
                    
                    console.log('Total events after merge:', events.length);
                    
                    // Sort and render - newest first
                    events.sort((a, b) => {
                        try {
                            // Create proper date objects
                            const dateA = new Date(a.date + 'T' + (a.time || '00:00:00'));
                            const dateB = new Date(b.date + 'T' + (b.time || '00:00:00'));
                            
                            // Check if dates are valid
                            if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) {
                                console.error('Invalid date detected:', { a: a.date, b: b.date });
                                // Fallback to string comparison if dates are invalid
                                return b.date.localeCompare(a.date);
                            }
                            
                            // Debug logging
                            console.log(`Sorting: ${a.title} - ${dateA.toISOString()} vs ${b.title} - ${dateB.toISOString()}`);
                            
                            return dateB.getTime() - dateA.getTime(); // Newest first
                        } catch (error) {
                            console.error('Error sorting dates:', error);
                            return 0;
                        }
                    });
                    
                    filterEvents();
                }
                
                // Remove listener
                window.removeEventListener('message', handleMessage);
                // Ensure timeline is rendered with latest merged events
                filterEvents();
            }
        });
    } else {
        console.log('Not in iframe, using direct localStorage access');
        // Fallback code...
    }
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showNotification(message) {
    // Create notification element
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 12px 24px;
        border-radius: 25px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        z-index: 3000;
        animation: slideUp 0.3s ease;
    `;
    notification.textContent = message;
    
    // Add animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideUp {
            from {
                transform: translate(-50%, 100%);
                opacity: 0;
            }
            to {
                transform: translate(-50%, 0);
                opacity: 1;
            }
        }
    `;
    document.head.appendChild(style);
    
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.remove();
        style.remove();
    }, 3000);
}
