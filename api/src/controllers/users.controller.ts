import { Context } from 'hono';
import usersRepo from '../repositories/users.repository';

export async function getPublicProfile(c: Context) {
  const username = c.req.param('username');
  const user = await usersRepo.findByUsername(username);
  if (!user) {
    return c.json(
      { error: { code: 'NOT_FOUND', message: 'User not found' } },
      404
    );
  }
  return c.json({
    data: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      bio: user.bio,
      createdAt: user.created_at,
    },
  });
}

export default { getPublicProfile };
