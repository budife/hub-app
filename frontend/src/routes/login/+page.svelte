<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '../../lib/api';
  import { getUser } from '../../lib/auth';

  type Mode = 'login' | 'register' | 'forgot';

  const requestedMode = page.url.searchParams.get('mode');
  let mode = $state<Mode>(
    requestedMode === 'register' || requestedMode === 'forgot' ? requestedMode : 'login'
  );

  let displayName = $state('');
  let username = $state('');
  let email = $state('');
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
      await auth.register(username, password, displayName.trim() || undefined);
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
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
    rel="stylesheet"
  />
  {#if mode === 'register'}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>

<div class="auth-shell">
  <!-- Panel kiri: showcase privat -->
  <aside class="auth-aside">
    <div class="glow glow-a"></div>
    <div class="glow glow-b"></div>
    <div class="glow glow-c"></div>

    <header class="aside-top">
      <div class="brand">
        <div class="brand-mark">H</div>
        <div class="brand-text">
          <span class="brand-name">Hub App</span>
          <span class="brand-url">hub.budd.my.id</span>
        </div>
      </div>

      <span class="privacy-pill">
        <svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        Private Space · Invite Only
      </span>
    </header>

    <div class="aside-center">
      <div class="save-pill">
        <span class="pulse">
          <span class="pulse-ring"></span>
          <span class="pulse-dot"></span>
        </span>
        Save the Moment · Ruang Sosial Tertutup
      </div>

      <h1>Simpan setiap momen berharga di ruang privat kita.</h1>
      <p class="aside-sub">
        Dashboard pribadi &amp; feed tertutup untuk berbagi cerita, foto, reaksi, balasan, kalender,
        timeline, peta kenangan, hingga scrapbook digital — khusus lingkaran terdekat, bukan situs
        publik.
      </p>

      <div class="bento">
        <div class="bento-card">
          <div class="bento-head">
            <div class="bento-user">
              <div class="bento-avatar">B</div>
              <div class="bento-id">
                <p class="bento-name">Budd</p>
                <p class="bento-meta">
                  <span>13 Des 2026</span>
                  <span class="dot-sep">·</span>
                  <span class="bento-loc">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                      />
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    Jakarta Selatan
                  </span>
                </p>
              </div>
            </div>
            <span class="scrapbook-badge">Scrapbook</span>
          </div>

          <div class="bento-visual">
            <div class="bento-visual-top">
              <div>
                <span class="hashtag">#WeekendEscape</span>
                <p class="bento-quote">"Kopi sore &amp; cerita panjang setelah hujan reda."</p>
              </div>
              <span class="bento-img-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </span>
            </div>
          </div>

          <div class="bento-reactions">
            <div class="bento-react-row">
              <span class="react heart">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 20.5S4 15.8 4 10.4A4.4 4.4 0 0112 7a4.4 4.4 0 018 3.4c0 5.4-8 10.1-8 10.1z" />
                </svg>
                4
              </span>
              <span class="react star">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 17l-5.3 2.6 1-5.8L3.5 9.7l5.9-.9z" />
                </svg>
                2
              </span>
            </div>
            <span class="bento-replies">3 balasan privat</span>
          </div>
        </div>

        <div class="bento-card private">
          <div class="private-head">
            <span class="private-label">Ruang Tertutup</span>
            <span class="private-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </span>
          </div>

          <div class="private-pills">
            <span>Feed Privat</span>
            <span>Foto &amp; Scrapbook</span>
            <span>Kalender &amp; Timeline</span>
            <span>Peta Kenangan</span>
            <span>Notifikasi</span>
          </div>

          <div class="private-foot">
            <span class="live-dot"></span>
            <p>Bukan Situs Publik</p>
            <span>100% privat, terenkripsi &amp; hanya dapat diakses anggota terdaftar.</span>
          </div>
        </div>
      </div>
    </div>

    <footer class="aside-footer">
      <span>© 2026 Hub App · hub.budd.my.id</span>
      <span class="private-note"><i></i> Bukan Situs Publik · 100% Privat</span>
    </footer>
  </aside>

  <!-- Panel kanan: form -->
  <main class="auth-panel">
    <div class="auth-inner">
      <div class="mobile-brand">
        <div class="brand-mark sm">H</div>
        <div class="brand-text">
          <span class="brand-name">Hub App</span>
          <span class="brand-url">hub.budd.my.id</span>
        </div>
      </div>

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
    </div>
  </main>
</div>

<style>
  .auth-shell {
    display: flex;
    min-height: 100vh;
    background: #ffffff;
    color: var(--text);
  }

  /* ---------- Panel kiri ---------- */
  .auth-aside {
    display: none;
    position: relative;
    flex: 1 1 auto;
    flex-direction: column;
    justify-content: space-between;
    gap: 2rem;
    overflow: hidden;
    padding: 2.5rem 3rem;
    background: linear-gradient(135deg, #f8fafc 0%, var(--accent-soft-2) 55%, #e0e7ff 100%);
  }

  .glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(3rem);
    pointer-events: none;
  }

  .glow-a {
    top: -7rem;
    left: -7rem;
    width: 28rem;
    height: 28rem;
    background: rgba(var(--accent-rgb), 0.14);
  }

  .glow-b {
    right: -5rem;
    bottom: -6rem;
    width: 28rem;
    height: 28rem;
    background: rgba(129, 140, 248, 0.14);
  }

  .glow-c {
    top: 42%;
    left: 34%;
    width: 16rem;
    height: 16rem;
    background: rgba(var(--accent-rgb), 0.1);
  }

  .aside-top,
  .aside-footer {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .aside-footer {
    font-size: 11px;
    color: #64748b;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--accent);
    color: #ffffff;
    font-size: 17px;
    font-weight: 700;
    box-shadow: 0 6px 16px rgba(var(--accent-rgb), 0.28);
  }

  .brand-mark.sm {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    font-size: 15px;
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
  }

  .brand-name {
    font-size: 17px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: #0f172a;
  }

  .brand-url {
    margin-top: 2px;
    font-size: 11px;
    font-weight: 500;
    color: #64748b;
  }

  .privacy-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid rgba(var(--accent-rgb), 0.22);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.8);
    color: #475569;
    font-size: 11px;
    font-weight: 600;
    backdrop-filter: blur(8px);
  }

  .lock-icon {
    width: 12px;
    height: 12px;
    color: var(--accent);
  }

  .aside-center {
    position: relative;
    z-index: 1;
    width: 100%;
    max-width: 560px;
    margin: 2rem auto;
  }

  .save-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.85);
    color: var(--accent-muted);
    font-size: 11px;
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
    backdrop-filter: blur(8px);
  }

  .pulse {
    position: relative;
    display: inline-flex;
    width: 8px;
    height: 8px;
    flex: 0 0 auto;
  }

  .pulse-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: #f43f5e;
    animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
  }

  .pulse-dot {
    position: relative;
    display: block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #f43f5e;
  }

  @keyframes ping {
    0% {
      transform: scale(1);
      opacity: 0.75;
    }
    80%,
    100% {
      transform: scale(2.2);
      opacity: 0;
    }
  }

  .aside-center h1 {
    margin: 16px 0 0;
    max-width: 520px;
    color: #0f172a;
    font-size: clamp(1.75rem, 2vw, 2.25rem);
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  .aside-sub {
    margin-top: 12px;
    max-width: 520px;
    color: #475569;
    font-size: 14px;
    line-height: 1.6;
  }

  .bento {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 16px;
    margin-top: 28px;
  }

  .bento-card {
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.95);
    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.12);
    backdrop-filter: blur(8px);
  }

  .bento-card:first-child {
    grid-column: span 7;
    padding: 16px;
  }

  .bento-card.private {
    grid-column: span 5;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 16px;
    color: #ffffff;
    background: linear-gradient(135deg, var(--accent), var(--accent-muted));
    box-shadow: 0 20px 40px rgba(var(--accent-rgb), 0.24);
  }

  .bento-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  .bento-user {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .bento-avatar {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--accent), #4f46e5);
    color: #ffffff;
    font-size: 12px;
    font-weight: 700;
  }

  .bento-id {
    min-width: 0;
  }

  .bento-name {
    color: #0f172a;
    font-size: 12px;
    font-weight: 600;
  }

  .bento-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 2px;
    color: #94a3b8;
    font-size: 10px;
  }

  .dot-sep {
    color: #cbd5e1;
  }

  .bento-loc {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #64748b;
  }

  .bento-loc svg {
    width: 10px;
    height: 10px;
  }

  .scrapbook-badge {
    flex: 0 0 auto;
    padding: 2px 8px;
    border-radius: 999px;
    background: #fef3c7;
    color: #b45309;
    font-size: 10px;
    font-weight: 600;
  }

  .bento-visual {
    margin-top: 12px;
    padding: 14px;
    border-radius: 12px;
    background: linear-gradient(135deg, #e0f2fe, #eef2ff 55%, #fdf2f8);
  }

  .bento-visual-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
  }

  .hashtag {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.8);
    color: #4338ca;
    font-size: 10px;
    font-weight: 600;
    box-shadow: 0 1px 1px rgba(15, 23, 42, 0.04);
  }

  .bento-quote {
    margin-top: 6px;
    color: #334155;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.45;
  }

  .bento-img-icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    flex: 0 0 auto;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.9);
    color: #e11d48;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  }

  .bento-img-icon svg {
    width: 20px;
    height: 20px;
  }

  .bento-reactions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #f1f5f9;
  }

  .bento-react-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .react {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
  }

  .react svg {
    width: 12px;
    height: 12px;
  }

  .react.heart {
    background: #fff1f2;
    color: #e11d48;
  }

  .react.star {
    background: #fffbeb;
    color: #d97706;
  }

  .bento-replies {
    color: #94a3b8;
    font-size: 11px;
    font-weight: 500;
  }

  .private-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .private-label {
    color: #bfdbfe;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .private-icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.15);
  }

  .private-icon svg {
    width: 14px;
    height: 14px;
    color: #ffffff;
  }

  .private-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
  }

  .private-pills span {
    padding: 4px 8px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.15);
    color: #ffffff;
    font-size: 10px;
    font-weight: 500;
    backdrop-filter: blur(2px);
  }

  .private-foot {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid rgba(255, 255, 255, 0.15);
  }

  .private-foot .live-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #6ee7b7;
  }

  .private-foot p {
    margin: 6px 0 0;
    color: #ffffff;
    font-size: 11px;
    font-weight: 600;
  }

  .private-foot > span:last-child {
    display: block;
    margin-top: 2px;
    color: #bfdbfe;
    font-size: 10px;
    line-height: 1.45;
  }

  .private-note {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 500;
  }

  .private-note i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #10b981;
  }

  /* ---------- Panel kanan ---------- */
  .auth-panel {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 3rem 1.75rem;
    background: #ffffff;
  }

  .auth-inner {
    width: 100%;
    max-width: 380px;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 2rem;
  }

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

  @media (min-width: 1024px) {
    .auth-aside {
      display: flex;
    }

    .auth-panel {
      flex: 0 0 440px;
      padding: 3rem 2rem;
    }

    .mobile-brand {
      display: none;
    }
  }

  @media (min-width: 1280px) {
    .auth-panel {
      flex-basis: 460px;
    }

    .auth-aside {
      padding: 3rem 4rem;
    }
  }

  @media (max-width: 480px) {
    .auth-panel {
      padding: 2rem 1.25rem;
    }

    .auth-inner {
      max-width: 100%;
    }

    .aside-center {
      margin: 1.5rem auto;
    }
  }
</style>