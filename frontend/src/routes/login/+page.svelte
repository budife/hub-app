<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';
  import { getUser } from '../../lib/auth';
  import AuthShell from '../../lib/components/AuthShell.svelte';
  import Brand from '../../lib/components/Brand.svelte';

  type Mode = 'login' | 'register' | 'forgot';

  const requestedMode = page.url.searchParams.get('mode');
  let mode = $state<Mode>(
    requestedMode === 'register' || requestedMode === 'forgot' ? requestedMode : 'login'
  );

  let displayName = $state('');
  let username = $state('');
  let email = $state('');
  let regEmail = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let showRegPassword = $state(false);
  let loading = $state(false);
  let banner = $state<{ type: 'success' | 'error'; text: string } | null>(null);

  const redirectTo = page.url.searchParams.get('redirect') || '/';

  const titles: Record<Mode, string> = {
    login: 'Masuk ke Hub App',
    register: 'Daftar Akun Baru',
    forgot: 'Reset Password',
  };

  const subtitles: Record<Mode, string> = {
    login: 'Silakan masukkan akun Anda untuk melanjutkan.',
    register: 'Buat akun untuk mulai mengakses Hub App.',
    forgot: 'Kami akan mengirimkan tautan pemulihan ke email Anda.',
  };

  function setMode(next: Mode) {
    mode = next;
    banner = null;
    password = '';
    showPassword = false;
    showRegPassword = false;
  }

  async function submitLogin(e: Event) {
    e.preventDefault();
    banner = null;
    loading = true;
    try {
      await auth.login(username, password);
      await getUser(true);
      goto(redirectTo);
    } catch (err: any) {
      banner = {
        type: 'error',
        text: err.message || 'Login gagal. Periksa username dan password Anda.',
      };
    } finally {
      loading = false;
    }
  }

  async function submitRegister(e: Event) {
    e.preventDefault();
    banner = null;
    loading = true;
    try {
      await auth.register(username, password, displayName.trim() || undefined, regEmail.trim());
      // Account is created but still waiting for admin approval.
      banner = {
        type: 'success',
        text: `Akun "${username}" berhasil dibuat. Menunggu persetujuan admin sebelum bisa masuk.`,
      };
      mode = 'login';
      password = '';
      showPassword = false;
    } catch (err: any) {
      banner = { type: 'error', text: err.message || 'Registrasi gagal.' };
    } finally {
      loading = false;
    }
  }

  async function submitForgot(e: Event) {
    e.preventDefault();
    banner = null;
    loading = true;
    try {
      await auth.forgotPassword(email);
      banner = {
        type: 'success',
        text: 'Jika email tersebut terdaftar, tautan reset password telah dikirim.',
      };
      email = '';
    } catch (err: any) {
      banner = { type: 'error', text: err.message || 'Gagal mengirim link reset.' };
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Hub App — Masuk &amp; Daftar</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link
    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
    rel="stylesheet"
  />
  {#if mode === 'register'}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>

<AuthShell hideMobileBrand>
      {#snippet brand()}
        <Brand variant="lg" />
      {/snippet}

      <div class="mode-copy">
        <h2 class="auth-title">{titles[mode]}</h2>
        <p class="auth-sub">{subtitles[mode]}</p>
      </div>

      {#if mode !== 'forgot'}
        <div class="mode-switcher" role="tablist" aria-label="Mode autentikasi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            class:active={mode === 'login'}
            onclick={() => setMode('login')}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            class:active={mode === 'register'}
            onclick={() => setMode('register')}
          >
            Daftar
          </button>
        </div>
      {/if}

      {#if banner}
        <div class="feedback {banner.type}" role="status">
          {#if banner.type === 'success'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
              />
            </svg>
          {/if}
          <span>{banner.text}</span>
        </div>
      {/if}

      {#if mode === 'login'}
        <form class="auth-form" onsubmit={submitLogin}>
          <div class="field">
            <label for="login-username" class="sr-only">Username</label>
            <input
              id="login-username"
              bind:value={username}
              type="text"
              name="username"
              placeholder="Username"
              required
              autocomplete="username"
            />
          </div>

          <div class="field password-field">
            <label for="login-password" class="sr-only">Password</label>
            <input
              id="login-password"
              bind:value={password}
              type={showPassword ? 'text' : 'password'}
              name="password"
              placeholder="Password"
              required
              autocomplete="current-password"
            />
            <button
              type="button"
              class="pw-toggle"
              onclick={() => (showPassword = !showPassword)}
              aria-label="Tampilkan atau sembunyikan password"
            >
              {#if showPassword}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                </svg>
              {:else}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              {/if}
            </button>
          </div>

          <div class="form-row">
            <button type="button" class="link-button" onclick={() => setMode('forgot')}>
              Lupa password?
            </button>
          </div>

          <button class="btn-primary" type="submit" disabled={loading}>
            {loading ? 'Memproses...' : 'Login'}
          </button>
        </form>
      {:else if mode === 'register'}
        <form class="auth-form" onsubmit={submitRegister}>
          <div class="field">
            <label for="reg-name" class="sr-only">Nama Lengkap</label>
            <input
              id="reg-name"
              bind:value={displayName}
              type="text"
              name="name"
              placeholder="Nama Lengkap"
              autocomplete="name"
            />
          </div>

          <div class="field">
            <label for="reg-email" class="sr-only">Email</label>
            <input
              id="reg-email"
              bind:value={regEmail}
              type="email"
              name="email"
              placeholder="Email"
              required
              autocomplete="email"
            />
          </div>

          <div class="field">
            <label for="reg-username" class="sr-only">Username</label>
            <input
              id="reg-username"
              bind:value={username}
              type="text"
              name="username"
              placeholder="Username"
              required
              autocomplete="username"
            />
          </div>

          <div class="field password-field">
            <label for="reg-password" class="sr-only">Password</label>
            <input
              id="reg-password"
              bind:value={password}
              type={showRegPassword ? 'text' : 'password'}
              name="password"
              placeholder="Password (minimal 8 karakter)"
              minlength="8"
              required
              autocomplete="new-password"
            />
            <button
              type="button"
              class="pw-toggle"
              onclick={() => (showRegPassword = !showRegPassword)}
              aria-label="Tampilkan atau sembunyikan password"
            >
              {#if showRegPassword}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                </svg>
              {:else}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              {/if}
            </button>
          </div>

          <div class="submit-block">
            <button class="btn-primary" type="submit" disabled={loading}>
              {loading ? 'Mendaftarkan...' : 'Buat Akun'}
            </button>
            <p class="form-note">Akun baru menunggu persetujuan admin.</p>
          </div>
        </form>
      {:else}
        <form class="auth-form" onsubmit={submitForgot}>
          <div class="field">
            <label for="forgot-email" class="sr-only">Email terdaftar</label>
            <input
              id="forgot-email"
              bind:value={email}
              type="email"
              name="email"
              placeholder="Masukkan email terdaftar Anda"
              required
              autocomplete="email"
            />
          </div>

          <button class="btn-primary" type="submit" disabled={loading}>
            {loading ? 'Memproses...' : 'Kirim Link Reset Password'}
          </button>

          <button type="button" class="back-button" onclick={() => setMode('login')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M10 19l-7-7m0 0l7-7m-7 7h18"
              />
            </svg>
            Kembali ke halaman Login
          </button>
        </form>
      {/if}
    </AuthShell>

<style>
  .mode-copy {
    text-align: left;
  }

  .auth-title {
    color: var(--accent);
    font-size: 24px;
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }

  .auth-sub {
    margin-top: 6px;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .mode-switcher {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
    margin-top: 24px;
    padding: 4px;
    border-radius: 999px;
    background: var(--surface-hover);
  }

  .mode-switcher button {
    padding: 10px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  }

  .mode-switcher button:hover {
    color: var(--text);
  }

  .mode-switcher button.active {
    background: #ffffff;
    color: var(--accent);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  }

  .feedback {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 16px;
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
  }

  .feedback svg {
    width: 16px;
    height: 16px;
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .feedback.success {
    border: 1px solid #bbf7d0;
    background: #f0fdf4;
    color: #15803d;
  }

  .feedback.error {
    border: 1px solid #fecaca;
    background: #fef2f2;
    color: #b91c1c;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 24px;
  }

  .field {
    position: relative;
  }

  .field input {
    width: 100%;
    padding: 12px 16px;
    border: none;
    border-radius: 12px;
    background: var(--accent-bg);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    transition: background 0.15s ease, box-shadow 0.15s ease;
  }

  .field input::placeholder {
    color: var(--text-dim);
  }

  .field input:focus {
    outline: none;
    background: #ffffff;
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.22);
  }

  .password-field input {
    padding-right: 44px;
  }

  .pw-toggle {
    position: absolute;
    top: 50%;
    right: 8px;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .pw-toggle:hover {
    background: var(--accent-bg);
    color: var(--accent);
  }

  .pw-toggle svg {
    width: 18px;
    height: 18px;
  }

  .form-row {
    display: flex;
    justify-content: center;
  }

  .link-button,
  .back-button {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    cursor: pointer;
    transition: color 0.15s ease;
  }

  .link-button {
    font-size: 12px;
    font-weight: 500;
    color: var(--accent);
  }

  .link-button:hover {
    text-decoration: underline;
  }

  .btn-primary {
    width: 100%;
    padding: 12px;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    color: #ffffff;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 1px 2px rgba(var(--accent-rgb), 0.3);
    transition: background 0.15s ease, transform 0.1s ease;
  }

  .btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .btn-primary:active:not(:disabled) {
    transform: scale(0.99);
  }

  .btn-primary:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .submit-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .form-note {
    color: var(--text-dim);
    font-size: 11px;
    text-align: center;
  }

  .back-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    align-self: center;
    margin-top: 4px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 500;
  }

  .back-button:hover {
    color: var(--accent);
  }

  .back-button svg {
    width: 14px;
    height: 14px;
  }

  button:focus-visible,
  .link-button:focus-visible,
  .back-button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>