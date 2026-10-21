// Global variables
let map;
let markers = [];
let pins = [];
let tempMarker = null;
let currentLocation = null;

// DOM Elements
const mapElement = document.getElementById('map');
const pinModal = document.getElementById('pinModal');
const pinForm = document.getElementById('pinForm');
const pinsList = document.getElementById('pinsList');
const sidebar = document.getElementById('sidebar');
const toggleSidebar = document.getElementById('toggleSidebar');
const clearAllBtn = document.getElementById('clearAll');
const imageInput = document.getElementById('pinImage');
const imagePreview = document.getElementById('imagePreview');
const closeBtn = document.querySelector('.close');
const cancelBtn = document.getElementById('cancelPin');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeMap();
    loadPinsFromStorage();
    setupEventListeners();
});

// Initialize Leaflet Map
function initializeMap() {
    // Default location (Jakarta)
    const defaultLat = -6.2088;
    const defaultLng = 106.8456;
    
    // Create map
    map = L.map('map').setView([defaultLat, defaultLng], 13);
    
    // Add tile layer (OpenStreetMap - free)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
    
    // Get user's current location
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                currentLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                map.setView([currentLocation.lat, currentLocation.lng], 15);
                
                // Add current location marker
                L.marker([currentLocation.lat, currentLocation.lng], {
                    icon: L.divIcon({
                        className: 'current-location-marker',
                        html: '<div style="background: #4285f4; border: 3px solid #fff; border-radius: 50%; width: 16px; height: 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>',
                        iconSize: [16, 16]
                    })
                }).addTo(map).bindPopup('Your Location');
            },
            (error) => {
                console.log('Error getting location:', error);
            }
        );
    }
    
    // Add click event to map
    map.on('click', onMapClick);
}

// Handle map click
function onMapClick(e) {
    const { lat, lng } = e.latlng;
    
    // Remove existing temp marker
    if (tempMarker) {
        map.removeLayer(tempMarker);
    }
    
    // Add temporary marker
    tempMarker = L.marker([lat, lng]).addTo(map);
    
    // Store location and show modal
    tempMarker.lat = lat;
    tempMarker.lng = lng;
    showPinModal(lat, lng);
}

// Show pin modal
function showPinModal(lat, lng) {
    pinModal.classList.add('show');
    pinModal.dataset.lat = lat;
    pinModal.dataset.lng = lng;
    
    // Reset form
    pinForm.reset();
    imagePreview.style.display = 'none';
    imagePreview.innerHTML = '';
}

// Hide pin modal
function hidePinModal() {
    pinModal.classList.remove('show');
    
    // Remove temp marker
    if (tempMarker) {
        map.removeLayer(tempMarker);
        tempMarker = null;
    }
}

// Setup event listeners
function setupEventListeners() {
    // Modal controls
    closeBtn.addEventListener('click', hidePinModal);
    cancelBtn.addEventListener('click', hidePinModal);
    
    // Close modal on outside click
    pinModal.addEventListener('click', function(e) {
        if (e.target === pinModal) {
            hidePinModal();
        }
    });
    
    // Form submission
    pinForm.addEventListener('submit', handlePinSubmit);
    
    // Image preview
    imageInput.addEventListener('change', handleImagePreview);
    
    // Sidebar toggle
    toggleSidebar.addEventListener('click', function() {
        sidebar.classList.toggle('hidden');
    });
    
    // Clear all pins
    clearAllBtn.addEventListener('click', function() {
        if (confirm('Are you sure you want to delete all pins?')) {
            clearAllPins();
        }
    });
}

// Handle image preview
function handleImagePreview(e) {
    const file = e.target.files[0];
    if (file) {
        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            alert('Image size should be less than 5MB');
            e.target.value = '';
            return;
        }
        
        const reader = new FileReader();
        reader.onload = function(e) {
            imagePreview.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
            imagePreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }
}

// Handle pin form submission
function handlePinSubmit(e) {
    e.preventDefault();
    
    const lat = parseFloat(pinModal.dataset.lat);
    const lng = parseFloat(pinModal.dataset.lng);
    const title = document.getElementById('pinTitle').value.trim();
    const description = document.getElementById('pinDescription').value.trim();
    const imageFile = imageInput.files[0];
    
    // Validate input
    if (!title) {
        alert('Please enter a title for the pin');
        return;
    }
    
    // Create pin object
    const pin = {
        id: Date.now().toString(),
        lat,
        lng,
        title,
        description,
        timestamp: new Date().toISOString()
    };
    
    // Handle image
    if (imageFile) {
        const reader = new FileReader();
        reader.onload = function(e) {
            pin.image = e.target.result;
            savePin(pin);
        };
        reader.readAsDataURL(imageFile);
    } else {
        savePin(pin);
    }
}

// Save pin
function savePin(pin) {
    // Add to pins array
    pins.push(pin);
    
    // Save to localStorage
    savePinsToStorage();
    
    // Add marker to map
    addMarkerToMap(pin);
    
    // Update sidebar
    updatePinsList();
    
    // Hide modal
    hidePinModal();
    
    // Show success message
    showNotification('Pin added successfully!');
}

// Add marker to map
function addMarkerToMap(pin) {
    const marker = L.marker([pin.lat, pin.lng]).addTo(map);
    
    // Create popup content
    let popupContent = `
        <div class="popup-content">
            <h3>${escapeHtml(pin.title)}</h3>
            ${pin.description ? `<p>${escapeHtml(pin.description)}</p>` : ''}
            ${pin.image ? `<img src="${pin.image}" alt="${escapeHtml(pin.title)}">` : ''}
            <button class="delete-btn" onclick="deletePin('${pin.id}')">Delete</button>
        </div>
    `;
    
    marker.bindPopup(popupContent);
    marker.pinId = pin.id;
    
    markers.push(marker);
}

// Update pins list in sidebar
function updatePinsList() {
    pinsList.innerHTML = '';
    
    if (pins.length === 0) {
        pinsList.innerHTML = `
            <div class="no-pins">
                <div class="no-pins-icon"><i class="fas fa-map-pin"></i></div>
                <p>No pins yet. Click on the map to add pins!</p>
            </div>
        `;
        return;
    }
    
    pins.forEach(pin => {
        const pinItem = document.createElement('div');
        pinItem.className = 'pin-item';
        pinItem.innerHTML = `
            <h3>${escapeHtml(pin.title)}</h3>
            ${pin.description ? `<p>${escapeHtml(pin.description)}</p>` : ''}
            <div class="pin-meta">${formatDate(pin.timestamp)}</div>
        `;
        
        pinItem.addEventListener('click', function() {
            focusOnPin(pin);
        });
        
        pinsList.appendChild(pinItem);
    });
}

// Focus on specific pin
function focusOnPin(pin) {
    map.setView([pin.lat, pin.lng], 17);
    
    // Find and open the marker popup
    const marker = markers.find(m => m.pinId === pin.id);
    if (marker) {
        marker.openPopup();
    }
    
    // Close sidebar on mobile
    if (window.innerWidth <= 768) {
        sidebar.classList.add('hidden');
    }
}

// Delete pin
function deletePin(pinId) {
    if (!confirm('Are you sure you want to delete this pin?')) {
        return;
    }
    
    // Remove from pins array
    pins = pins.filter(pin => pin.id !== pinId);
    
    // Remove marker from map
    const markerIndex = markers.findIndex(m => m.pinId === pinId);
    if (markerIndex !== -1) {
        map.removeLayer(markers[markerIndex]);
        markers.splice(markerIndex, 1);
    }
    
    // Update storage and UI
    savePinsToStorage();
    updatePinsList();
    
    showNotification('Pin deleted successfully!');
}

// Clear all pins
function clearAllPins() {
    // Remove all markers
    markers.forEach(marker => {
        map.removeLayer(marker);
    });
    markers = [];
    
    // Clear pins array
    pins = [];
    
    // Update storage and UI
    savePinsToStorage();
    updatePinsList();
    
    showNotification('All pins cleared!');
}

// Storage functions
function savePinsToStorage() {
    localStorage.setItem('mapPins', JSON.stringify(pins));
}

function loadPinsFromStorage() {
    const stored = localStorage.getItem('mapPins');
    if (stored) {
        try {
            pins = JSON.parse(stored);
            pins.forEach(pin => {
                addMarkerToMap(pin);
            });
            updatePinsList();
        } catch (e) {
            console.error('Error loading pins:', e);
            pins = [];
        }
    }
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) {
        return 'Just now';
    } else if (diff < 3600000) {
        return Math.floor(diff / 60000) + ' minutes ago';
    } else if (diff < 86400000) {
        return Math.floor(diff / 3600000) + ' hours ago';
    } else {
        return date.toLocaleDateString();
    }
}

function showNotification(message) {
    // Create notification element
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #333;
        color: white;
        padding: 12px 24px;
        border-radius: 6px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.2);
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

// Handle window resize
window.addEventListener('resize', function() {
    map.invalidateSize();
});
