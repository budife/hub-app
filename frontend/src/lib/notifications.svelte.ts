import { onRealtime } from './realtime';
import { api } from './api';

export type NotificationItem = {
  id: string;
  type:
    | 'post'
    | 'reply'
    | 'mention'
    | 'like'
    | 'relationship_request'
    | 'relationship_accepted'
    | 'relationship_rejected'
    | 'relationship_cancelled'
    | 'relationship_ended';
  postId: string | null;
  replyId: string | null;
  read: boolean;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
  } | null;
};

export const notifState = $state({
  items: [] as NotificationItem[],
  unread: 0,
  loaded: false,
});

export const toastState = $state({ id: 0, text: '', visible: false });

let cleanup: (() => void) | null = null;

export async function loadNotifications(limit = 30) {
  try {
    const data = await api(`/api/notifications?limit=${limit}`);
    notifState.items = (data.items ?? []) as NotificationItem[];
    notifState.unread = data.unread ?? 0;
    notifState.loaded = true;
  } catch {
    notifState.loaded = false;
  }
}

export function subscribeNotifications() {
  if (cleanup) return;
  cleanup = onRealtime('notification', (n: NotificationItem) => {
    notifState.items = [n, ...notifState.items.filter((x) => x.id !== n.id)].slice(0, 50);
    if (!n.read) notifState.unread += 1;
    toastState.text = notifText(n);
    toastState.id = Date.now();
    toastState.visible = true;
  });
}

export function hideToast() {
  toastState.visible = false;
}

export function unsubscribeNotifications() {
  cleanup?.();
  cleanup = null;
  notifState.items = [];
  notifState.unread = 0;
  notifState.loaded = false;
}

export async function markAllRead() {
  try {
    await fetch('/api/notifications/read', { method: 'POST', credentials: 'include' });
  } catch { /* ignore */ }
  notifState.unread = 0;
  notifState.items = notifState.items.map((n) => ({ ...n, read: true }));
}

export function notifText(n: NotificationItem): string {
  const who = n.actor?.displayName || n.actor?.username || 'Seorang pengguna';
  switch (n.type) {
    case 'like':
      return `${who} menyukai status kamu`;
    case 'reply':
      return `${who} membalas status kamu`;
    case 'mention':
      return `${who} menyebut kamu`;
    case 'relationship_request':
      return `${who} meminta untuk menjadi pasanganmu`;
    case 'relationship_accepted':
      return `Hubungan dengan ${who} kini aktif`;
    case 'relationship_rejected':
      return `Permintaan hubungan dari ${who} ditolak`;
    case 'relationship_cancelled':
      return `${who} membatalkan permintaan hubungan`;
    case 'relationship_ended':
      return `${who} berhenti dari status hubungan`;
    case 'post':
    default:
      return `${who} memposting`;
  }
}

export function notifTimeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'baru';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}j`;
  return `${Math.floor(diff / 86400)}d`;
}