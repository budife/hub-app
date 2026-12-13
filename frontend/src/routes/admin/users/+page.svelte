<script lang="ts">
  import { onMount } from 'svelte';
  import { admin } from '#lib/api';

  let users = $state<any[]>([]);
  let loading = $state(false);
  let error = $state('');
  let success = $state('');
  let searchQuery = $state('');
  let resetingUserId = $state<string | null>(null);
  let showResetModal = $state(false);
  let selectedUser = $state<any>(null);
  let resetUrl = $state('');

  async function loadUsers() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/admin/users', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load users');
      const data = await res.json();
      users = data.data || [];
    } catch (err: any) {
      error = err.message || 'Failed to load users';
    } finally {
      loading = false;
    }
  }

  function filteredUsers() {
    if (!searchQuery) return users;
    const q = searchQuery.toLowerCase();
    return users.filter((u) => 
      u.username?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)
    );
  }

  async function handleResetPassword(user: any) {
    selectedUser = user;
    resetUrl = '';
    showResetModal = true;
    resetingUserId = null;
    error = '';

    resetingUserId = user.id;
    try {
      const res = await admin.resetUserPassword(user.id);
      selectedUser = { ...user, ...res.data };
      resetUrl = res.data.dev_resetUrl || '';
      success = `Reset token generated for ${user.username}`;
    } catch (err: any) {
      error = err.message || 'Failed to generate reset token';
      showResetModal = false;
    } finally {
      resetingUserId = null;
    }
  }

  function copyResetUrl() {
    if (resetUrl) {
      navigator.clipboard.writeText(resetUrl);
      success = 'Reset link copied to clipboard';
      setTimeout(() => { success = ''; }, 3000);
    }
  }

  function closeModal() {
    showResetModal = false;
    selectedUser = null;
    resetUrl = '';
  }

  onMount(() => loadUsers());
</script>

<svelte:head>
  <title>Manage Users - Admin - Hub App</title>
</svelte:head>

<div class="admin-panel">
  <div class="header">
    <h1>User Management</h1>
    <div class="search-box">
      <input
        type="text"
        placeholder="Search by username or email..."
        bind:value={searchQuery}
      />
    </div>
  </div>

  {#if error}
    <div class="alert error">{error}</div>
  {/if}
  {#if success}
    <div class="alert success">{success}</div>
  {/if}

  {#if loading}
    <div class="empty"><p>Loading users...</p></div>
  {:else if filteredUsers().length === 0}
    <div class="empty">
      <p>{searchQuery ? 'No users found' : 'No users'}</p>
    </div>
  {:else}
    <div class="users-table">
      <div class="table-header">
        <div class="col-username">Username</div>
        <div class="col-email">Email</div>
        <div class="col-role">Role</div>
        <div class="col-actions">Actions</div>
      </div>
      {#each filteredUsers() as user (user.id)}
        <div class="table-row">
          <div class="col-username">{user.username}</div>
          <div class="col-email">{user.email || '—'}</div>
          <div class="col-role"><span class="role-badge">{user.role}</span></div>
          <div class="col-actions">
            <button
              class="btn btn-reset"
              onclick={() => handleResetPassword(user)}
              disabled={resetingUserId === user.id}
            >
              {resetingUserId === user.id ? 'Generating...' : 'Reset Password'}
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if showResetModal && selectedUser}
  <div class="modal-overlay" onclick={closeModal}>
    <div class="modal" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <h2>Password Reset for {selectedUser.username}</h2>
        <button class="close-btn" onclick={closeModal}>×</button>
      </div>

      <div class="modal-body">
        <p><strong>Username:</strong> {selectedUser.username}</p>
        <p><strong>Email:</strong> {selectedUser.email || '—'}</p>

        {#if resetUrl}
          <div class="reset-info">
            <p class="label">Reset Link (dev mode):</p>
            <div class="reset-link-box">
              <code>{resetUrl}</code>
              <button class="btn btn-copy" onclick={copyResetUrl}>Copy Link</button>
            </div>
            {#if selectedUser.dev_expiresAt}
              <p class="expiry">
                Expires: {new Date(selectedUser.dev_expiresAt).toLocaleString()}
              </p>
            {/if}
          </div>
        {/if}
      </div>

      <div class="modal-footer">
        <button class="btn btn-secondary" onclick={closeModal}>Close</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .admin-panel {
    max-width: 1000px;
    margin: 0 auto;
    padding: 24px;
  }

  .header {
    margin-bottom: 24px;
  }

  .header h1 {
    margin: 0 0 16px 0;
    font-size: 28px;
  }

  .search-box {
    margin-bottom: 16px;
  }

  .search-box input {
    width: 100%;
    max-width: 400px;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 14px;
    background: var(--surface-solid);
    color: var(--text);
  }

  .search-box input:focus {
    outline: none;
    border-color: var(--accent);
  }

  .alert {
    padding: 12px 16px;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 14px;
  }

  .alert.error {
    background: #ffebee;
    color: #d32f2f;
    border: 1px solid #ffcdd2;
  }

  .alert.success {
    background: rgba(34, 197, 94, 0.1);
    color: #22c55e;
    border: 1px solid rgba(34, 197, 94, 0.3);
  }

  .empty {
    text-align: center;
    padding: 48px 24px;
    color: var(--text-muted);
  }

  .users-table {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: 8px;
    overflow: hidden;
  }

  .table-header {
    display: grid;
    grid-template-columns: 1fr 1.5fr 100px 150px;
    gap: 16px;
    padding: 12px 16px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
    font-weight: 600;
    font-size: 13px;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .table-row {
    display: grid;
    grid-template-columns: 1fr 1.5fr 100px 150px;
    gap: 16px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
    align-items: center;
    font-size: 14px;
  }

  .table-row:last-child {
    border-bottom: none;
  }

  .col-username {
    font-weight: 600;
  }

  .col-email {
    font-size: 13px;
    color: var(--text-muted);
  }

  .col-role {
    font-size: 13px;
  }

  .role-badge {
    display: inline-block;
    padding: 4px 8px;
    background: #e3f2fd;
    color: #1976d2;
    border-radius: 4px;
    font-weight: 600;
    font-size: 11px;
  }

  .col-actions {
    text-align: center;
  }

  .btn {
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface-solid);
    color: var(--text);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }

  .btn:hover:not(:disabled) {
    background: var(--surface-raised);
    border-color: var(--accent);
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-reset {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }

  .btn-reset:hover:not(:disabled) {
    background: #b01440;
  }

  /* Modal styles */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal {
    background: var(--surface-solid);
    border: 1px solid var(--border);
    border-radius: 12px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px;
    border-bottom: 1px solid var(--border);
  }

  .modal-header h2 {
    margin: 0;
    font-size: 18px;
  }

  .close-btn {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: var(--text-muted);
    padding: 0;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .close-btn:hover {
    color: var(--text);
  }

  .modal-body {
    padding: 20px;
    max-height: 60vh;
    overflow-y: auto;
  }

  .modal-body p {
    margin: 12px 0;
    font-size: 14px;
  }

  .reset-info {
    margin-top: 16px;
    padding: 12px;
    background: var(--surface-raised);
    border-radius: 8px;
    border: 1px solid var(--border);
  }

  .label {
    font-weight: 600;
    margin-bottom: 8px;
  }

  .reset-link-box {
    display: flex;
    gap: 8px;
    align-items: stretch;
    margin: 8px 0;
  }

  .reset-link-box code {
    flex: 1;
    padding: 8px 12px;
    background: var(--surface-solid);
    border: 1px solid var(--border);
    border-radius: 6px;
    font-size: 12px;
    overflow-x: auto;
    white-space: nowrap;
  }

  .btn-copy {
    padding: 8px 12px;
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }

  .btn-copy:hover {
    background: #b01440;
  }

  .expiry {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 8px;
  }

  .modal-footer {
    padding: 16px 20px;
    border-top: 1px solid var(--border);
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .btn-secondary {
    background: var(--surface-raised);
    border-color: var(--border-strong);
  }

  .btn-secondary:hover {
    background: var(--surface-solid);
  }
</style>
