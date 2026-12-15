import usersRepo from '../repositories/users.repository';
import notificationsRepo from '../repositories/notifications.repository';
import { sendTo } from '../realtime/hub';
import { avatarRef } from '../utils/media';

export const REQUESTABLE_STATUSES = ['in_relationship', 'engaged', 'married'] as const;
export const PUBLIC_STATUSES = ['single', 'in_relationship', 'engaged', 'married', 'complicated'] as const;

type RequestableStatus = (typeof REQUESTABLE_STATUSES)[number];
type PublicStatus = (typeof PUBLIC_STATUSES)[number];

function err(statusCode: number, message: string) {
  const e = new Error(message);
  (e as any).statusCode = statusCode;
  return e;
}

function isUuid(v: string): boolean {
  return /^[0-9a-fA-F-]{36}$/.test(v);
}

async function notify(userId: string, actorId: string, type: string, partnerUserId: string | null) {
  if (userId === actorId) return;
  try {
    const id = await notificationsRepo.create({ userId, actorId, type, partnerUserId });
    if (!id) return;
    const actor = await usersRepo.findById(actorId);
    sendTo(userId, 'notification', {
      id,
      type,
      postId: null,
      replyId: null,
      partnerUserId,
      read: false,
      createdAt: new Date().toISOString(),
      actor: actor
        ? {
            id: actor.id,
            username: actor.username,
            displayName: actor.display_name,
            avatarUrl: avatarRef(actor.id, actor.avatar_url ?? null),
          }
        : null,
    });
  } catch (e) {
    console.error('Relationship notification failed:', e);
  }
}

/** Clear the partner link on both sides. Side with an unwanted active status goes back to single. */
async function unlinkBoth(a: any, b: any) {
  await usersRepo.updateRelationship(a.id, {
    relationshipStatus: 'single',
    partnerUserId: null,
    partnerSince: null,
    partnerRequestType: null,
    partnerRequestSince: null,
  });
  await usersRepo.updateRelationship(b.id, {
    relationshipStatus: 'single',
    partnerUserId: null,
    partnerSince: null,
    partnerRequestType: null,
    partnerRequestSince: null,
  });
}

/**
 * Set the caller's relationship status.
 * - 'none' | 'single' | 'complicated' clears any existing link (both sides) and notifies a former partner.
 * - Requestable statuses with partnerUserId move the caller to 'pending_partner' until the partner accepts.
 */
export async function setRelationship(
  userId: string,
  input: { status: string; partnerUserId?: string | null; partnerSince?: string | null }
) {
  const me = await usersRepo.findById(userId);
  if (!me) throw err(404, 'User not found');

  const status = input.status;

  if (![...PUBLIC_STATUSES, 'pending_partner'].includes(status)) {
    throw err(400, 'Status hubungan tidak valid');
  }

  // Non-partner statuses never need partner input.
  if (status === 'none' || status === 'single' || status === 'complicated') {
    const formerPartnerId = me.partner_user_id || null;
    if (formerPartnerId) {
      const former = await usersRepo.findById(formerPartnerId);
      await unlinkBoth(me, former || me);
      await notify(formerPartnerId, userId, 'relationship_ended', userId);
    } else {
      await usersRepo.updateRelationship(userId, {
        relationshipStatus: status,
        partnerUserId: null,
        partnerSince: null,
        partnerRequestType: null,
        partnerRequestSince: null,
      });
    }
    if (status !== 'none' && status !== 'single') {
      // complicated with no partner
      await usersRepo.updateRelationship(userId, {
        relationshipStatus: status,
        partnerUserId: null,
        partnerSince: null,
        partnerRequestType: null,
        partnerRequestSince: null,
      });
    }
    return status;
  }

  // Requestable statuses require a partner.
  const partnerId = input.partnerUserId || null;
  if (!partnerId) throw err(400, 'Pilih pasangan terlebih dahulu');
  if (!isUuid(partnerId)) throw err(400, 'Pasangan tidak valid');
  if (partnerId === userId) throw err(400, 'Tidak bisa memilih diri sendiri sebagai pasangan');

  const partner = await usersRepo.findById(partnerId);
  if (!partner) throw err(404, 'Pengguna pasangan tidak ditemukan');
  if (partner.relationship_status === 'pending_partner') {
    throw err(409, 'Pengguna tersebut sedang menunggu konfirmasi hubungan lain');
  }
  if (
    partner.relationship_status === 'in_relationship' ||
    partner.relationship_status === 'engaged' ||
    partner.relationship_status === 'married' ||
    partner.relationship_status === 'complicated'
  ) {
    throw err(409, 'Pengguna tersebut sudah punya status hubungan aktif');
  }

  // Break any existing link on my side.
  if (me.partner_user_id && me.partner_user_id !== partnerId) {
    const ex = await usersRepo.findById(me.partner_user_id);
    if (ex) {
      await unlinkBoth(me, ex);
      await notify(me.partner_user_id, userId, 'relationship_ended', userId);
    }
  } else if (me.partner_user_id === partnerId) {
    // Already pending/active with the same person.
    if (me.relationship_status === 'pending_partner') return 'pending_partner';
    // Re-selecting the same active partner: keep as is.
    return me.relationship_status;
  }

  const since = input.partnerSince ? String(input.partnerSince).slice(0, 10) : null;
  await usersRepo.updateRelationship(userId, {
    relationshipStatus: 'pending_partner',
    partnerUserId: partnerId,
    partnerSince: null,
    partnerRequestType: status,
    partnerRequestSince: since,
  });
  await notify(partnerId, userId, 'relationship_request', userId);
  return 'pending_partner';
}

/**
 * The target accepts a pending request. B (receiver) supplies A's username.
 */
export async function acceptRelationship(receiverId: string, targetUsername: string) {
  const requester = await usersRepo.findByUsername(targetUsername.toLowerCase());
  if (!requester) throw err(404, 'Permintaan tidak ditemukan');
  if (requester.relationship_status !== 'pending_partner' || requester.partner_user_id !== receiverId) {
    throw err(409, 'Tidak ada permintaan hubungan tertunda dari pengguna tersebut');
  }
  const type = (requester.partner_request_type as PublicStatus) || 'in_relationship';
  const since = requester.partner_request_since || new Date().toISOString().slice(0, 10);

  await usersRepo.updateRelationship(requester.id, {
    relationshipStatus: type,
    partnerUserId: receiverId,
    partnerSince: since,
    partnerRequestType: null,
    partnerRequestSince: null,
  });
  const me = await usersRepo.findById(receiverId);
  if (!me) throw err(404, 'User not found');
  await usersRepo.updateRelationship(me.id, {
    relationshipStatus: type,
    partnerUserId: requester.id,
    partnerSince: since,
    partnerRequestType: null,
    partnerRequestSince: null,
  });

  await notify(requester.id, receiverId, 'relationship_accepted', receiverId);
  return type;
}

/**
 * The target rejects a pending request. Both sides are unlinked; the requester goes single.
 */
export async function rejectRelationship(receiverId: string, targetUsername: string) {
  const requester = await usersRepo.findByUsername(targetUsername.toLowerCase());
  if (!requester) throw err(404, 'Permintaan tidak ditemukan');
  if (requester.relationship_status !== 'pending_partner' || requester.partner_user_id !== receiverId) {
    throw err(409, 'Tidak ada permintaan hubungan tertunda dari pengguna tersebut');
  }
  await unlinkBoth(requester, { id: receiverId });
  await notify(requester.id, receiverId, 'relationship_rejected', receiverId);
  return 'single';
}

export default { setRelationship, acceptRelationship, rejectRelationship, REQUESTABLE_STATUSES, PUBLIC_STATUSES };
