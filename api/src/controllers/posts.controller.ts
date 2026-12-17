import { Context } from 'hono';
import postsService from '../services/posts.service';
import postsRepo from '../repositories/posts.repository';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const UPLOAD_DIR = process.env.UPLOAD_DIR || '/data/uploads/posts';
const MAX_PHOTO_BYTES = 25 * 1024 * 1024; // 25MB per file

// Magic bytes sniffing: return canonical ext or null if not a recognized image.
function sniffImageExt(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.length >= 6 &&
      buf.subarray(0, 3).toString('ascii') === 'GIF' &&
      buf[3] === 0x38 && buf[4] === 0x61) return 'gif';
  return null;
}

// Reject non-image buffers (e.g. .php, .exe) by magic bytes only — filename ignored.
function assertImageBuffer(buf: Buffer) {
  const ext = sniffImageExt(buf);
  if (!ext) {
    const err = new Error('File is not a valid image');
    (err as any).statusCode = 415;
    throw err;
  }
  return ext;
}

async function ensureUploadDir(postId: string) {
  const dir = join(UPLOAD_DIR, postId);
  await mkdir(dir, { recursive: true });
  return dir;
}

async function saveUploadedFiles(postId: string, files: (File | string)[]): Promise<string[]> {
  const dir = await ensureUploadDir(postId);
  const savedPaths: string[] = [];
  for (const file of files) {
    // Accept File object OR base64 string (data URL or plain base64)
    let buffer: Buffer;
    if (typeof file === 'string') {
      // Accept both "data:image/png;base64,xyz" and plain base64
      const base64 = file.startsWith('data:') ? file.split(',')[1] : file;
      buffer = Buffer.from(base64, 'base64');
    } else {
      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
    }
    if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
      const err = new Error('File too large or empty (max 25MB)');
      (err as any).statusCode = 413;
      throw err;
    }
    // Magic-bytes-only validation: filename/mimetype ignored (spoofable).
    const ext = assertImageBuffer(buffer);
    const filename = `${randomUUID()}.${ext}`;
    const filepath = join(dir, filename);
    await writeFile(filepath, buffer);
    savedPaths.push(`/uploads/posts/${postId}/${filename}`);
  }
  return savedPaths;
}

function getUserId(c: Context) {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

function parseChecklist(raw: any) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function bool(raw: any): boolean | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  return raw === true || raw === 'true';
}

async function listCalendar(c: Context) {
  const result = await postsService.listCalendar(getUserId(c), c.req.query('limit'));
  return c.json({ data: result.data, pagination: result.pagination });
}

async function list(c: Context) {
  if (c.req.query('upcoming') === '1') {
    const result = await postsService.listUpcoming(getUserId(c), c.req.query('limit'));
    return c.json(result);
  }
  const result = await postsService.listPosts(getUserId(c), c.req.query());
  return c.json(result);
}

async function getById(c: Context) {
  const id = c.req.param('id');
  const result = await postsService.getPost(getUserId(c), id);
  return c.json(result);
}

async function create(c: Context) {
  const user = c.get('user') as any;
  const body = await c.req.parseBody();

  // Extract form fields
  const dateKey = body.dateKey || body.date_key;
  const title = body.title;
  const content = body.content;
  const lovedBy = body.lovedBy;
  const visibility = body.visibility;
  const rating = body.rating ? parseInt(body.rating as string, 10) : null;
  const review = body.review;
  const location = body.location;
  const startTime = body.startTime || null;
  const endTime = body.endTime || null;
  const allDay = String(body.allDay) === 'true';
  const isPlan = bool(body.isPlan) ?? false;
  const planStatus = (body.planStatus as string) || (isPlan ? (dateKey ? 'scheduled' : 'idea') : undefined);
  const tags = (body.tags as string) || null;
  const checklist = parseChecklist(body.checklist);

  // Wall guard: users may only create posts in their own space.
  const wallUserId = (body.wall_user_id as string) || (body.wallUserId as string) || null;
  const targetUserId = (body.target_user_id as string) || (body.targetUserId as string) || null;
  if (wallUserId && wallUserId !== user.sub) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa menulis di profil user lain' } }, 403);
  }
  if (targetUserId && targetUserId !== user.sub) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa menulis di profil user lain' } }, 403);
  }
  
  // Handle photos
  const photoFiles: (File | string)[] = [];
  const photosField: any = body.photos;
  if (photosField) {
    if (Array.isArray(photosField)) {
      for (const f of photosField) {
        if (typeof f === 'string') photoFiles.push(f); // base64 string
        else if (f instanceof File) photoFiles.push(f);
      }
    } else if (typeof photosField === 'string') {
      photoFiles.push(photosField); // base64 string
    } else if (photosField instanceof File) {
      photoFiles.push(photosField);
    } else if (typeof photosField === 'object' && photosField !== null && 'size' in photosField) {
      // File-like object
      photoFiles.push(photosField);
    }
  }

  // Create post first to get ID
  const postResult = await postsService.createPost(user.sub, {
    dateKey,
    title,
    content: content || null,
    lovedBy: lovedBy || null,
    visibility: visibility || 'public',
    rating,
    review: review || null,
    location: location || null,
    photos: [],
startTime,
    endTime,
    allDay,
    isPlan,
    planStatus,
    tags,
    checklist,
  });
  const postId = postResult.data.id;

  // Save uploaded photos
  const photoPaths = await saveUploadedFiles(postId, photoFiles);
  
  // Update post with photo paths
  if (photoPaths.length > 0) {
    const updatedPost = await postsService.updatePost(user.sub, postId, { photos: photoPaths }, user.role);
    return c.json(updatedPost, 201);
  }

  return c.json(postResult, 201);
}

async function update(c: Context) {
  const user = c.get('user') as any;
  const id = c.req.param('id');
  const body = await c.req.parseBody();

  // Extract form fields
  const title = body.title;
  const content = body.content;
  const lovedBy = body.lovedBy;
  const pinned = body.pinned === 'true';
  const visibility = body.visibility;
  const rating = body.rating ? parseInt(body.rating as string, 10) : undefined;
  const review = body.review;
  const location = body.location;
  const startTime = body.startTime || null;
  const endTime = body.endTime || null;
  const allDay = String(body.allDay) === 'true';
  const dateKey = (body.dateKey as string) || (body.date_key as string);
  const isPlan = bool(body.isPlan);
  const planStatus = (body.planStatus as string) || undefined;
  const tags = (body.tags as string) ?? null;
  const checklist = parseChecklist(body.checklist);
  const completedAt = body.completedAt === undefined || body.completedAt === '' ? null : new Date(body.completedAt as string);

  // Fetch existing post to get current photos (needed for keepPhotoIndices logic)
  const existing = await postsRepo.findById(id);
  if (!existing) {
    const err = new Error('Post not found');
    (err as any).statusCode = 404;
    throw err;
  }
  const existingPhotos = existing.photos || [];

  // Parse keepPhotoIndices (comma-separated indices of existing photos to keep)
  // - undefined/null: keep all existing (backward compat)
  // - empty string: drop all existing
  // - comma-separated numbers: keep only those indices
  const keepIndicesRaw = body.keepPhotoIndices as string | undefined;
  let keptPhotos: string[];
  if (keepIndicesRaw === undefined) {
    keptPhotos = existingPhotos;
  } else if (keepIndicesRaw === '') {
    keptPhotos = [];
  } else {
    const keepIndices = keepIndicesRaw.split(',').map(Number).filter(n => !isNaN(n));
    keptPhotos = existingPhotos.filter((_, i) => keepIndices.includes(i));
  }

  // Handle new uploaded photos
  const photoFiles: (File | string)[] = [];
  const photosField = body.photos;
  if (photosField) {
    if (Array.isArray(photosField)) {
      for (const f of photosField) {
        if (typeof f === 'string') photoFiles.push(f); // base64 string
        else if (f instanceof File) photoFiles.push(f);
      }
    } else if (typeof photosField === 'string') {
      photoFiles.push(photosField); // base64 string
    } else if (photosField instanceof File) {
      photoFiles.push(photosField);
    }
  }

  // Save new uploaded photos
  const newPhotoPaths = photoFiles.length > 0 ? await saveUploadedFiles(id, photoFiles) : [];

  // Combine kept existing photos + new photos
  const combinedPhotos = [...keptPhotos, ...newPhotoPaths];

  // Update post with form fields
  const updateBody: any = {};
  if (title !== undefined) updateBody.title = title;
  if (content !== undefined) updateBody.content = content;
  if (lovedBy !== undefined) updateBody.lovedBy = lovedBy;
  if (pinned !== undefined) updateBody.pinned = pinned;
  if (visibility !== undefined) updateBody.visibility = visibility;
  if (rating !== undefined) updateBody.rating = rating;
  if (review !== undefined) updateBody.review = review;
  if (location !== undefined) updateBody.location = location;
  if (startTime !== undefined) updateBody.startTime = startTime;
  if (endTime !== undefined) updateBody.endTime = endTime;
  if (allDay !== undefined) updateBody.allDay = allDay;
  if (dateKey !== undefined) updateBody.dateKey = dateKey;
  if (isPlan !== undefined) updateBody.isPlan = isPlan;
  if (planStatus !== undefined) updateBody.planStatus = planStatus;
  if (tags !== undefined) updateBody.tags = tags;
  if (checklist !== undefined) updateBody.checklist = checklist;
  if (body.completedAt !== undefined) updateBody.completedAt = completedAt;
  // Always set photos to combined array (allows clearing all photos)
  updateBody.photos = combinedPhotos;

  const result = await postsService.updatePost(user.sub, id, updateBody, user.role);
  return c.json(result);
}

async function postToFeed(c: Context) {
  const user = c.get('user') as any;
  const id = c.req.param('id');
  const result = await postsService.postMomentToFeed(user.sub, id);
  return c.json(result);
}

async function remove(c: Context) {
  const user = c.get('user') as any;
  const id = c.req.param('id');
  await postsService.deletePost(user.sub, id, user.role);
  return c.json({ message: 'Post deleted successfully' });
}

// Serve a moment photo stored inline as a data URL. Cached immutably so the
// browser downloads it once instead of re-parsing base64 on every request.
async function getPhoto(c: Context) {
  const id = c.req.param('id');
  const index = parseInt(c.req.param('index') || '0', 10);
  const result = await postsService.getPhotoBytes(id, index);
  if (!result) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Photo not found' } }, 404);
  }
  c.header('Content-Type', result.mime);
  c.header('Cache-Control', 'public, max-age=31536000, immutable');
  return c.body(new Uint8Array(result.buffer));
}

export { list, listCalendar, getById, create, update, remove, postToFeed, getPhoto };
export default { list, listCalendar, getById, create, update, remove, postToFeed, getPhoto };
