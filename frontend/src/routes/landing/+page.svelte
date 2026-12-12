<script lang="ts">
  import { goto } from '$app/navigation';
  import { oauth } from '#lib/api';

  let loading = $state(false);
  let error = $state('');

  async function startGoogleOAuth() {
    loading = true;
    error = '';
    try {
      const result = await oauth.start();
      window.location.href = result.authUrl;
    } catch (e: any) {
      error = e.message || 'Failed to start OAuth';
      loading = false;
    }
  }
</script>

<div class="landing">
  <div class="hero">
    <h1>Hub App</h1>
    <p>Share moments, track places, stay connected</p>
  </div>

  <div class="auth-card">
    <h2>Welcome</h2>

    {#if error}
      <div class="alert error">{error}</div>
    {/if}

    <div class="auth-methods">
      <button class="btn btn-google" onclick={startGoogleOAuth} disabled={loading}>
        {#if loading}
          Connecting...
        {:else}
          <span class="icon">🔐</span>
          Continue with Google
        {/if}
      </button>

      <div class="divider">or</div>

      <a href="/login" class="btn btn-secondary">
        <span class="icon">📧</span>
        Sign in with Email
      </a>

      <a href="/register" class="btn btn-secondary">
        <span class="icon">📝</span>
        Create Account
      </a>
    </div>

    <p class="note">
      This app requires admin approval to join. After signup, your request will be reviewed by an admin.
    </p>
  </div>
</div>

<style>
  .landing {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .hero {
    text-align: center;
    color: white;
    margin-bottom: 40px;
  }

  .hero h1 {
    font-size: 48px;
    margin: 0 0 12px 0;
    font-weight: 700;
  }

  .hero p {
    font-size: 18px;
    margin: 0;
    opacity: 0.9;
  }

  .auth-card {
    background: white;
    border-radius: 12px;
    padding: 32px;
    max-width: 400px;
    width: 100%;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
  }

  .auth-card h2 {
    margin: 0 0 24px 0;
    font-size: 24px;
    text-align: center;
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

  .auth-methods {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .btn {
    padding: 12px 16px;
    border: none;
    border-radius: 8px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-decoration: none;
    transition: all 0.2s;
  }

  .btn-google {
    background: #fff;
    color: #1f2937;
    border: 2px solid #667eea;
  }

  .btn-google:hover:not(:disabled) {
    background: #f9fafb;
    transform: translateY(-2px);
  }

  .btn-google:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-secondary {
    background: #f3f4f6;
    color: #1f2937;
    border: 1px solid #d1d5db;
  }

  .btn-secondary:hover {
    background: #e5e7eb;
    transform: translateY(-2px);
  }

  .icon {
    font-size: 18px;
  }

  .divider {
    text-align: center;
    color: #9ca3af;
    font-size: 14px;
    margin: 8px 0;
  }

  .note {
    text-align: center;
    font-size: 12px;
    color: #6b7280;
    margin: 24px 0 0 0;
    line-height: 1.4;
  }
</style>
