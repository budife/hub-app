// ============================================

// KONFIGURASI APLIKASI - Love Calendar

// ============================================



// ===== API CONFIGURATION =====

const API_CONFIG = {
  BASE_URL: window.location.origin,
  ENDPOINTS: {
    AUTH: '/api/auth',
    POSTS: '/api/posts',
    INVITES: '/api/invites'
  }
};



// ===== APP CONFIGURATION =====

const APP_CONFIG = {

  NAME: "Love Calendar",

  VERSION: "2.2.0",

  DEBUG: true,

  ANIMATION: {

    HEARTS_ENABLED: true,

    SPARKLES_ENABLED: true

  },

  DATE_FORMAT: "id-ID",

  JOURNEY_START_DATE: "2024-10-19T08:00:00"

};



// ===== EXPORT KE WINDOW =====

window.API_CONFIG = API_CONFIG;
window.APP_CONFIG = APP_CONFIG;

// Legacy compatibility
window.CONFIG = API_CONFIG;


// Log

if (APP_CONFIG.DEBUG) {

  console.log("🔧 Config loaded:", {

    appName: APP_CONFIG.NAME,

    version: APP_CONFIG.VERSION,

    apiBase: API_CONFIG.BASE_URL

  });

}

