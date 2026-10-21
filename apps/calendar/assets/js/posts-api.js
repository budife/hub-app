// ============================================
// BUCA POSTS API CLIENT
// ============================================
// Wrapper around the backend /api/posts endpoints.
// Falls back to localStorage on network error.
// ============================================

const POSTS_API = (() => {
  const BASE = '/api/posts';

  async function listPosts({ date, limit, offset } = {}) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (limit) params.set('limit', limit);
    if (offset) params.set('offset', offset);
    const qs = params.toString();
    const path = qs ? `${BASE}?${qs}` : BASE;
    return API.get(path);
  }

  async function getPost(id) {
    return API.get(`${BASE}/${id}`);
  }

  async function createPost(data) {
    return API.post(BASE, data);
  }

  async function updatePost(id, data) {
    return API.patch(`${BASE}/${id}`, data);
  }

  async function deletePost(id) {
    return API.del(`${BASE}/${id}`);
  }

  // Normalize a backend post row to frontend camelCase format
  function normalizePost(p) {
    return {
      id: p.id,
      dateKey: p.date_key,
      title: p.title,
      content: p.content,
      lovedBy: p.loved_by,
      visibility: p.visibility || 'public',
      pinned: p.pinned || false,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      editedBy: p.edited_by || null,
      editedAt: p.edited_at || null,
    };
  }

  // Serialize frontend post data to backend snake_case
  function serializePost(post) {
    const body = {
      dateKey: post.dateKey || post.date_key,
      title: post.title,
      content: post.content || null,
      lovedBy: post.lovedBy || post.loved_by || null,
      visibility: post.visibility || 'public',
    };
    if (post.pinned !== undefined) body.pinned = post.pinned;
    return body;
  }

  return { listPosts, getPost, createPost, updatePost, deletePost, normalizePost, serializePost };
})();

window.POSTS_API = POSTS_API;