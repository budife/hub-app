import postsRepo from '../repositories/posts.repository';
import feedPostsRepo from '../repositories/feed-posts.repository';
import { notifyPostCreated } from './notifications.service';
import { parseDataUrl, momentPhotosRef } from '../utils/media';

// Drizzle returns camelCase; legacy clients expect snake_case. Emit both.
// Photos are rewritten to cached URLs so list payloads never carry base64.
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
    is_plan: row.isPlan,
    plan_status: row.planStatus,
    completed_at: row.completedAt,
    track_from_post: row.trackFromPost,
    checklist: row.checklist || [],
    photos: momentPhotosRef(row.id, row.photos),
  };
}

const PLAN_STATUSES = ['idea', 'scheduled', 'done', 'posted'];

function assertPlanStatus(value) {
  if (value !== undefined && value !== null && !PLAN_STATUSES.includes(value)) {
    const err = new Error('planStatus must be one of: idea, scheduled, done, posted');
    (err as any).statusCode = 400;
    throw err;
  }
}

function assertChecklist(value) {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value)) {
    const err = new Error('checklist must be an array');
    (err as any).statusCode = 400;
    throw err;
  }
}

async function listUpcoming(userId, limit) {
  const paginatedLimit = Math.min(parseInt(limit, 10) || 5, 50);
  if (!userId) {
    const err = new Error('Auth required');
    (err as any).statusCode = 401;
    throw err;
  }
  const rows = await postsRepo.findUpcomingForMember(paginatedLimit);
  return { data: rows.map(serialize), pagination: { limit: paginatedLimit, count: rows.length } };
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

async function getPhotoBytes(momentId: string, index: number) {
  const post = await postsRepo.findById(momentId);
  if (!post) return null;
  const photos: any[] = Array.isArray(post.photos) ? post.photos : [];
  if (index < 0 || index >= photos.length) return null;
  const photo = photos[index];
  if (typeof photo !== 'string') return null;
  const parsed = parseDataUrl(photo);
  if (!parsed) return null;
  return { mime: parsed.mime, buffer: parsed.buffer };
}

async function createPost(userId, body) {
  const dateKey = body.dateKey || body.date_key;
  const { title, content, lovedBy, visibility, rating, review, location, photos, startTime, endTime, allDay, isPlan, planStatus, tags, checklist, trackFromPost } = body;

  if (!title) {
    const err = new Error('title is required');
    (err as any).statusCode = 400;
    throw err;
  }
  assertPlanStatus(planStatus);
  assertChecklist(checklist);
  if (!isPlan && !dateKey) {
    const err = new Error('dateKey is required for scheduled moments');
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
    isPlan: !!isPlan,
    planStatus: planStatus || (dateKey ? 'scheduled' : 'idea'),
    tags: tags || null,
    checklist: checklist || [],
    trackFromPost: trackFromPost || null,
  });
  return { data: serialize(post) };
}

async function updatePost(userId, postId, body, role) {
  const { title, content, lovedBy, pinned, visibility, rating, review, location, photos, startTime, endTime, allDay, dateKey, isPlan, planStatus, tags, checklist, completedAt, trackFromPost } = body;
  assertPlanStatus(planStatus);
  assertChecklist(checklist);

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

  const payload: any = { title, content, lovedBy, pinned, visibility, rating, review, location, photos, startTime, endTime, allDay, dateKey, isPlan, planStatus, tags, checklist, completedAt, trackFromPost };
  if (planStatus === 'done' && completedAt === undefined) payload.completedAt = new Date();
  if ((planStatus === 'idea' || planStatus === 'scheduled') && completedAt === undefined) payload.completedAt = null;

  const post = isAdmin && !isOwner
    ? await postsRepo.updateAny(postId, userId, payload)
    : await postsRepo.update(postId, userId, payload);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  if (Array.isArray(photos) && photos.some((p: any) => typeof p === 'string' && p.startsWith('data:'))) {
    // Inline data URLs are stored as-is in the DB (posts still accept them);
    // read responses are rewritten to cached URLs by serialize().
  }
  return { data: serialize(post) };
}

async function deletePost(userId: string, postId: string, role?: string) {
  const existing = await postsRepo.findById(postId);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  const isAdmin = role === 'admin';
  if (existing.userId !== userId && !isAdmin) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const post = isAdmin && existing.userId !== userId
    ? await postsRepo.softDeleteAny(postId, userId)
    : await postsRepo.softDelete(postId, userId);
  if (!post) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  // Deleting a moment that mirrors a feed post removes the mirror too.
  if (existing.trackFromPost) {
    try {
      await feedPostsRepo.softDelete(existing.trackFromPost, userId);
    } catch (err) {
      console.error('delete mirror feed post failed:', err);
    }
  }
}

async function createPlan(userId, body) {
  const { title, content, planStatus, dateKey, tags, checklist, location, trackFromPost, photos } = body;
  return createPost(userId, {
    title,
    content: content || null,
    dateKey: dateKey || null,
    visibility: 'public',
    isPlan: true,
    planStatus,
    tags: tags || null,
    checklist: checklist || [],
    location: location || null,
    photos: photos || [],
    trackFromPost: trackFromPost || null,
  });
}

// Track feed post -> calendar: create a moment mirroring the post, or update the
// existing one when the post is edited. Best-effort: a calendar failure must not
// roll back the feed post.
async function syncPostToCalendar(userId, feedPost, mode: 'create' | 'update') {
  try {
    const mention = feedPost.placeMention ? feedPost.placeMention.replace(/^@/, '') : '';
    const location = feedPost.placeName || mention || null;
    const dateKey = (feedPost.createdAt instanceof Date ? feedPost.createdAt.toISOString() : String(feedPost.createdAt)).slice(0, 10);
    const content = feedPost.content || '';
    const title = content.split('\n')[0].trim().slice(0, 80) || (mention ? `Momen di ${mention}` : 'Momen');
    if (mode === 'update') {
      const existing = await postsRepo.findByTrackFromPost(feedPost.id);
      if (existing) {
        await postsRepo.update(existing.id, userId, {
          title: mention ? `@${mention}` : existing.title || 'Momen',
          content: content || existing.content,
          location,
        });
        return;
      }
    }
    await postsRepo.create(userId, {
      dateKey,
      title,
      content,
      visibility: 'public',
      location,
      photos: (feedPost.photos || []).map((p: any, i: number) => `/api/feed/photos/post/${feedPost.id}/${i}`),
      isPlan: false,
      planStatus: 'scheduled',
      trackFromPost: feedPost.id,
    });
  } catch (err) {
    console.error('sync feed->calendar failed for post', feedPost?.id, err);
  }
}

async function postMomentToFeed(userId, postId) {
  const moment = await postsRepo.findById(postId);
  if (!moment || moment.userId !== userId) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const place = moment.location ? moment.location.replace(/^@/, '') : '';
  const summary = [moment.title, moment.content || moment.review || ''].filter(Boolean).join('\n\n').trim();
  const content = place && !summary.includes(`@${place}`) ? `${summary}\n\n@${place}`.trim() : summary;

  const feedPost = await feedPostsRepo.create(userId, {
    content: content || moment.title,
    photos: moment.photos || [],
    placeId: moment.locationPlaceId || null,
    placeMention: place ? `@${place}` : null,
    trackToCalendar: true,
  });

  await postsRepo.update(postId, userId, {
    planStatus: 'posted',
    trackFromPost: feedPost.id,
    completedAt: new Date(),
  });

  try {
    await notifyPostCreated(userId, feedPost);
  } catch (err) {
    console.error('notify post failed:', err);
  }

  return { data: feedPost, moment: serialize(await postsRepo.findById(postId)) };
}

async function listCalendar(userId, limit) {
  const rows = await postsRepo.findAllForCalendar(Math.min(parseInt(limit, 10) || 500, 1000));
  return { data: rows.map(serialize), pagination: { limit: 500, count: rows.length } };
}

export { listPosts, getPost, createPost, updatePost, deletePost, listUpcoming, listCalendar, createPlan, syncPostToCalendar, postMomentToFeed, getPhotoBytes };
export default { listPosts, getPost, createPost, updatePost, deletePost, listUpcoming, listCalendar, createPlan, syncPostToCalendar, postMomentToFeed, getPhotoBytes };
