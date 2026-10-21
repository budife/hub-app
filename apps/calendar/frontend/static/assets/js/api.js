// ============================================
// API Client - Wrapper for fetch API
// ============================================

const API = {
  baseURL: window.location.origin,
  
  getHeaders(includeAuth = true) {
    return { 'Content-Type': 'application/json' };
  },
  
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const config = {
      ...options,
      credentials: 'include',
      headers: {
        ...this.getHeaders(options.auth !== false),
        ...options.headers
      }
    };
    
    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: response.statusText }));
        throw new Error(error.message || `HTTP ${response.status}`);
      }
      
      return await response.json();
    } catch (err) {
      console.error('API request failed:', err);
      throw err;
    }
  },
  
  async get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  },
  
  async post(endpoint, data, options = {}) {
    return this.request(endpoint, { 
      ...options, 
      method: 'POST',
      body: JSON.stringify(data)
    });
  },
  
  async put(endpoint, data, options = {}) {
    return this.request(endpoint, { 
      ...options, 
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },
  
  async patch(endpoint, data, options = {}) {
    return this.request(endpoint, { 
      ...options, 
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  },
  
  async del(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
};

window.API = API;

if (window.APP_CONFIG?.DEBUG) {
  console.log('🔧 API client loaded:', {
    get: API.get,
    post: API.post,
    put: API.put,
    patch: API.patch,
    del: API.del,
    baseURL: API.baseURL
  });
}
