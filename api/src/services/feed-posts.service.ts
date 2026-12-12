import feedPostsRepo from '../repositories/feed-posts.repository';
import postReactionsRepo from '../repositories/post-reactions.repository';
import postsRepo from '../repositories/posts.repository';

const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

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
    ...post,
    reactionCounts,
  };
}

export async function listFeed(limit: number = 20, offset: number = 0) {
  const paginatedLimit = Math.min(Math.max(limit, 1), 100);
  const paginatedOffset = Math.max(offset, 0);

  const { rows, count } = await feedPostsRepo.findAllForFeed(
    paginatedLimit,
    paginatedOffset
  );

  // Aggregate reactions for each post
  const reactions: Record<string, Record<string, number>> = {};
  for (const post of rows) {
    const postReactions = await postReactionsRepo.findByPost(post.id);
    reactions[post.id] = {};
    ALLOWED_EMOJIS.forEach((emoji) => {
      reactions[post.id][emoji] = postReactions.filter(
        (r) => r.emoji === emoji
      ).length;
    });
  }

  return {
    posts: rows,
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

export default {
  createPost,
  getPost,
  listFeed,
  updatePost,
  deletePost,
  reactToPost,
  unreactToPost,
};
