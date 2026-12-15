// Shared auth state: one /api/auth/me request per page load, shared by
// the layout and any page that needs the current user.
import { readable, writable } from 'svelte/store';
import { auth as authApi } from './api';

let cached: any = null;
let loaded = false;
let inflight: Promise<any> | null = null;

async function meRaw(): Promise<any> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (!res.ok) return null;
  return (await res.json()).data ?? null;
}

export async function getUser(force = false): Promise<any> {
  if (loaded && !force) return cached;

  if (!inflight) {
    inflight = (async () => {
      try {
        let user = await meRaw();
        // Access token may be expired (15 min); refresh once, then retry me.
        if (!user) {
          const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
          if (r.ok) user = await meRaw();
        }
        cached = user;
        loaded = true;
        userStore.set(cached);
        return cached;
      } catch {
        cached = null;
        loaded = true;
        userStore.set(null);
        return null;
      }
    })().finally(() => {
      inflight = null;
    });
  }

  return inflight;
}

export function setUser(user: any) {
  cached = user;
  loaded = true;
  userStore.set(user);
}

export function resetUser() {
  cached = null;
  loaded = false;
  inflight = null;
  userStore.set(null);
}

// Reactive store for layout
export const userStore = writable<any>(null);
export const loadedStore = writable(false);