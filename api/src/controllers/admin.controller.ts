import { Context } from 'hono';
import userApprovalsRepo from '../repositories/user-approvals.repository';
import usersRepo from '../repositories/users.repository';
import refreshTokensRepo from '../repositories/refresh-tokens.repository';
import { avatarRef } from '../utils/media';
import { db } from '../db/drizzle';
import { users } from '../db/schema/users';
import { notifications } from '../db/schema/notifications';
import { userApprovals } from '../db/schema/user-approvals';
import { feedPosts } from '../db/schema/feed-posts';
import { feedReplies } from '../db/schema/feed-replies';
import { moments } from '../db/schema/moments';
import { postReactions } from '../db/schema/post-reactions';
import { eq, inArray } from 'drizzle-orm';

function getUserId(c: Context) {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

function getUserRole(c: Context) {
  const user = c.get('user') as any;
  return user ? user.role : null;
}

async function listPending(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvals = await userApprovalsRepo.findPending();
  return c.json({ data: approvals });
}

async function approveUser(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvalId = c.req.param('id');

  try {
    const approval = await userApprovalsRepo.updateStatus(
      approvalId,
      'approved',
      userId
    );

    if (!approval) {
      return c.json(
        { error: { message: 'Approval not found' } },
        404
      );
    }

    // Update user approval_status
    await usersRepo.updateApprovalStatus(approval.userId, 'active');

    return c.json({ data: approval });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function rejectUser(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvalId = c.req.param('id');
  const body = await c.req.json();
  const { reason } = body;

  try {
    // Set status to rejected
    const approval = await userApprovalsRepo.updateStatus(
      approvalId,
      'rejected',
      userId
    );

    if (!approval) {
      return c.json(
        { error: { message: 'Approval not found' } },
        404
      );
    }

    // Update user approval_status
    await usersRepo.updateApprovalStatus(approval.userId, 'rejected');

    return c.json({ data: approval });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function resetUserPassword(c: Context) {
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  try {
    // Route is /users/:id/reset-password — the path param is authoritative.
    // Keep the body fallback for older clients that only sent { userId }.
    const body = await c.req.json().catch(() => ({} as any));
    const userId = c.req.param('id') || body?.userId;

    if (!userId) {
      return c.json(
        { error: { message: 'userId is required' } },
        400
      );
    }

    const user = await usersRepo.findById(userId);
    if (!user) {
      return c.json(
        { error: { message: 'User not found' } },
        404
      );
    }

    // Generate & store reset token
    const crypto = await import('crypto');
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000);
    
    // Helper to hash token (same as in auth.service)
    const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
    
    await usersRepo.setResetToken(userId, hashToken(resetToken), resetTokenExpiry);

    const config = await import('../config/env').then(m => m.default);
    
    const response: any = {
      message: 'Password reset token generated',
      userId,
      username: user.username,
      email: user.email,
      resetUrl: `${config.frontendUrl}/reset-password?token=${resetToken}`,
      resetExpiresAt: resetTokenExpiry.toISOString(),
    };

    if (config.isDev) {
      response.dev_resetUrl = `${config.frontendUrl}/reset-password?token=${resetToken}`;
      response.dev_expiresAt = resetTokenExpiry.toISOString();
    }

    return c.json({ data: response });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function listUsers(c: Context) {
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  try {
    const allUsers = await usersRepo.findAll();
    
    // Strip password hashes from response
    const sanitized = allUsers.map((u) => ({
      id: u.id,
      username: u.username,
      display_name: u.display_name,
      email: u.email,
      role: u.role,
      avatar_url: avatarRef(u.id, u.avatar_url),
      bio: u.bio,
      is_active: u.is_active,
      approval_status: u.approval_status || 'active',
      last_login_at: u.last_login_at,
      created_at: u.created_at,
    }));

    return c.json({ data: sanitized });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

// Resolve a target user id from :id, rejecting malformed/unknown ids.
async function loadTarget(c: Context) {
  const id = c.req.param('id');
  const target = await usersRepo.findById(id);
  return { id, target };
}

async function banUser(c: Context) {
  const actorId = getUserId(c);
  if (getUserRole(c) !== 'admin') {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Admin only' } }, 403);
  }
  const { id, target } = await loadTarget(c);
  if (!target) return c.json({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404);
  if (id === actorId) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa memblokir akun sendiri' } }, 403);
  }
  try {
    await usersRepo.updateApprovalStatus(id, 'banned');
    await db.update(users).set({ isActive: false, updatedAt: new Date() }).where(eq(users.id, id));
    // Revoke every active session so the user is logged out immediately.
    await refreshTokensRepo.revokeAllForUser(id);
    return c.json({ data: { id, approvalStatus: 'banned' } });
  } catch (err: any) {
    return c.json({ error: { message: err.message } }, err.statusCode || 400);
  }
}

async function unbanUser(c: Context) {
  if (getUserRole(c) !== 'admin') {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Admin only' } }, 403);
  }
  const { id, target } = await loadTarget(c);
  if (!target) return c.json({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404);
  try {
    await usersRepo.updateApprovalStatus(id, 'active');
    await db.update(users).set({ isActive: true, updatedAt: new Date() }).where(eq(users.id, id));
    return c.json({ data: { id, approvalStatus: 'active' } });
  } catch (err: any) {
    return c.json({ error: { message: err.message } }, err.statusCode || 400);
  }
}

async function kickUser(c: Context) {
  const actorId = getUserId(c);
  if (getUserRole(c) !== 'admin') {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Admin only' } }, 403);
  }
  const { id, target } = await loadTarget(c);
  if (!target) return c.json({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404);
  if (id === actorId) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa mengeluarkan akun sendiri' } }, 403);
  }
  try {
    // Force every active session to end; the account itself stays valid.
    await refreshTokensRepo.revokeAllForUser(id);
    return c.json({ data: { id, kicked: true } });
  } catch (err: any) {
    return c.json({ error: { message: err.message } }, err.statusCode || 400);
  }
}

async function deleteUser(c: Context) {
  const actorId = getUserId(c);
  if (getUserRole(c) !== 'admin') {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Admin only' } }, 403);
  }
  const { id, target } = await loadTarget(c);
  if (!target) return c.json({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404);
  if (id === actorId) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Tidak bisa menghapus akun sendiri' } }, 403);
  }
  try {
    await refreshTokensRepo.revokeAllForUser(id);
    // Delete dependent data first (no FKs on these tables, orphans otherwise).
    await db.transaction(async (tx) => {
      await tx.delete(notifications).where(eq(notifications.userId, id));
      await tx.delete(userApprovals).where(eq(userApprovals.userId, id));
      await tx.delete(postReactions).where(
        inArray(postReactions.postId, db.select({ id: feedPosts.id }).from(feedPosts).where(eq(feedPosts.userId, id)))
      );
      const postIds = await tx
        .select({ id: feedPosts.id })
        .from(feedPosts)
        .where(eq(feedPosts.userId, id));
      await tx.delete(feedReplies).where(inArray(feedReplies.postId, postIds.map((p) => p.id)));
      await tx.delete(feedPosts).where(eq(feedPosts.userId, id));
      await tx.delete(moments).where(eq(moments.userId, id));
      await tx.delete(users).where(eq(users.id, id));
    });
    return c.json({ data: { id, deleted: true } });
  } catch (err: any) {
    return c.json({ error: { message: err.message } }, err.statusCode || 400);
  }
}

export default {
  listPending,
  approveUser,
  rejectUser,
  resetUserPassword,
  listUsers,
  banUser,
  unbanUser,
  kickUser,
  deleteUser,
};
