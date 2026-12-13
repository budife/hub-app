import feedPostsRepo from '../repositories/feed-posts.repository';
import postReactionsRepo from '../repositories/post-reactions.repository';
import feedRepliesRepo from '../repositories/feed-replies.repository';
import postsRepo from '../repositories/posts.repository';
import usersRepo from '../repositories/users.repository';
import { notifyPostCreated, notifyReply, notifyLike } from './notifications.service';

const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

type PhotoKind = 'post' | 'reply';

function photoUrl(kind: PhotoKind, id: string, index: number) {
  return `/api/feed/photos/${kind}/${id}/${index}`;
}

/**
 * Replace inline base64 data URLs with lightweight photo URLs so feed
 * payloads stay small. Non data-URL entries are returned untouched.
 */
function toPhotoRefs<T extends { id: string; photos?: any }>(
  kind: PhotoKind,
  row: T
): T {
  const photos = row.photos;
  if (!Array.isArray(photos) || photos.length === 0) return row;
  return {
    ...row,
    photos: photos.map((p, i) =>
      typeof p === 'string' && p.startsWith('data:') ? photoUrl(kind, row.id, i) : p
    ),
  };
}

function validateContent(content: string) {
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

function validatePhotos(photos: any[]) {
  if (!Array.isArray(photos)) {
    const err = new Error('Photos must be array');
    (err as any).statusCode = 400;
    throw err;
  }
  if (photos.length > 5) {
    const err = new Error('Max 5 photos per post');
    (err as any).statusCode = 400;
    throw err;
  }
}

export async function createPost(
  userId: string,
  data: {
    content: string;
    photos?: any[];
    placeId?: string | null;
    placeMention?: string | null;
    trackToCalendar?: boolean;
  }
) {
  validateContent(data.content);
  if (data.photos) validatePhotos(data.photos);

  const post = await feedPostsRepo.create(userId, {
    content: data.content,
    photos: data.photos || [],
    placeId: data.placeId || null,
    placeMention: data.placeMention || null,
    trackToCalendar: data.trackToCalendar !== false,
  });

  try {
    await notifyPostCreated(userId, post);
  } catch (err) {
    console.error('notify post failed:', err);
  }

  // If trackToCalendar, auto-create moment
  if (post.trackToCalendar) {
    // Auto-create moment in calendar
    // For now, mock — in production, inject momentService
    console.log(`Auto-track: creating moment for post ${post.id}, place_id=${post.placeId}`);
    // await momentService.createFromPost(post);
  }

  return post;
}

export async function getPost(postId: string) {
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  // Aggregate reactions
  const reactions = await postReactionsRepo.findByPost(postId);
  const reactionCounts: Record<string, number> = {};
  ALLOWED_EMOJIS.forEach((emoji) => {
    reactionCounts[emoji] = reactions.filter((r) => r.emoji === emoji).length;
  });

  return {
    ...toPhotoRefs('post', post),
    reactionCounts,
  };
}

async function decorateRows(rows: any[]) {
  // Batch-fetch reactions for all posts in a single query (avoids N+1)
  const postIds = rows.map((p) => p.id);
  const allReactions = await postReactionsRepo.findByPostIds(postIds);

  const reactions: Record<string, Record<string, number>> = {};
  for (const post of rows) {
    reactions[post.id] = {};
    ALLOWED_EMOJIS.forEach((emoji) => {
      reactions[post.id][emoji] = 0;
    });
  }
  for (const r of allReactions) {
    if (reactions[r.postId] && reactions[r.postId][r.emoji] !== undefined) {
      reactions[r.postId][r.emoji] += 1;
    }
  }

  return { posts: rows.map((p) => toPhotoRefs('post', p)), reactions };
}

export async function listFeed(limit: number = 20, offset: number = 0) {
  const paginatedLimit = Math.min(Math.max(limit, 1), 100);
  const paginatedOffset = Math.max(offset, 0);

  const { rows, count } = await feedPostsRepo.findAllForFeed(
    paginatedLimit,
    paginatedOffset
  );

  const { posts, reactions } = await decorateRows(rows);

  return {
    posts,
    reactions,
    pagination: {
      limit: paginatedLimit,
      offset: paginatedOffset,
      count,
    },
  };
}

export async function listByUser(username: string, limit: number = 20, offset: number = 0) {
  const user = await usersRepo.findByUsername(username);
  if (!user) return null;

  const paginatedLimit = Math.min(Math.max(limit, 1), 100);
  const paginatedOffset = Math.max(offset, 0);

  const { rows, count } = await feedPostsRepo.findByUser(user.id, paginatedLimit, paginatedOffset);

  const { posts, reactions } = await decorateRows(rows);

  return {
    posts,
    reactions,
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
  }>
) {
  if (data.content) validateContent(data.content);
  if (data.photos) validatePhotos(data.photos);

  const post = await feedPostsRepo.update(postId, userId, data);
  if (!post) {
    const err = new Error('Post not found or not owned by user');
    (err as any).statusCode = 404;
    throw err;
  }

  return post;
}

export async function deletePost(userId: string, postId: string) {
  const result = await feedPostsRepo.softDelete(postId, userId);
  if (!result) {
    const err = new Error('Post not found or not owned by user');
    (err as any).statusCode = 404;
    throw err;
  }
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

  const reaction = await postReactionsRepo.addReaction(
    postId,
    userId,
    emoji
  );

  try {
    await notifyLike(userId, post);
  } catch (err) {
    console.error('notify like failed:', err);
  }

  return reaction;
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
}

export async function addReply(
  userId: string,
  postId: string,
  content: string,
  photos: string[] = []
) {
  validateContent(content);

  // Verify post exists
  const post = await feedPostsRepo.findById(postId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const reply = await feedRepliesRepo.create(postId, userId, content, photos);
  if (reply) {
    try {
      await notifyReply(userId, post, content, reply.id);
    } catch (err) {
      console.error('notify reply failed:', err);
    }
  }
  return reply;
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
  deletePost,
  reactToPost,
  unreactToPost,
  addReply,
  getReplies,
  getPhotoBytes,
};
