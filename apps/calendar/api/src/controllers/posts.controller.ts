import { Context } from 'hono';
import postsService from '../services/posts.service';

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
  const body = await c.req.json().catch(() => ({}));
  const result = await postsService.createPost(user.sub, body);
  return c.json(result, 201);
}

async function update(c: Context) {
  const user = c.get('user') as any;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const result = await postsService.updatePost(user.sub, id, body, user.role);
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
