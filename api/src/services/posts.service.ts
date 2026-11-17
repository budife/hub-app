import postsRepo from '../repositories/posts.repository';

// Drizzle returns camelCase; legacy clients expect snake_case. Emit both.
function serialize(row) {
  if (!row) return row;
  return {
    ...row,
    user_id: row.userId,
    date_key: row.dateKey,
    loved_by: row.lovedBy,
    deleted_at: row.deletedAt,
    deleted_by: row.deletedBy,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    edited_by: row.editedBy,
    edited_at: row.editedAt,
    location_place_id: row.locationPlaceId,
    photos: row.photos || [],
  };
}

async function listPosts(userId, query) {
  const { date, limit, offset } = query;
  const paginatedLimit = Math.min(parseInt(limit, 10) || 50, 100);
  const paginatedOffset = parseInt(offset, 10) || 0;

  const result = userId
    ? await postsRepo.findAllForMember({ date, limit: paginatedLimit, offset: paginatedOffset })
    : await postsRepo.findAllPublic({ date, limit: paginatedLimit, offset: paginatedOffset });

  return {
    data: result.rows.map(serialize),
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

  return { data: serialize(post) };
}

async function createPost(userId, body) {
  const dateKey = body.dateKey || body.date_key;
  const { title, content, lovedBy, visibility, rating, review, location, photos, startTime, endTime, allDay } = body;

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
    rating: rating ?? null,
    review: review ?? null,
    location: location || null,
    photos: photos || [],
    startTime: startTime || null,
    endTime: endTime || null,
    allDay: allDay ?? true,
  });
  return { data: serialize(post) };
}

async function updatePost(userId, postId, body, role) {
  const { title, content, lovedBy, pinned, visibility, rating, review, location, photos, startTime, endTime, allDay } = body;

  const existing = await postsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const isAdmin = role === 'admin';
  const isOwner = existing.userId === userId;

  if (!isOwner && !isAdmin) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const post = isAdmin && !isOwner
    ? await postsRepo.updateAny(postId, userId, { title, content, lovedBy, pinned, visibility, rating, review, location, photos, startTime, endTime, allDay })
    : await postsRepo.update(postId, userId, { title, content, lovedBy, pinned, visibility, rating, review, location, photos, startTime, endTime, allDay });

  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  return { data: serialize(post) };
}

async function deletePost(userId, postId) {
  const existing = await postsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  if (existing.userId !== userId) {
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
