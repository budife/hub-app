/* =========================
   LOVE SNOW ANIMATION
   ========================= */

// Configuration
const LOVE_SNOW_CONFIG = {
  heartCount: 25,           // Number of hearts falling simultaneously
  spawnInterval: 300,       // Spawn new heart every 300ms
  fallDuration: { min: 8, max: 15 }, // Fall duration in seconds
  windStrength: 30,         // Horizontal drift range
  stackHeight: 150,         // Height of stack at bottom
  heartSize: { min: 12, max: 28 },
  colors: ['#ff6b9d', '#ff8fab', '#ffc2d1', '#ff4f7c', '#ffb3c8', '#e11d48'],
  stayDuration: 5000,       // How long stacked hearts stay (ms)
  calendarStackChance: 0.3  // 30% chance to stack on calendar
};

// State
let loveSnowInterval = null;
let stackedHearts = [];
let isLoveSnowActive = false;

// DOM Elements
let snowContainer = null;
let calendarWrapper = null;

// Initialize love snow
function initLoveSnow() {
  if (isLoveSnowActive) return;
  
  // Create container
  snowContainer = document.createElement('div');
  snowContainer.id = 'loveSnowContainer';
  snowContainer.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 0;
  `;
  document.body.insertBefore(snowContainer, document.body.firstChild);
  
  // Get calendar wrapper for stacking
  calendarWrapper = document.querySelector('.wrapper');
  
  isLoveSnowActive = true;
  
  // Start spawning hearts
  loveSnowInterval = setInterval(spawnLoveHeart, LOVE_SNOW_CONFIG.spawnInterval);
  
  // Initial batch
  for (let i = 0; i < 5; i++) {
    setTimeout(spawnLoveHeart, i * 200);
  }
}

// Spawn a single love heart
function spawnLoveHeart() {
  if (!isLoveSnowActive || !snowContainer) return;
  
  const heart = document.createElement('div');
  const size = randomRange(LOVE_SNOW_CONFIG.heartSize.min, LOVE_SNOW_CONFIG.heartSize.max);
  const color = LOVE_SNOW_CONFIG.colors[Math.floor(Math.random() * LOVE_SNOW_CONFIG.colors.length)];
  const startX = randomRange(-10, 110); // Start from -10% to 110% (includes sides)
  const duration = randomRange(LOVE_SNOW_CONFIG.fallDuration.min, LOVE_SNOW_CONFIG.fallDuration.max);
  const wind = randomRange(-LOVE_SNOW_CONFIG.windStrength, LOVE_SNOW_CONFIG.windStrength);
  
  // Determine landing zone
  const landingZone = determineLandingZone();
  
  heart.className = 'love-snow-heart';
  heart.innerHTML = '❤';
  heart.style.cssText = `
    position: absolute;
    font-size: ${size}px;
    color: ${color};
    left: ${startX}%;
    top: -50px;
    opacity: 0.9;
    text-shadow: 0 0 ${size/2}px ${color}80, 0 0 ${size}px ${color}40;
    animation: loveSnowFall ${duration}s linear forwards;
    will-change: transform, opacity;
    z-index: ${landingZone === 'calendar' ? 2 : 0};
  `;
  
  // Store landing data
  heart.dataset.landingZone = landingZone;
  heart.dataset.wind = wind;
  heart.dataset.size = size;
  
  snowContainer.appendChild(heart);
  
  // Animate with wind effect
  animateHeartFall(heart, duration, wind, landingZone);
}

// Animate heart falling with physics
function animateHeartFall(heart, duration, wind, landingZone) {
  const startTime = performance.now();
  const startX = parseFloat(heart.style.left);
  
  function updatePosition(currentTime) {
    if (!heart.parentNode) return;
    
    const elapsed = (currentTime - startTime) / 1000;
    const progress = elapsed / duration;
    
    if (progress >= 1) {
      // Landing
      handleHeartLanding(heart, landingZone);
      return;
    }
    
    // Calculate position with wind sway
    const fallProgress = easeOutQuad(progress);
    const y = fallProgress * (window.innerHeight + 100) - 50;
    const sway = Math.sin(elapsed * 2) * wind * (1 - fallProgress * 0.5);
    const x = startX + (sway / window.innerWidth * 100);
    
    heart.style.top = `${y}px`;
    heart.style.left = `${x}%`;
    heart.style.transform = `rotate(${sway}deg) scale(${1 - progress * 0.1})`;
    
    requestAnimationFrame(updatePosition);
  }
  
  requestAnimationFrame(updatePosition);
}

// Handle heart landing
function handleHeartLanding(heart, landingZone) {
  // Add landing class for CSS transition
  heart.classList.add('landing');
  
  if (landingZone === 'calendar' && calendarWrapper) {
    stackOnCalendar(heart);
  } else {
    stackAtBottom(heart);
  }
}

// Stack heart on calendar wrapper
function stackOnCalendar(heart) {
  if (!calendarWrapper) return;
  
  const rect = calendarWrapper.getBoundingClientRect();
  const heartSize = parseFloat(heart.dataset.size);
  
  // Random position on top edge of calendar (viewport relative)
  const offsetX = randomRange(-10, rect.width + 10);
  const offsetY = randomRange(-25, 5);
  
  // Calculate target position relative to viewport
  const targetTop = rect.top + offsetY;
  const targetLeft = rect.left + offsetX;
  
  // Keep within viewport bounds
  const clampedTop = Math.max(0, Math.min(window.innerHeight - 30, targetTop));
  const clampedLeft = Math.max(0, Math.min(window.innerWidth - 30, targetLeft));
  
  // Use fixed positioning to prevent page extension
  heart.style.position = 'fixed';
  heart.style.transition = 'all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
  heart.style.top = `${clampedTop}px`;
  heart.style.left = `${clampedLeft}px`;
  heart.style.transform = `rotate(${randomRange(-15, 15)}deg) scale(${randomRange(0.9, 1.05)})`;
  heart.style.opacity = '0.85';
  heart.style.zIndex = '2';
  
  // Fade out and remove after stay duration
  setTimeout(() => {
    heart.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    heart.style.opacity = '0';
    heart.style.transform += ' translateY(-10px) scale(0.9)';
    setTimeout(() => heart.remove(), 600);
  }, LOVE_SNOW_CONFIG.stayDuration);
}

// Stack heart at bottom of screen
function stackAtBottom(heart) {
  const heartSize = parseFloat(heart.dataset.size);
  
  // Calculate final landing position at bottom (fixed to viewport)
  const stackOffset = randomRange(10, Math.min(LOVE_SNOW_CONFIG.stackHeight, window.innerHeight * 0.3));
  const targetTop = window.innerHeight - stackOffset;
  
  // Get current horizontal position and add randomness
  const currentLeft = parseFloat(heart.style.left) || 50;
  const randomOffset = randomRange(-5, 5); // percentage shift
  const targetLeft = Math.max(0, Math.min(95, currentLeft + randomOffset));
  
  // Use fixed positioning to prevent page extension
  heart.style.position = 'fixed';
  heart.style.transition = 'all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
  heart.style.top = `${targetTop}px`;
  heart.style.left = `${targetLeft}%`;
  heart.style.transform = `rotate(${randomRange(-25, 25)}deg) scale(${randomRange(0.95, 1.1)})`;
  heart.style.opacity = '0.85';
  
  // Small bounce effect after landing
  setTimeout(() => {
    heart.style.transition = 'transform 0.3s ease';
    const currentTransform = heart.style.transform;
    heart.style.transform = currentTransform + ' translateY(-5px)';
    setTimeout(() => {
      heart.style.transform = currentTransform.replace(' translateY(-5px)', '');
    }, 150);
  }, 500);
  
  // Fade out and remove after stay duration
  setTimeout(() => {
    heart.style.transition = 'opacity 0.8s ease, transform 0.8s ease';
    heart.style.opacity = '0';
    heart.style.transform += ' translateY(15px) scale(0.85)';
    setTimeout(() => heart.remove(), 800);
  }, LOVE_SNOW_CONFIG.stayDuration);
}



// Determine where heart should land
function determineLandingZone() {
  const rect = calendarWrapper?.getBoundingClientRect();
  if (!rect) return 'bottom';
  
  // Check if calendar is visible
  const isCalendarVisible = rect.top < window.innerHeight && rect.bottom > 0;
  
  if (isCalendarVisible && Math.random() < LOVE_SNOW_CONFIG.calendarStackChance) {
    return 'calendar';
  }
  return 'bottom';
}

// Utility: Random range
function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

// Utility: Ease out quad
function easeOutQuad(t) {
  return t * (2 - t);
}

// Stop love snow
function stopLoveSnow() {
  isLoveSnowActive = false;
  if (loveSnowInterval) {
    clearInterval(loveSnowInterval);
    loveSnowInterval = null;
  }
  if (snowContainer) {
    snowContainer.innerHTML = '';
  }
}

// Auto-start on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLoveSnow);
} else {
  initLoveSnow();
}

// Export for manual control
window.LoveSnow = {
  start: initLoveSnow,
  stop: stopLoveSnow,
  config: LOVE_SNOW_CONFIG
};
