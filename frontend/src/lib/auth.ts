// Shared auth state: one /api/auth/me request per page load, shared by
// the layout and any page that needs the current user.
import { readable, writable } from 'svelte/store';

let cached: any = null;
let loaded = false;
let inflight: Promise<any> | null = null;

export async function getUser(force = false): Promise<any> {
  if (loaded && !force) return cached;

  if (!inflight) {
    inflight = fetch('/api/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        cached = json?.data ?? null;
        loaded = true;
        userStore.set(cached);
        return cached;
      })
      .catch(() => {
        cached = null;
        loaded = true;
        userStore.set(null);
        return null;
      })
      .finally(() => {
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