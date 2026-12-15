<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { auth } from '../../lib/api';
  import {
    notifState,
    loadNotifications,
    markAllRead,
    notifText,
    notifTimeAgo,
  } from '../../lib/notifications.svelte';

  let checking = $state(true);
  let busyId = $state<string | null>(null);
  let err = $state('');

  async function ensureAuth() {
    try {
      const res = await auth.me();
      if (!res?.data) {
        goto('/login', { replaceState: true });
        return;
      }
      checking = false;
    } catch {
      goto('/login', { replaceState: true });
    }
  }

  async function respond(n: any, accept: boolean) {
    if (!n.actor?.username || busyId) return;
    busyId = n.id;
    err = '';
    try {
      const path = accept
        ? `/api/users/${n.actor.username}/relationship/accept`
        : `/api/users/${n.actor.username}/relationship/reject`;
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: n.actor.username }),
      });
      if (!res.ok) throw new Error('Gagal merespons permintaan hubungan');
      await loadNotifications();
    } catch (e: any) {
      err = e.message || 'Gagal merespons permintaan hubungan';
    } finally {
      busyId = null;
    }
  }

  onMount(async () => {
    await ensureAuth();
    if (!checking) await loadNotifications();
  });
</script>

<div class="notif-page">
  <header class="notif-head">
    <h1>Notifikasi</h1>
    <button class="notif-markall" type="button" onclick={() => markAllRead()}>
      Tandai semua dibaca
    </button>
  </header>

  {#if err}
    <p class="notif-error">{err}</p>
  {/if}

  {#if notifState.items.length === 0}
    <p class="notif-empty">Belum ada notifikasi.</p>
  {:else}
    <ul class="notif-list">
      {#each notifState.items as n (n.id)}
        <li class="notif-item" class:unread={!n.read}>
          {#if n.actor?.avatarUrl}
            <img class="notif-avatar" src={n.actor.avatarUrl} alt="" />
          {:else if n.actor}
            <div class="notif-avatar notif-avatar-fallback">
              {(n.actor.displayName || n.actor.username).slice(0, 2).toUpperCase()}
            </div>
          {/if}
          <div class="notif-body">
            <p class="notif-text">{notifText(n)}</p>
            <p class="notif-time">{notifTimeAgo(n.createdAt)}</p>
          </div>
          {#if n.type === 'relationship_request' && n.actor}
            <div class="notif-actions">
              <button
                class="notif-btn notif-btn-accept"
                type="button"
                disabled={busyId === n.id}
                onclick={() => respond(n, true)}
              >
                Terima
              </button>
              <button
                class="notif-btn notif-btn-reject"
                type="button"
                disabled={busyId === n.id}
                onclick={() => respond(n, false)}
              >
                Tolak
              </button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .notif-page {
    width: 100%;
    max-width: 720px;
    margin: 0 auto;
    padding: 1rem;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 4px 16px;
  }

  .notif-head h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
  }

  .notif-markall {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .notif-error {
    margin: 0 0 12px;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(220, 38, 38, 0.1);
    color: #b91c1c;
    font-size: 14px;
  }

  .notif-empty {
    padding: 40px 0;
    text-align: center;
    color: var(--text-muted);
    font-size: 14px;
  }

  .notif-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .notif-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--bg-elevated);
  }

  .notif-item.unread {
    border-left: 3px solid var(--accent);
  }

  .notif-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
  }

  .notif-avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    font-size: 14px;
  }

  .notif-body {
    flex: 1 1 auto;
    min-width: 0;
  }

  .notif-text {
    margin: 0;
    font-size: 14px;
    line-height: 1.35;
  }

  .notif-time {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .notif-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .notif-btn {
    border: none;
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }

  .notif-btn-accept {
    background: var(--accent);
    color: #fff;
  }

  .notif-btn-reject {
    background: transparent;
    color: var(--text-muted);
    border: 1px solid var(--border);
  }

  .notif-btn:disabled {
    opacity: 0.6;
    cursor: default;
  }
</style>