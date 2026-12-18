import feedPostsRepo from '../repositories/feed-posts.repository';
import postReactionsRepo from '../repositories/post-reactions.repository';
import feedRepliesRepo from '../repositories/feed-replies.repository';
import postsRepo from '../repositories/posts.repository';
import usersRepo from '../repositories/users.repository';
import { notifyPostCreated, notifyReply, notifyLike } from './notifications.service';
import { avatarRef } from '../utils/media';

const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

type PhotoKind = 'post' | 'reply';

function photoUrl(kind: PhotoKind, id: string, index: number) {
  return `/api/feed/photos/${kind}/${id}/${index}`;
}

/**
 * Replace inline base64 data URLs with lightweight photo URLs so feed
 * payloads stay small. Non data-URL entries are returned untouched.
 */
function toPhotoRefs<T extends { id: string; photos?: any; avatarUrl?: any; userId?: string }>(
  kind: PhotoKind,
  row: T
): T {
  const photos = row.photos;
  const nextPhotos = Array.isArray(photos) && photos.length > 0
    ? photos.map((p, i) => (typeof p === 'string' && p.startsWith('data:') ? photoUrl(kind, row.id, i) : p))
    : photos;
  const nextAvatar = 'avatarUrl' in row ? avatarRef(row.userId as string | undefined, row.avatarUrl as string | null | undefined) : row.avatarUrl;
  if (nextPhotos === photos && nextAvatar === row.avatarUrl) return row;
  return {
    ...row,
    ...(Array.isArray(photos) && photos.length > 0 ? { photos: nextPhotos } : {}),
    ...('avatarUrl' in row ? { avatarUrl: nextAvatar as any } : {}),
  };
}

// Exported for unit tests; used internally by createPost/updatePost.
export function validateContent(content: string) {
  if (!content || typeof content !== 'string') {
    const err = new Error('Content required');
    (err as any).statusCode = 400;
    throw err;
  }
  if (content.length < 1 || content.length > 500) {
    const err = new Error('Content must be 1-500 characters');
    (err as any).statusCode = 400;
    throw err;
  }
  // Basic HTML check: reject if contains tags
  if (/<[^>]*>/.test(content)) {
    const err = new Error('HTML not allowed');
    (err as any).statusCode = 400;
    throw err;
  }
}

export function validatePhotos(photos: any[]) {
  if (!Array.isArray(photos)) {
    const err = new Error('Photos must be array');
    (err as any).statusCode = 400;
    throw err;
  }
  // No hard cap on photo count: users may attach as many as they like.
}

const MIN_LAT = -90;
const MAX_LAT = 90;
const MIN_LNG = -180;
const MAX_LNG = 180;

/**
 * Validate optional place coordinates. Both or neither must be provided.
 * Invalid ranges produce a 400 rather than silently nulling them so we
 * never silently drop user intent.
 */
export function validatePlaceCoords(
  placeLat: unknown,
  placeLng: unknown
): { placeLat: number | null; placeLng: number | null } {
  if (placeLat === undefined || placeLat === null) {
    if (placeLng !== undefined && placeLng !== null) {
      const err = new Error('Place coordinates must be provided together');
      (err as any).statusCode = 400;
      throw err;
    }
    return { placeLat: null, placeLng: null };
  }
  if (placeLng === undefined || placeLng === null) {
    const err = new Error('Place coordinates must be provided together');
    (err as any).statusCode = 400;
    throw err;
  }
  const lat = Number(placeLat);
  const lng = Number(placeLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const err = new Error('Place coordinates must be valid numbers');
    (err as any).statusCode = 400;
    throw err;
  }
  if (lat < MIN_LAT || lat > MAX_LAT || lng < MIN_LNG || lng > MAX_LNG) {
    const err = new Error('Place coordinates out of range');
    (err as any).statusCode = 400;
    throw err;
  }
  return { placeLat: lat, placeLng: lng };
}

export async function createPost(
  userId: string,
  data: {
    content: string;
    photos?: any[];
    placeId?: string | null;
    placeMention?: string | null;
    placeLat?: number | null;
    placeLng?: number | null;
    trackToCalendar?: boolean;
  }
) {
  validateContent(data.content);
  if (data.photos) validatePhotos(data.photos);
  const { placeLat, placeLng } = validatePlaceCoords(data.placeLat, data.placeLng);

  const post = await feedPostsRepo.create(userId, {
    content: data.content,
    photos: data.photos || [],
    placeId: data.placeId || null,
    placeMention: data.placeMention || null,
    placeLat,
    placeLng,
    trackToCalendar: data.trackToCalendar !== false,
  });

  try {
    await notifyPostCreated(userId, post);
  } catch (err) {
    console.error('notify post failed:', err);
  }

  // If trackToCalendar, mirror the post into the calendar.
  if (post.trackToCalendar) {
    const { syncPostToCalendar } = await import('./posts.service');
    await syncPostToCalendar(userId, post, 'create');
  }

  return toPhotoRefs('post', post as any);
}

export async function getPost(postId: string) {
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  // Aggregate reactions — one reaction per user, so count distinct users.
  const rows = await postReactionsRepo.findByPost(postId);
  const reactionCounts: Record<string, number> = {};
  ALLOWED_EMOJIS.forEach((emoji) => {
    reactionCounts[emoji] = 0;
  });
  const seenUsers = new Set<string>();
  for (const r of rows) {
    if (seenUsers.has(r.userId)) continue; // tolerate legacy dupes
    seenUsers.add(r.userId);
    if (reactionCounts[r.emoji] !== undefined) reactionCounts[r.emoji] += 1;
  }

  const replyCounts = await feedRepliesRepo.countByPostIds([postId]);

  return {
    ...toPhotoRefs('post', post),
    reactionCounts,
    totalReactions: seenUsers.size,
    replyCount: replyCounts[postId] || 0,
  };
}

async function decorateRows(rows: any[], currentUserId?: string) {
  // Batch-fetch reactions for all posts in a single query (avoids N+1)
  const postIds = rows.map((p) => p.id);
  const allReactions = await postReactionsRepo.findByPostIds(postIds);

  const reactions: Record<string, Record<string, number>> = {};
  const totals: Record<string, number> = {};
  const userReactions: Record<string, string[]> = {};
  const seen = new Set<string>();

  for (const post of rows) {
    reactions[post.id] = {};
    totals[post.id] = 0;
    userReactions[post.id] = [];
    ALLOWED_EMOJIS.forEach((emoji) => {
      reactions[post.id][emoji] = 0;
    });
  }

  for (const r of allReactions) {
    // One reaction per user per post: ignore any legacy duplicate rows.
    const key = `${r.postId}:${r.userId}`;
    if (seen.has(key)) continue;
    if (!reactions[r.postId]) continue;
    seen.add(key);
    totals[r.postId] += 1;
    if (reactions[r.postId][r.emoji] !== undefined) {
      reactions[r.postId][r.emoji] += 1;
    }
    if (currentUserId && r.userId === currentUserId) {
      userReactions[r.postId].push(r.emoji);
    }
  }

  // Reply totals so the comment-count label is correct on first render.
  const replyCounts = await feedRepliesRepo.countByPostIds(postIds);

  return {
    posts: rows.map((p) => ({
      ...toPhotoRefs('post', p),
      replyCount: replyCounts[p.id] || 0,
    })),
    reactions,
    totals,
    userReactions,
  };
}

export async function listFeed(
  limit: number = 20,
  offset: number = 0,
  currentUserId?: string
) {
  const paginatedLimit = Math.min(Math.max(limit, 1), 100);
  const paginatedOffset = Math.max(offset, 0);

  const { rows, count } = await feedPostsRepo.findAllForFeed(
    paginatedLimit,
    paginatedOffset
  );

  const { posts, reactions, totals, userReactions } = await decorateRows(
    rows,
    currentUserId
  );

  return {
    posts,
    reactions,
    totals,
    userReactions,
    pagination: {
      limit: paginatedLimit,
      offset: paginatedOffset,
      count,
    },
  };
}

export async function listByUser(
  username: string,
  limit: number = 20,
  offset: number = 0,
  currentUserId?: string
) {
  const user = await usersRepo.findByUsername(username);
  if (!user) return null;

  const paginatedLimit = Math.min(Math.max(limit, 1), 100);
  const paginatedOffset = Math.max(offset, 0);

  const { rows, count } = await feedPostsRepo.findByUser(user.id, paginatedLimit, paginatedOffset);

  const { posts, reactions, totals, userReactions } = await decorateRows(rows, currentUserId);

  return {
    posts,
    reactions,
    totals,
    userReactions,
    pagination: {
      limit: paginatedLimit,
      offset: paginatedOffset,
      count,
    },
  };
}

export async function updatePost(
  userId: string,
  postId: string,
  data: Partial<{
    content: string;
    photos: any[];
    placeId: string | null;
    placeMention: string | null;
    placeLat: number | null;
    placeLng: number | null;
    trackToCalendar: boolean;
  }>
) {
  if (data.content) validateContent(data.content);
  if (data.photos) validatePhotos(data.photos);
  if (data.placeLat !== undefined || data.placeLng !== undefined) {
    const { placeLat, placeLng } = validatePlaceCoords(data.placeLat, data.placeLng);
    data.placeLat = placeLat;
    data.placeLng = placeLng;
  }

  // Strict owner-only edit: admins can delete any post but never edit one.
  const existing = await feedPostsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  if (existing.userId !== userId) {
    const err = new Error('Forbidden');
    (err as any).statusCode = 403;
    throw err;
  }

  // Only forward fields actually provided; undefined must not overwrite.
  const payload: Partial<{
    content: string;
    photos: any[];
    placeId: string | null;
    placeMention: string | null;
    placeLat: number | null;
    placeLng: number | null;
    trackToCalendar: boolean;
  }> = {};
  if (data.content !== undefined) payload.content = data.content;
  if (data.photos !== undefined) payload.photos = data.photos;
  if (data.placeId !== undefined) payload.placeId = data.placeId;
  if (data.placeMention !== undefined) payload.placeMention = data.placeMention;
  if (data.placeLat !== undefined) payload.placeLat = data.placeLat;
  if (data.placeLng !== undefined) payload.placeLng = data.placeLng;
  if (data.trackToCalendar !== undefined) payload.trackToCalendar = data.trackToCalendar;

  const post = await feedPostsRepo.update(postId, userId, payload);
  if (!post) {
    const err = new Error('Post not found or not owned by user');
    (err as any).statusCode = 404;
    throw err;
  }

  // If the post tracks to calendar, mirror the edit into the calendar moment.
  if (post.trackToCalendar && (payload.content !== undefined || payload.placeId !== undefined || payload.placeMention !== undefined || payload.trackToCalendar !== undefined)) {
    const { syncPostToCalendar } = await import('./posts.service');
    await syncPostToCalendar(userId, post, 'update');
  }

  return post;
}

/** Fetch edit history for a post (newest first). */
export async function getEditHistory(postId: string) {
  const rows = await feedPostsRepo.findEditHistory(postId);
  return rows;
}

export async function deletePost(userId: string, postId: string, role?: string) {
  if (role === 'admin') {
    const ok = await feedPostsRepo.softDeleteAny(postId, userId);
    if (!ok) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }
    return;
  }
  const result = await feedPostsRepo.softDelete(postId, userId);
  if (!result) {
    const err = new Error('Post not found or not owned by user');
    (err as any).statusCode = 404;
    throw err;
  }
}

/**
 * Reaction state for one post, counted by unique user (one reaction per user).
 * `total` is the number of distinct users who reacted, never a blind +/-1.
 */
export async function reactionState(postId: string, userId?: string) {
  const rows = await postReactionsRepo.findByPost(postId);

  const counts: Record<string, number> = {};
  const userReactions: string[] = [];
  const seenUsers = new Set<string>();

  for (const row of rows) {
    if (seenUsers.has(row.userId)) continue; // safety: tolerate legacy dupes
    seenUsers.add(row.userId);
    counts[row.emoji] = (counts[row.emoji] || 0) + 1;
    if (userId && row.userId === userId) userReactions.push(row.emoji);
  }

  return {
    counts,
    userReactions,
    total: seenUsers.size,
  };
}

export async function reactToPost(
  userId: string,
  postId: string,
  emoji: string
) {
  if (!ALLOWED_EMOJIS.includes(emoji)) {
    const err = new Error(
      `Invalid emoji. Allowed: ${ALLOWED_EMOJIS.join(', ')}`
    );
    (err as any).statusCode = 400;
    throw err;
  }

  // Verify post exists
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  // Toggle: insert, replace the existing emoji, or delete on same emoji.
  const { action } = await postReactionsRepo.toggleReaction(
    postId,
    userId,
    emoji
  );

  if (action === 'added') {
    try {
      await notifyLike(userId, post);
    } catch (err) {
      console.error('notify like failed:', err);
    }
  }

  const state = await reactionState(postId, userId);
  return { action, emoji, ...state };
}

export async function unreactToPost(
  userId: string,
  postId: string,
  emoji: string
) {
  // Verify post exists
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  await postReactionsRepo.removeReaction(postId, userId, emoji);

  const state = await reactionState(postId, userId);
  return { action: 'removed' as const, emoji, ...state };
}

export async function addReply(
  userId: string,
  postId: string,
  content: string,
  photos: string[] = [],
  parentId: string | null = null
) {
  validateContent(content);

  // Verify post exists
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  // Verify the parent reply (if any) belongs to the same post, then flatten
  // the thread so replies never nest deeper than 2 levels (Facebook-style):
  // a reply to a Level-2 reply is stored under the Level-1 root instead.
  let resolvedParentId: string | null = parentId;
  if (parentId) {
    const parent = await feedRepliesRepo.findById(parentId);
    if (!parent || parent.postId !== postId) {
      const err = new Error('Parent reply not found');
      (err as any).statusCode = 400;
      throw err;
    }
    resolvedParentId = parent.parentId ?? parentId;
  }

  const reply = await feedRepliesRepo.create(postId, userId, content, photos, resolvedParentId);
  if (reply) {
    try {
      await notifyReply(userId, post, content, reply.id);
    } catch (err) {
      console.error('notify reply failed:', err);
    }
  }
  // Return the same shape the list endpoint uses (photo refs, avatar ref)
  // so the client can append it directly without a refetch.
  return reply ? toPhotoRefs('reply', reply as any) : reply;
}

export async function getReplies(postId: string) {
  // Verify post exists
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const replies = await feedRepliesRepo.findByPostId(postId);
  return replies.map((r) => toPhotoRefs('reply', r));
}

/** Delete a reply. Only the reply author may delete it. */
export async function deleteReply(userId: string, postId: string, replyId: string) {
  const reply = await feedRepliesRepo.findById(replyId);
  if (!reply || reply.postId !== postId) {
    const err = new Error('Reply not found');
    (err as any).statusCode = 404;
    throw err;
  }
  if (reply.userId !== userId) {
    const err = new Error('Not allowed');
    (err as any).statusCode = 403;
    throw err;
  }
  await feedRepliesRepo.deleteById(replyId);
  return { id: replyId, postId };
}

function parseDataUrl(dataUrl: string) {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const isBase64 = match[2] === ';base64';
  const data = match[3];
  if (!isBase64) return { mime, buffer: Buffer.from(decodeURIComponent(data), 'utf-8') };
  return { mime, buffer: Buffer.from(data, 'base64') };
}

export async function getPhotoBytes(kind: PhotoKind, id: string, index: number) {
  let photos: any;
  if (kind === 'post') {
    const post = await feedPostsRepo.findById(id);
    photos = post?.photos;
  } else {
    const reply = await feedRepliesRepo.findById(id);
    photos = reply?.photos;
  }
  if (!Array.isArray(photos)) return null;
  const photo = photos[index];
  if (typeof photo !== 'string' || !photo.startsWith('data:')) return null;
  return parseDataUrl(photo);
}

export default {
  createPost,
  getPost,
  listFeed,
  listByUser,
  updatePost,
  getEditHistory,
  deletePost,
  reactToPost,
  unreactToPost,
  reactionState,
  addReply,
  getReplies,
  deleteReply,
  getPhotoBytes,
};
