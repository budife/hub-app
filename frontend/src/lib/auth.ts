// Shared auth state: one /api/auth/me request per page load, shared by
// the layout and any page that needs the current user.
// Session is cookie-based; this module exposes a single readiness gate so
// pages never fire protected requests before the session is resolved.
import { writable } from 'svelte/store';

export const userStore = writable<any>(null);
export const loadedStore = writable(false);
export const authReady = writable(false);

let cached: any = null;
let loaded = false;
let inflight: Promise<any> | null = null;
let onUnauthorized: (() => void) | null = null;
let redirecting = false;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export function clearAuth() {
  cached = null;
  loaded = false;
  inflight = null;
  userStore.set(null);
  loadedStore.set(false);
  authReady.set(false);
}

export function handleUnauthorized(url?: string, redirect = true) {
  clearAuth();
  onUnauthorized?.();
  if (!redirect || redirecting || typeof window === 'undefined') return;
  if (window.location.pathname.startsWith('/login')) return;
  redirecting = true;
  const redirectTo = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.assign(`/login?redirect=${redirectTo}`);
}

export async function ensureAuth(force = false): Promise<any> {
  if (loaded && !force) return cached;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      let res = await fetch('/api/auth/me', { credentials: 'include' });
      if (res.status === 401) {
        // Access/session may be stale; try one refresh before giving up.
        const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
        if (r.ok) res = await fetch('/api/auth/me', { credentials: 'include' });
      }

      if (res.ok) {
        const payload = await res.json();
        cached = payload?.data ?? payload ?? null;
        loaded = true;
        userStore.set(cached);
        loadedStore.set(true);
        authReady.set(true);
        return cached;
      }

      if (res.status === 401) {
        handleUnauthorized();
      }
      cached = null;
      loaded = true;
      userStore.set(null);
      loadedStore.set(false);
      authReady.set(false);
      return null;
    } catch {
      cached = null;
      loaded = true;
      userStore.set(null);
      loadedStore.set(false);
      authReady.set(false);
      return null;
    }
  })().finally(() => {
    inflight = null;
  });

  return inflight;
}

export async function getUser(force = false): Promise<any> {
  return ensureAuth(force);
}

export function setUser(user: any) {
  cached = user;
  loaded = true;
  userStore.set(user);
  loadedStore.set(Boolean(user));
  authReady.set(Boolean(user));
}

export function resetUser() {
  clearAuth();
}