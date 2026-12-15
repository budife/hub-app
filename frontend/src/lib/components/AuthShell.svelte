<script lang="ts">
  import type { Snippet } from 'svelte';
  import Brand from './Brand.svelte';

  type Props = {
    children?: Snippet;
    /** Header brand di panel kanan. Bila diberikan, .mobile-brand disembunyikan. */
    brand?: Snippet;
    hideMobileBrand?: boolean;
  };

  let { children, brand, hideMobileBrand = false }: Props = $props();
</script>

<div class="auth-shell">
  <!-- Panel kiri: showcase privat -->
  <aside class="auth-aside">
    <div class="glow glow-a"></div>
    <div class="glow glow-b"></div>
    <div class="glow glow-c"></div>

    <header class="aside-top">
      <Brand variant="lg" />

      <span class="privacy-pill">
        <svg
          class="lock-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
        >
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
        Dashboard pribadi &amp; feed tertutup untuk berbagi cerita, foto, reaksi, balasan,
        kalender, timeline, peta kenangan, hingga scrapbook digital — khusus lingkaran
        terdekat, bukan situs publik.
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
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 12m-2-2l1.586-1.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </span>
            </div>
          </div>

          <div class="bento-reactions">
            <div class="bento-react-row">
              <span class="react heart">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M12 20.5S4 15.8 4 10.4A4.4 4.4 0 0112 7a4.4 4.4 0 018 3.4c0 5.4-8 10.1-8 10.1z"
                  />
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

  <!-- Panel kanan: konten -->
  <main class="auth-panel">
    <div class="auth-inner">
      {#if !hideMobileBrand}
        <div class="mobile-brand">
          <Brand variant="sm" />
        </div>
      {/if}

      <div class="panel-brand">
        {#if brand}
          {@render brand()}
        {/if}
      </div>

      {@render children?.()}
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
    display: block;
    width: 8px;
    height: 8px;
    margin-bottom: 6px;
    border-radius: 50%;
    background: #6ee7b7;
  }

  .private-foot p {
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

  .auth-panel {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 3rem 1.75rem;
    overflow-y: auto;
    background: #ffffff;
  }

  .auth-inner {
    width: 100%;
    max-width: 380px;
    margin: auto;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 2rem;
  }

  .panel-brand {
    margin-bottom: 1.5rem;
  }

  @media (min-width: 1024px) {
    .auth-aside {
      display: flex;
    }

    .auth-panel {
      flex: 0 0 440px;
      padding: 3rem 2rem;
    }

    .mobile-brand,
    .panel-brand {
      display: none;
    }
  }

  @media (min-width: 1280px) {
    .auth-panel {
      flex-basis: 440px;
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
  }
</style>
