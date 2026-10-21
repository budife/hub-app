/* =========================
   SNOW EFFECT ANIMATION
   ========================= */

// Configuration - Cleaner, more elegant snow
const SNOW_CONFIG = {
  flakeCount: 25,           // Fewer snowflakes for cleaner look
  spawnInterval: 400,       // Spawn slower for less clutter
  fallDuration: { min: 10, max: 18 }, // Slower, more graceful fall
  windStrength: 20,       // Less drift for calmer movement
  flakeSize: { min: 10, max: 16 },    // Smaller, more delicate
  colors: ['#ffffff', '#f5f5f5', '#fafafa'],
  loveColors: ['#ffb6c1', '#ffc0cb', '#ff69b4'],
  opacity: { min: 0.4, max: 0.7 },    // More subtle
  loveOpacity: { min: 0.5, max: 0.75 },
  stickChance: 0.25,      // 25% chance for love snow to stick
  stayDuration: 6000,       // Shorter stay
  meltDuration: 1500,       // Quicker melt
};


// Snowflake characters - simpler, cleaner
const SNOWFLAKE_CHARS = ['❄', '❅'];
const LOVE_CHARS = ['❤'];



// State
let snowInterval = null;
let isSnowActive = false;
let snowContainerFront = null;
let snowContainerBack = null;
let calendarWrapperSnow = null;
let activeFlakes = [];
let isSnowing = false;
let snowingInterval = null;

// Initialize snow effect
function initSnowEffect() {
  if (isSnowActive) return;
  
  // Create front container (snow that sticks on calendar)
  snowContainerFront = document.createElement('div');
  snowContainerFront.id = 'snowContainerFront';
  snowContainerFront.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 2;
  `;
  
  // Create back container (snow that passes through)
  snowContainerBack = document.createElement('div');
  snowContainerBack.id = 'snowContainerBack';
  snowContainerBack.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 0;
  `;
  
  document.body.insertBefore(snowContainerBack, document.body.firstChild);
  document.body.appendChild(snowContainerFront);
  
  // Get calendar wrapper
  calendarWrapperSnow = document.querySelector('.wrapper');
  
  isSnowActive = true;
  
  // Start spawning snowflakes
  snowInterval = setInterval(spawnSnowflake, SNOW_CONFIG.spawnInterval);
  
  // Initial batch
  for (let i = 0; i < 8; i++) {
    setTimeout(() => spawnSnowflake(), i * 150);
  }
}

// Spawn a single snowflake
function spawnSnowflake() {
  if (!isSnowActive) return;
  
  // 25% chance for love snow (heart) that sticks on calendar
  const isLoveSnow = Math.random() < 0.25;

  const isSticking = isLoveSnow; // Love snow sticks, regular snow passes through
  
  const container = isSticking ? snowContainerFront : snowContainerBack;
  
  const flake = document.createElement('div');
  const size = isLoveSnow 
    ? randomRange(12, 18) // Smaller, more delicate hearts
    : randomRange(SNOW_CONFIG.flakeSize.min, SNOW_CONFIG.flakeSize.max);

  
  const color = isLoveSnow
    ? SNOW_CONFIG.loveColors[Math.floor(Math.random() * SNOW_CONFIG.loveColors.length)]
    : SNOW_CONFIG.colors[Math.floor(Math.random() * SNOW_CONFIG.colors.length)];
    
  const char = isLoveSnow
    ? LOVE_CHARS[Math.floor(Math.random() * LOVE_CHARS.length)]
    : SNOWFLAKE_CHARS[Math.floor(Math.random() * SNOWFLAKE_CHARS.length)];
    
  const startX = randomRange(-5, 105);
  const duration = randomRange(SNOW_CONFIG.fallDuration.min, SNOW_CONFIG.fallDuration.max);
  const opacity = isLoveSnow
    ? randomRange(SNOW_CONFIG.loveOpacity.min, SNOW_CONFIG.loveOpacity.max)
    : randomRange(SNOW_CONFIG.opacity.min, SNOW_CONFIG.opacity.max);
  const wind = randomRange(-SNOW_CONFIG.windStrength, SNOW_CONFIG.windStrength);
  
  flake.className = isLoveSnow ? 'snowflake love-snow' : 'snowflake';
  flake.innerHTML = char;
  
  // Subtle shadow for cleaner look
  const shadowBlur = isLoveSnow ? size/3 : size/4;
  
  flake.style.cssText = `
    position: absolute;
    font-size: ${size}px;
    color: ${color};
    left: ${startX}%;
    top: -30px;
    opacity: 0;
    text-shadow: 0 0 ${shadowBlur}px ${color}40;
    will-change: transform, opacity;
    pointer-events: none;
  `;

  
  // Store data for animation
  flake.dataset.isSticking = isSticking;
  flake.dataset.isLoveSnow = isLoveSnow;
  flake.dataset.wind = wind;
  flake.dataset.size = size;
  flake.dataset.duration = duration;
  
  container.appendChild(flake);
  
  // Animate snowflake
  animateSnowflake(flake, duration, wind, isSticking);
}


// Animate snowflake falling
function animateSnowflake(flake, duration, wind, isSticking) {
  const startTime = performance.now();
  const startX = parseFloat(flake.style.left);
  
  function updatePosition(currentTime) {
    if (!flake.parentNode) return;
    
    const elapsed = (currentTime - startTime) / 1000;
    const progress = elapsed / duration;
    
    // Fade in at start
    if (progress < 0.05) {
      flake.style.opacity = (progress / 0.05) * parseFloat(flake.style.opacity || SNOW_CONFIG.opacity.max);
    } else if (progress > 0.95) {
      flake.style.opacity = ((1 - progress) / 0.05) * parseFloat(flake.style.opacity || SNOW_CONFIG.opacity.max);
    } else {
      flake.style.opacity = flake.style.opacity || randomRange(SNOW_CONFIG.opacity.min, SNOW_CONFIG.opacity.max);
    }
    
    if (progress >= 1) {
      flake.remove();
      return;
    }
    
    // Check if should land on calendar (only for sticking snow)
    if (isSticking && calendarWrapperSnow) {
      const rect = calendarWrapperSnow.getBoundingClientRect();
      const currentY = parseFloat(flake.style.top) || -30;
      
      // If reached calendar top area
      if (currentY >= rect.top - 10 && currentY <= rect.top + 20 && 
          parseFloat(flake.style.left) >= (rect.left / window.innerWidth * 100) &&
          parseFloat(flake.style.left) <= (rect.right / window.innerWidth * 100)) {
        // Land on calendar
        landOnCalendar(flake);
        return;
      }
    }
    
    // Calculate position with wind sway
    const fallProgress = easeOutQuad(progress);
    const y = fallProgress * (window.innerHeight + 50) - 30;
    const sway = Math.sin(elapsed * 1.5) * wind * (1 - fallProgress * 0.3);
    const x = startX + (sway / window.innerWidth * 100);
    
    const rotation = Math.sin(elapsed * 2) * 15 + (sway * 0.5);
    const scale = 1 - (progress * 0.1);
    
    flake.style.top = `${y}px`;
    flake.style.left = `${x}%`;
    flake.style.transform = `rotate(${rotation}deg) scale(${scale})`;
    
    requestAnimationFrame(updatePosition);
  }
  
  requestAnimationFrame(updatePosition);
}

// Land snowflake on calendar
function landOnCalendar(flake) {
  if (!calendarWrapperSnow || !flake.parentNode) return;
  
  const rect = calendarWrapperSnow.getBoundingClientRect();
  const size = parseFloat(flake.dataset.size);
  const isLoveSnow = flake.dataset.isLoveSnow === 'true';
  
  // Calculate position on calendar top edge
  const currentLeft = parseFloat(flake.style.left);
  const viewportLeft = (currentLeft / 100) * window.innerWidth;
  
  // Constrain to calendar width with padding
  const padding = isLoveSnow ? 20 : 5;
  const constrainedLeft = Math.max(rect.left + padding, Math.min(rect.right - size - padding, viewportLeft));
  
  // Random slight offset for natural look - love snow lands more on top
  const offsetY = isLoveSnow ? randomRange(-15, 8) : randomRange(-8, 5);
  const finalTop = rect.top + offsetY;
  
  // Switch to fixed positioning
  flake.style.position = 'fixed';
  flake.style.transition = 'none';
  flake.style.top = `${finalTop}px`;
  flake.style.left = `${constrainedLeft}px`;
  
  // Different landing animation for love snow
  if (isLoveSnow) {
    flake.style.transform = `rotate(${randomRange(-25, 25)}deg) scale(${randomRange(1.0, 1.15)})`;
    flake.style.opacity = randomRange(0.85, 0.95);
    flake.style.zIndex = '10';
  } else {
    flake.style.transform = `rotate(${randomRange(-20, 20)}deg) scale(${randomRange(0.9, 1.1)})`;
    flake.style.opacity = randomRange(0.7, 0.9);
  }
  
  // Add landed class for styling
  flake.classList.add('snowflake-landed');
  if (isLoveSnow) {
    flake.classList.add('love-snow-landed');
  }
  
  // Start melting/fading after stay duration
  setTimeout(() => {
    if (!flake.parentNode) return;
    
    // Different fade out for love snow
    if (isLoveSnow) {
      flake.style.transition = 'all 1s ease-out';
      flake.style.opacity = '0.4';
      flake.style.transform += ' translateY(8px) scale(0.85)';
      
      setTimeout(() => {
        if (flake.parentNode) {
          flake.style.transition = 'opacity 0.8s ease';
          flake.style.opacity = '0';
          setTimeout(() => flake.remove(), 800);
        }
      }, 1000);
    } else {
      // Regular snow melting animation
      flake.style.transition = `all ${SNOW_CONFIG.meltDuration}ms ease-out`;
      flake.style.opacity = '0.3';
      flake.style.transform += ' translateY(5px) scale(0.7)';
      flake.style.filter = 'blur(2px)';
      
      setTimeout(() => {
        if (flake.parentNode) {
          flake.style.transition = 'opacity 0.5s ease';
          flake.style.opacity = '0';
          setTimeout(() => flake.remove(), 500);
        }
      }, SNOW_CONFIG.meltDuration);
    }
  }, SNOW_CONFIG.stayDuration);
}


// Utility: Random range
function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

// Utility: Ease out quad
function easeOutQuad(t) {
  return t * (2 - t);
}

// Stop snow effect
function stopSnowEffect() {
  isSnowActive = false;
  if (snowInterval) {
    clearInterval(snowInterval);
    snowInterval = null;
  }
  if (snowContainerFront) {
    snowContainerFront.innerHTML = '';
  }
  if (snowContainerBack) {
    snowContainerBack.innerHTML = '';
  }
}

// Auto-start on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSnowEffect);
} else {
  initSnowEffect();
}

// Export for manual control
window.SnowEffect = {
  start: initSnowEffect,
  stop: stopSnowEffect,
  config: SNOW_CONFIG
};
