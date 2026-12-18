import { Context } from 'hono';
import feedPostsService from '../services/feed-posts.service';

function getUserId(c: Context) {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

async function listFeed(c: Context) {
  const limit = parseInt(c.req.query('limit') || '20');
  const offset = parseInt(c.req.query('offset') || '0');
  const userId = getUserId(c);
  const result = await feedPostsService.listFeed(limit, offset, userId);
  return c.json(result);
}

async function listByUser(c: Context) {
  const username = c.req.param('username');
  const limit = parseInt(c.req.query('limit') || '20');
  const offset = parseInt(c.req.query('offset') || '0');
  const userId = getUserId(c);
  const result = await feedPostsService.listByUser(username, limit, offset, userId);
  if (!result) {
    return c.json(
      { error: { code: 'NOT_FOUND', message: 'User not found' } },
      404
    );
  }
  return c.json(result);
}

async function getPost(c: Context) {
  const id = c.req.param('id');
  const post = await feedPostsService.getPost(id);
  return c.json({ data: post });
}

async function createPost(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const body = await c.req.json();
  const { content, photos, placeId, placeMention, placeLat, placeLng, trackToCalendar, wallUserId, targetUserId } = body;

  // Wall guard: users may only create posts in their own space.
  if (targetUserId && targetUserId !== userId) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa menulis di profil user lain' } }, 403);
  }
  if (wallUserId && wallUserId !== userId) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa menulis di profil user lain' } }, 403);
  }

  try {
    const post = await feedPostsService.createPost(userId, {
      content,
      photos: photos || [],
      placeId: placeId || null,
      placeMention: placeMention || null,
      placeLat,
      placeLng,
      trackToCalendar: trackToCalendar !== false,
    });

    return c.json({ data: post }, 201);
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function updatePost(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const id = c.req.param('id');
  const body = await c.req.json();
  const { content, photos, placeId, placeMention, placeLat, placeLng, trackToCalendar } = body;

  try {
    const post = await feedPostsService.updatePost(userId, id, {
      content,
      photos,
      placeId,
      placeMention,
      placeLat,
      placeLng,
      trackToCalendar,
    });
    return c.json({ data: post });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function getEditHistory(c: Context) {
  const id = c.req.param('id');
  try {
    const history = await feedPostsService.getEditHistory(id);
    return c.json({ data: history });
  } catch (err: any) {
    const status = err.statusCode || 404;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function deletePost(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const id = c.req.param('id');

  try {
    await feedPostsService.deletePost(userId, id, (c.get('user') as any)?.role);
    return c.json({ message: 'Post deleted' });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function addReaction(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const postId = c.req.param('id');
  const body = await c.req.json();
  const { emoji } = body;

  try {
    const reaction = await feedPostsService.reactToPost(
      userId,
      postId,
      emoji
    );
    return c.json({ data: reaction }, 201);
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function removeReaction(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const postId = c.req.param('id');
  const emoji = c.req.param('emoji');

  try {
    const state = await feedPostsService.unreactToPost(userId, postId, emoji);
    return c.json({ data: state });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function addReply(c: Context) {
  const userId = getUserId(c);
  if (!userId) {
    return c.json(
      { error: { code: 'UNAUTHORIZED', message: 'Auth required' } },
      401
    );
  }

  const postId = c.req.param('id');
  const body = await c.req.json();
  const { content, photos, parentId } = body;

  if (!content || typeof content !== 'string' || !content.trim()) {
    return c.json(
      { error: { code: 'REQUEST_ERROR', message: 'content required' } },
      400
    );
  }

  try {
    const reply = await feedPostsService.addReply(
      userId,
      postId,
      content.trim(),
      photos || [],
      parentId || null
    );
    return c.json({ data: reply }, 201);
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function getReplies(c: Context) {
  const postId = c.req.param('id');
  try {
    const replies = await feedPostsService.getReplies(postId);
    return c.json({ data: replies });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function deleteReply(c: Context) {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { message: 'Auth required' } }, 401);
  const postId = c.req.param('id');
  const replyId = c.req.param('replyId');
  try {
    const result = await feedPostsService.deleteReply(userId, postId, replyId);
    return c.json({ data: result });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function getPhoto(c: Context) {
  const kind = c.req.param('kind') as 'post' | 'reply';
  const id = c.req.param('id');
  const index = parseInt(c.req.query('index') || c.req.param('index') || '0');

  try {
    const result = await feedPostsService.getPhotoBytes(kind, id, index);
    if (!result) {
      return c.json({ error: { message: 'Photo not found' } }, 404);
    }
    c.header('Content-Type', result.mime);
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    c.header('Vary', 'Accept-Encoding');
    return c.body(result.buffer);
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

export default {
  listFeed,
  listByUser,
  getPost,
  createPost,
  updatePost,
  getEditHistory,
  deletePost,
  addReaction,
  removeReaction,
  addReply,
  getReplies,
  deleteReply,
  getPhoto,
};
