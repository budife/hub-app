<script lang="ts">
  import type { PageData } from './$types';
  import { admin } from '#lib/api';

  let { data }: { data: PageData } = $props();

  let approvals = $state(data.approvals || []);
  let loading = $state(false);
  let error = $state('');

  async function handleApprove(id: string) {
    loading = true;
    error = '';
    try {
      await admin.approve(id);
      approvals = approvals.filter((a: any) => a.id !== id);
    } catch (e: any) {
      error = `Failed to approve: ${e.message}`;
    } finally {
      loading = false;
    }
  }

  async function handleReject(id: string) {
    const reason = prompt('Rejection reason (optional):');
    if (reason === null) return;

    loading = true;
    error = '';
    try {
      await admin.reject(id, reason || undefined);
      approvals = approvals.filter((a: any) => a.id !== id);
    } catch (e: any) {
      error = `Failed to reject: ${e.message}`;
    } finally {
      loading = false;
    }
  }
</script>

<div class="admin-panel">
  <div class="header">
    <h1>Pending Approvals</h1>
    <span class="count">{approvals.length} request{approvals.length !== 1 ? 's' : ''}</span>
  </div>

  {#if error}
    <div class="alert error">{error}</div>
  {/if}

  {#if approvals.length === 0}
    <div class="empty">
      <p>✓ No pending approvals</p>
    </div>
  {:else}
    <div class="approvals-list">
      {#each approvals as approval (approval.id)}
        <div class="approval-card">
          <div class="card-header">
            <div class="user-info">
              <div class="username">{approval.user?.username || 'Unknown'}</div>
              <div class="email">{approval.user?.email}</div>
            </div>
            <div class="requested-at">
              {new Date(approval.requestedAt).toLocaleDateString()}
            </div>
          </div>

          <div class="card-body">
            {#if approval.user?.displayName}
              <p><strong>Name:</strong> {approval.user.displayName}</p>
            {/if}
            <p><strong>Status:</strong> <span class="status pending">{approval.status}</span></p>
          </div>

          <div class="card-actions">
            <button
              class="btn btn-approve"
              onclick={() => handleApprove(approval.id)}
              disabled={loading}
            >
              ✓ Approve
            </button>
            <button
              class="btn btn-reject"
              onclick={() => handleReject(approval.id)}
              disabled={loading}
            >
              ✕ Reject
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .admin-panel {
    max-width: 800px;
    margin: 0 auto;
    padding: 24px;
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
  }

  .header h1 {
    margin: 0;
    font-size: 28px;
  }

  .count {
    background: #e3f2fd;
    color: #1976d2;
    padding: 4px 12px;
    border-radius: 20px;
    font-size: 14px;
    font-weight: 600;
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

  .empty {
    text-align: center;
    padding: 48px 24px;
    color: #666;
  }

  .approvals-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .approval-card {
    border: 1px solid #ddd;
    border-radius: 8px;
    background: white;
    overflow: hidden;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
    background: #f9f9f9;
    border-bottom: 1px solid #eee;
  }

  .user-info {
    flex: 1;
  }

  .username {
    font-weight: 600;
    font-size: 16px;
    color: #1f2937;
  }

  .email {
    font-size: 13px;
    color: #666;
    margin-top: 4px;
  }

  .requested-at {
    font-size: 12px;
    color: #999;
    white-space: nowrap;
  }

  .card-body {
    padding: 16px;
  }

  .card-body p {
    margin: 0 0 8px 0;
    font-size: 14px;
  }

  .status {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
  }

  .status.pending {
    background: #fff3cd;
    color: #856404;
  }

  .card-actions {
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    background: #fafafa;
    border-top: 1px solid #eee;
  }

  .btn {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    flex: 1;
    transition: all 0.2s;
  }

  .btn-approve {
    background: #4caf50;
    color: white;
  }

  .btn-approve:hover:not(:disabled) {
    background: #45a049;
  }

  .btn-reject {
    background: #f44336;
    color: white;
  }

  .btn-reject:hover:not(:disabled) {
    background: #da190b;
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
</style>
