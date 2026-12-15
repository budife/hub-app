import { Context } from 'hono';
import usersRepo from '../repositories/users.repository';
import { parseDataUrl } from '../utils/media';
import authenticate from '../middleware/authenticate';
import relationshipsService from '../services/relationships.service';

export async function getPublicProfile(c: Context) {
  const username = c.req.param('username');
  const user = await usersRepo.findByUsername(username);
  if (!user) {
    return c.json(
      { error: { code: 'NOT_FOUND', message: 'User not found' } },
      404
    );
  }
  const coverUrl = user.cover_url
    ? (user.cover_url.startsWith('data:') ? `/api/users/cover/${user.id}` : user.cover_url)
    : null;
  const me = c.get('user') as any;
  const viewerId = me?.sub || null;

  const isOwner = user.id === viewerId;
  const isReceiver = user.partner_user_id === viewerId;
  const pending = user.relationship_status === 'pending_partner';
  const active = ['in_relationship', 'engaged', 'married', 'complicated'].includes(user.relationship_status);

  let partnerView: any = null;
  if ((pending && (isOwner || isReceiver)) || active) {
    if (user.partner_user_id) {
      // Pending: owner sees the chosen partner, receiver sees the requester (this user).
      const p = pending && isReceiver ? user : await usersRepo.findById(user.partner_user_id);
      if (p) {
        partnerView = {
          id: p.id,
          username: p.username,
          displayName: p.display_name,
          avatarUrl: p.avatar_url ? (p.avatar_url.startsWith('data:') ? `/api/users/avatar/${p.id}` : p.avatar_url) : null,
        };
      }
    }
  }
  const relationship = buildRelationshipView({ ...user, partnerUsername: partnerView?.username, partnerDisplayName: partnerView?.displayName, partnerAvatarUrl: partnerView?.avatarUrl }, viewerId);
  if (pending) {
    relationship.partner = partnerView;
    relationship.pending = true;
  }

  return c.json({
    data: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      avatarUrl: user.avatar_url ? (user.avatar_url.startsWith('data:') ? `/api/users/avatar/${user.id}` : user.avatar_url) : null,
      coverUrl,
      coverColor: user.cover_color,
      bio: user.bio,
      createdAt: user.created_at,
      relationship,
    },
  });
}

export async function searchUsers(c: Context) {
  const q = (c.req.query('q') || '').trim();
  const me = c.get('user') as any;
  const viewerId = me?.sub || '';
  if (q.length < 2) return c.json({ data: [] });
  const rows = await usersRepo.searchUsers(q, viewerId || '00000000-0000-0000-0000-000000000000', 12);
  return c.json({ data: rows });
}

export async function acceptRelationship(c: Context) {
  const me = c.get('user') as any;
  if (!me) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);
  const body = await c.req.json().catch(() => ({}));
  const target = String(body?.username || '');
  if (!target) return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Username required' } }, 400);
  try {
    const type = await relationshipsService.acceptRelationship(me.sub, target);
    return c.json({ ok: true, relationship: type });
  } catch (e: any) {
    const code = e?.statusCode || 500;
    return c.json({ error: { code: code >= 400 && code < 500 ? 'REQUEST_ERROR' : 'ERROR', message: e.message } }, code >= 400 && code < 500 ? code : 500);
  }
}

export async function rejectRelationship(c: Context) {
  const me = c.get('user') as any;
  if (!me) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);
  const body = await c.req.json().catch(() => ({}));
  const target = String(body?.username || '');
  if (!target) return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Username required' } }, 400);
  try {
    const type = await relationshipsService.rejectRelationship(me.sub, target);
    return c.json({ ok: true, relationship: type });
  } catch (e: any) {
    const code = e?.statusCode || 500;
    return c.json({ error: { code: 'REQUEST_ERROR', message: e.message } }, code >= 400 && code < 500 ? code : 500);
  }
}

export async function getCover(c: Context) {
  const userId = c.req.param('userId');
  const user = await usersRepo.findById(userId);
  const cover = user?.cover_url;
  if (!cover || !cover.startsWith('data:')) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Cover not found' } }, 404);
  }
  const parsed = parseDataUrl(cover);
  if (!parsed) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Cover not found' } }, 404);
  }
  c.header('Content-Type', parsed.mime);
  c.header('Cache-Control', 'public, max-age=86400');
  return c.body(new Uint8Array(parsed.buffer));
}

// Serve a user avatar stored inline as a data URL. Cacheable: the URL is
// keyed by user id, so browsers fetch the bytes once per session.
export async function getAvatar(c: Context) {
  const userId = c.req.param('userId');
  const user = await usersRepo.findById(userId);
  const avatar = user?.avatar_url;
  if (!avatar || !avatar.startsWith('data:')) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Avatar not found' } }, 404);
  }
  const parsed = parseDataUrl(avatar);
  if (!parsed) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Avatar not found' } }, 404);
  }
  c.header('Content-Type', parsed.mime);
  c.header('Cache-Control', 'public, max-age=86400');
  return c.body(new Uint8Array(parsed.buffer));
}


function buildRelationshipView(user: any, viewerId: string | null) {
  const isOwner = viewerId === user.id;
  const isPartner = !!user.partner_user_id && user.partner_user_id === viewerId;
  const active = ['in_relationship', 'engaged', 'married', 'complicated'].includes(user.relationship_status);
  const pending = user.relationship_status === 'pending_partner';

  // Public profile: only show active relationship with partner info.
  // Owner sees pending state without partner name publicly.
  if (pending) {
    if (isOwner) {
      return { status: 'pending_partner', partner: null, since: null, pending: true };
    }
    return { status: 'pending_partner', partner: null, since: null, pending: true };
  }
  if (!active) {
    return { status: user.relationship_status, partner: null, since: null, pending: false };
  }
  // Active with confirmed partner
  const partner = user.partner_user_id ? {
    id: user.partner_user_id,
    username: user.partnerUsername || '',
    displayName: user.partnerDisplayName || '',
    avatarUrl: user.partnerAvatarUrl || null,
  } : null;
  return { status: user.relationship_status, partner, since: user.partner_since, pending: false };
}

export default { getPublicProfile, getAvatar, getCover, searchUsers, acceptRelationship, rejectRelationship };
