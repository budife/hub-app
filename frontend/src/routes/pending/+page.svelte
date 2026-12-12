<script lang="ts">
  import { goto } from '$app/navigation';

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      goto('/landing');
    }
  }
</script>

<div class="pending">
  <div class="card">
    <div class="icon">⏳</div>
    <h1>Pending Approval</h1>
    <p>Your account has been created and is awaiting admin approval.</p>
    <p class="note">An administrator will review your request shortly. Please check back later.</p>

    <button class="btn btn-secondary" onclick={logout}>Return to Home</button>
  </div>
</div>

<style>
  .pending {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .card {
    background: white;
    border-radius: 12px;
    padding: 48px 32px;
    max-width: 400px;
    text-align: center;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
  }

  .icon {
    font-size: 48px;
    margin-bottom: 16px;
  }

  h1 {
    margin: 0 0 12px 0;
    font-size: 24px;
  }

  p {
    color: #666;
    font-size: 14px;
    margin: 0 0 12px 0;
  }

  .note {
    color: #999;
    font-size: 13px;
    margin-bottom: 24px;
  }

  .btn {
    padding: 12px 24px;
    border: none;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-secondary {
    background: #f3f4f6;
    color: #1f2937;
    border: 1px solid #d1d5db;
  }

  .btn-secondary:hover {
    background: #e5e7eb;
  }
</style>
