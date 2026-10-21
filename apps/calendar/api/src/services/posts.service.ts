import postsRepo from '../repositories/posts.repository';

async function listPosts(userId, query) {
  const { date, limit, offset } = query;
  const paginatedLimit = Math.min(parseInt(limit, 10) || 50, 100);
  const paginatedOffset = parseInt(offset, 10) || 0;

  const result = userId
    ? await postsRepo.findAllForMember({ date, limit: paginatedLimit, offset: paginatedOffset })
    : await postsRepo.findAllPublic({ date, limit: paginatedLimit, offset: paginatedOffset });

  return {
    data: result.rows,
    pagination: {
      limit: paginatedLimit,
      offset: paginatedOffset,
      count: result.count,
    },
  };
}

async function getPost(userId, postId) {
  const isAuthenticated = !!userId;
  const post = await postsRepo.findVisibleById(postId, isAuthenticated);

  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  return { data: post };
}

async function createPost(userId, body) {
  const { dateKey, title, content, lovedBy, visibility } = body;

  if (!dateKey || !title) {
    const err = new Error('dateKey and title are required');
    (err as any).statusCode = 400;
    throw err;
  }

  const post = await postsRepo.create(userId, {
    dateKey,
    title,
    content: content || null,
    lovedBy: lovedBy || null,
    visibility: visibility || 'public',
  });
  return { data: post };
}

async function updatePost(userId, postId, body, role) {
  const { title, content, lovedBy, pinned, visibility } = body;

  const existing = await postsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const isAdmin = role === 'admin';
  const isOwner = existing.user_id === userId;

  if (!isOwner && !isAdmin) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const post = isAdmin && !isOwner
    ? await postsRepo.updateAny(postId, userId, { title, content, lovedBy, pinned, visibility })
    : await postsRepo.update(postId, userId, { title, content, lovedBy, pinned, visibility });

  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  return { data: post };
}

async function deletePost(userId, postId) {
  const existing = await postsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  if (existing.user_id !== userId) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const post = await postsRepo.softDelete(postId, userId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
}

export { listPosts, getPost, createPost, updatePost, deletePost };
export default { listPosts, getPost, createPost, updatePost, deletePost };
