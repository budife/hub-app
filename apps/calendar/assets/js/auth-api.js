// ============================================
// BUCA AUTH SERVICE
// ============================================
// Handles login, logout, token refresh, and session restore.
// Stores accessToken and refreshToken in localStorage.
// ============================================

const AUTH = (() => {
  const TOKEN_KEYS = {
    ACCESS: 'calendar_token',
    REFRESH: 'calendar_refresh_token',
    EXPIRY: 'calendar_token_expiry',
    USER: 'calendar_user'
  };

  // --- Login ---

  async function login(username, password) {
    const data = await API.post('/api/auth/login', { username, password });

    // Store tokens
    localStorage.setItem(TOKEN_KEYS.ACCESS, data.accessToken);
    localStorage.setItem(TOKEN_KEYS.REFRESH, data.refreshToken);
    localStorage.setItem(TOKEN_KEYS.EXPIRY, String(Date.now() + (data.expiresIn || 900) * 1000));

    // Store user info
    const user = {
      id: data.user.id,
      username: data.user.username,
      displayName: data.user.displayName,
      role: data.user.role,
      loginTime: new Date().toISOString(),
    };
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(user));

    return user;
  }

  // --- Logout ---

  async function logout() {
    const refreshToken = localStorage.getItem(TOKEN_KEYS.REFRESH);

    try {
      if (refreshToken) {
        await API.post('/api/auth/logout', { refreshToken });
      }
    } catch (err) {
      console.warn('Server logout failed:', err);
    }

    // Clear all tokens regardless of server response
    clearSession();
  }

  // --- Refresh Token ---

  async function refreshToken() {
    const refreshTokenValue = localStorage.getItem(TOKEN_KEYS.REFRESH);
    if (!refreshTokenValue) {
      return null;
    }

    try {
      const data = await API.post('/api/auth/refresh', { refreshToken: refreshTokenValue });

      // Store new tokens
      localStorage.setItem(TOKEN_KEYS.ACCESS, data.accessToken);
      localStorage.setItem(TOKEN_KEYS.REFRESH, data.refreshToken);
      localStorage.setItem(TOKEN_KEYS.EXPIRY, String(Date.now() + (data.expiresIn || 900) * 1000));

      return data.accessToken;
    } catch (err) {
      console.warn('Token refresh failed:', err);
      clearSession();
      return null;
    }
  }

  // --- Get Current User from API ---

  async function getCurrentUser() {
    try {
      const response = await API.get('/api/auth/me');
      const userData = response.data;

      const user = {
        id: userData.id,
        username: userData.username,
        displayName: userData.display_name || userData.displayName,
        role: userData.role,
        email: userData.email,
        bio: userData.bio,
        loginTime: new Date().toISOString(),
      };

      // Update stored user data
      localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(user));
      return user;
    } catch (err) {
      console.warn('Get current user failed:', err);
      return null;
    }
  }

  // --- Session Restore ---

  async function restoreSession() {
    const accessToken = localStorage.getItem(TOKEN_KEYS.ACCESS);
    const refreshTokenValue = localStorage.getItem(TOKEN_KEYS.REFRESH);
    const storedUser = localStorage.getItem(TOKEN_KEYS.USER);

    if (!accessToken && !refreshTokenValue) {
      return null; // No session
    }

    // Try to get current user (validates access token)
    let user = await getCurrentUser();

    if (!user && refreshTokenValue) {
      // Access token expired or invalid, try refresh
      const newToken = await refreshToken();
      if (newToken) {
        user = await getCurrentUser();
      }
    }

    if (!user) {
      // Session truly dead
      clearSession();
      return null;
    }

    return user;
  }

  // --- Clear Session (local only) ---

  function clearSession() {
    localStorage.removeItem(TOKEN_KEYS.ACCESS);
    localStorage.removeItem(TOKEN_KEYS.REFRESH);
    localStorage.removeItem(TOKEN_KEYS.EXPIRY);
    localStorage.removeItem(TOKEN_KEYS.USER);
  }

  // --- Check if user is admin ---

  function isAdmin() {
    try {
      const user = JSON.parse(localStorage.getItem(TOKEN_KEYS.USER));
      return user?.role === 'admin';
    } catch {
      return false;
    }
  }

  // --- Get stored user (no API call) ---

  function getStoredUser() {
    try {
      return JSON.parse(localStorage.getItem(TOKEN_KEYS.USER));
    } catch {
      return null;
    }
  }

  return {
    login,
    logout,
    refreshToken,
    getCurrentUser,
    restoreSession,
    clearSession,
    isAdmin,
    getStoredUser,
  };
})();

window.AUTH = AUTH;

if (APP_CONFIG?.DEBUG) {
  console.log('🔧 Auth service loaded');
}