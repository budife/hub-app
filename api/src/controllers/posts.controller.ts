import { Context } from 'hono';
import postsService from '../services/posts.service';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const UPLOAD_DIR = process.env.UPLOAD_DIR || '/data/uploads/posts';

async function ensureUploadDir(postId: string) {
  const dir = join(UPLOAD_DIR, postId);
  await mkdir(dir, { recursive: true });
  return dir;
}

async function saveUploadedFiles(postId: string, files: File[]): Promise<string[]> {
  const dir = await ensureUploadDir(postId);
  const savedPaths: string[] = [];
  for (const file of files) {
    const ext = file.name.split('.').pop() || 'bin';
    const filename = `${randomUUID()}.${ext}`;
    const filepath = join(dir, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(filepath, buffer);
    savedPaths.push(`/uploads/posts/${postId}/${filename}`);
  }
  return savedPaths;
}

function getUserId(c: Context) {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

async function list(c: Context) {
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
  
  console.error('CREATE body keys:', Object.keys(body));
  console.error('CREATE body dateKey:', body.dateKey, body.date_key);
  console.error('CREATE body title:', body.title);
  console.error('CREATE body photos:', body.photos);
  console.error('CREATE body photos type:', typeof body.photos);
  if (body.photos) {
    console.error('CREATE body photos keys:', Object.keys(body.photos));
    console.error('CREATE body photos constructor:', body.photos.constructor?.name);
  }
  console.error('CREATE body startTime:', body.startTime);
  console.error('CREATE body endTime:', body.endTime);
  console.error('CREATE body allDay:', body.allDay);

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
  
  // Handle photos
  const photoFiles: File[] = [];
  const photosField: any = body.photos;
  if (photosField) {
    if (Array.isArray(photosField)) {
      for (const f of photosField) {
        console.error('CREATE photo item:', f, typeof f, f instanceof File, f?.constructor?.name);
        if (f instanceof File) photoFiles.push(f);
      }
    } else if (photosField instanceof File) {
      photoFiles.push(photosField);
    } else if (typeof photosField === 'object' && photosField !== null && 'size' in photosField) {
      // Handle case where File-like object is returned
      console.error('CREATE treating as file-like:', photosField);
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
  
  console.error('UPDATE body keys:', Object.keys(body));
  console.error('UPDATE body startTime:', body.startTime);
  console.error('UPDATE body endTime:', body.endTime);
  console.error('UPDATE body allDay:', body.allDay);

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

  // Handle photos
  const photoFiles: File[] = [];
  const photosField = body.photos;
  if (photosField) {
    if (Array.isArray(photosField)) {
      for (const f of photosField) if (f instanceof File) photoFiles.push(f);
    } else if (photosField instanceof File) {
      photoFiles.push(photosField);
    }
  }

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

  // Save new uploaded photos
  if (photoFiles.length > 0) {
    const photoPaths = await saveUploadedFiles(id, photoFiles);
    updateBody.photos = photoPaths;
  }

  const result = await postsService.updatePost(user.sub, id, updateBody, user.role);
  return c.json(result);
}

async function remove(c: Context) {
  const user = c.get('user') as any;
  const id = c.req.param('id');
  await postsService.deletePost(user.sub, id);
  return c.json({ message: 'Post deleted successfully' });
}

export { list, getById, create, update, remove };
export default { list, getById, create, update, remove };
