import { Context } from 'hono';
import oauthService from '../services/oauth.service';
import { generateAccessToken, generateRefreshToken } from '../utils/tokens';
import { setCookie } from 'hono/cookie';
import config from '../config/env';

const FRONTEND = (config.frontendUrl || '').replace(/\/+$/, '');

function cookieOpts() {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: 15 * 60,
  };
}

function redirectWithError(c: Context, message: string) {
  return c.redirect(`${FRONTEND}/login?error=${encodeURIComponent(message)}`);
}

async function startGoogleOAuth(c: Context) {
  if (!oauthService.isConfigured()) {
    return c.json({ error: { message: 'Google OAuth not configured' } }, 503);
  }

  const state = oauthService.createState();
  const authUrl = oauthService.buildAuthUrl(state);

  return c.json({ authUrl, state });
}

async function handleGoogleCallback(c: Context) {
  if (!oauthService.isConfigured()) {
    return redirectWithError(c, 'Google OAuth not configured');
  }

  const code = c.req.query('code');
  const state = c.req.query('state');

  if (!code) return redirectWithError(c, 'Missing code parameter');
  if (!oauthService.verifyState(state)) return redirectWithError(c, 'Invalid or expired state');

  try {
    const profile = await oauthService.exchangeCode(code);
    const { user, approval } = await oauthService.resolveOAuthUser(profile);

    if (approval?.status === 'pending') {
      return c.redirect(`${FRONTEND}/pending`);
    }

    // OAuth must honour the same approval gate as password login. The old
    // code only checked the approval row, which is absent for users linked
    // by email — so a pending account could receive tokens straight away.
    const approvalStatus = ((user as any).approval_status || 'approved').toLowerCase();
    if (approvalStatus === 'pending') {
      return c.redirect(`${FRONTEND}/pending`);
    }
    if (approvalStatus !== 'active' && approvalStatus !== 'approved') {
      return redirectWithError(c, 'Akun Anda belum dapat digunakan');
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    setCookie(c, 'access_token', accessToken, cookieOpts());
    setCookie(c, 'refresh_token', refreshToken, {
      ...cookieOpts(),
      maxAge: config.jwtRefreshExpiry,
    });

    return c.redirect(`${FRONTEND}/feed`);
  } catch (err: any) {
    return redirectWithError(c, err.message || 'OAuth exchange failed');
  }
}

export default { startGoogleOAuth, handleGoogleCallback };

