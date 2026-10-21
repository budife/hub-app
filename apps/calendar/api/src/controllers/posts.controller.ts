import postsService from '../services/posts.service';

function getUserId(req) {
  return req.user ? req.user.sub : null;
}

async function list(req, res) {
  const result = await postsService.listPosts(getUserId(req), req.query);
  res.json(result);
}

async function getById(req, res) {
  const result = await postsService.getPost(getUserId(req), req.params.id);
  res.json(result);
}

async function create(req, res) {
  const result = await postsService.createPost(req.user.sub, req.body);
  res.status(201).json(result);
}

async function update(req, res) {
  const result = await postsService.updatePost(req.user.sub, req.params.id, req.body, req.user.role);
  res.json(result);
}

async function remove(req, res) {
  await postsService.deletePost(req.user.sub, req.params.id);
  res.json({ message: 'Post deleted successfully' });
}

export { list, getById, create, update, remove };
export default { list, getById, create, update, remove };
