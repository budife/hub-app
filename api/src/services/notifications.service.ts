import usersRepo from '../repositories/users.repository';
import notificationsRepo from '../repositories/notifications.repository';
import { sendTo, sendAll } from '../realtime/hub';
import { avatarRef } from '../utils/media';

const MAX_NOTIFIERS_PER_POST = 200;

/** @username tokens in a post/reply body, lowercased, de-duplicated. */
export function extractMentions(content: string): string[] {
  const tags = (content.match(/@([a-zA-Z0-9_]{3,50})/g) ?? []).map((t) => t.slice(1).toLowerCase());
  return [...new Set(tags)];
}

async function mentionedUserIds(content: string, excludeUserId: string): Promise<string[]> {
  const usernames = extractMentions(content);
  if (usernames.length === 0) return [];
  const found = await usersRepo.findByUsernames(usernames);
  return found.filter((u) => u.id !== excludeUserId && u.is_active).map((u) => u.id);
}

async function actorPayload(actorId: string) {
  const user = await usersRepo.findById(actorId);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    avatarUrl: avatarRef(user.id, user.avatar_url ?? null),
  };
}

async function push(
  userId: string,
  actorId: string,
  type: string,
  postId?: string | null,
  replyId?: string | null,
  partnerUserId?: string | null
) {
  if (userId === actorId) return;
  try {
    const id = await notificationsRepo.create({ userId, actorId, type, postId, replyId, partnerUserId });
    if (!id) return;
    const actor = await actorPayload(actorId);
    sendTo(userId, 'notification', {
      id,
      type,
      postId: postId ?? null,
      replyId: replyId ?? null,
      partnerUserId: partnerUserId ?? null,
      read: false,
      createdAt: new Date().toISOString(),
      actor,
    });
  } catch (err) {
    // Notifications must never break the action that triggered them.
    console.error('Notification create failed:', err);
  }
}

export async function notifyPostCreated(actorId: string, post: { id: string; content: string }) {
  const recipients = new Set<string>();

  for (const uid of await mentionedUserIds(post.content, actorId)) recipients.add(uid);
  // No follow system yet: a new post reaches everyone except the author.
  for (const uid of (await usersRepo.findActiveUserIdsExcept(actorId)).slice(0, MAX_NOTIFIERS_PER_POST)) {
    recipients.add(uid);
  }

  for (const uid of recipients) {
    await push(uid, actorId, 'post', post.id);
  }

  // Live feed refresh for every connected client.
  await sendAll('feed', { postId: post.id, actorId });
}

export async function notifyReply(
  actorId: string,
  post: { id: string; userId: string },
  replyContent: string,
  replyId: string
) {
  if (post.userId !== actorId) {
    await push(post.userId, actorId, 'reply', post.id, replyId);
  }
  for (const uid of await mentionedUserIds(replyContent, actorId)) {
    await push(uid, actorId, 'mention', post.id, replyId);
  }
}

export async function notifyLike(actorId: string, post: { id: string; userId: string }) {
  await push(post.userId, actorId, 'like', post.id);
}

export default { extractMentions, notifyPostCreated, notifyReply, notifyLike, notifyRelationshipRequest, notifyRelationshipAccepted, notifyRelationshipRejected, notifyRelationshipCancelled, notifyRelationshipEnded };
export async function notifyRelationshipRequest(toUserId: string, actorId: string) {
  await push(toUserId, actorId, 'relationship_request', null, null, actorId);
}

export async function notifyRelationshipAccepted(toUserId: string, actorId: string) {
  await push(toUserId, actorId, 'relationship_accepted', null, null, actorId);
}

export async function notifyRelationshipRejected(toUserId: string, actorId: string) {
  await push(toUserId, actorId, 'relationship_rejected', null, null, actorId);
}

export async function notifyRelationshipCancelled(toUserId: string, actorId: string) {
  await push(toUserId, actorId, 'relationship_cancelled', null, null, actorId);
}

export async function notifyRelationshipEnded(toUserId: string, actorId: string) {
  await push(toUserId, actorId, 'relationship_ended', null, null, actorId);
}
