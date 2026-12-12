import { Context } from 'hono';
import oauthService from '../services/oauth.service';
import { generateAccessToken, generateRefreshToken } from '../utils/tokens';
import { setCookie } from 'hono/cookie';

function cookieOpts() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: 15 * 60,
  };
}

async function startGoogleOAuth(c: Context) {
  if (!oauthService.isConfigured()) {
    return c.json(
      { error: { message: 'Google OAuth not configured' } },
      503
    );
  }

  const state = oauthService.createState();
  const authUrl = oauthService.buildAuthUrl(state);

  return c.json({ authUrl, state });
}

async function handleGoogleCallback(c: Context) {
  if (!oauthService.isConfigured()) {
    return c.json(
      { error: { message: 'Google OAuth not configured' } },
      503
    );
  }

  const code = c.req.query('code');
  const state = c.req.query('state');

  if (!code) {
    return c.json(
      { error: { message: 'Missing code parameter' } },
      400
    );
  }

  if (!oauthService.verifyState(state)) {
    return c.json(
      { error: { message: 'Invalid or expired state token' } },
      401
    );
  }

  try {
    const profile = await oauthService.exchangeCode(code);
    const { user, approval, isNew } = await oauthService.resolveOAuthUser(profile);

    // Check approval status
    if (approval?.status === 'pending') {
      return c.json(
        {
          message: 'Your account is awaiting admin approval',
          approval: {
            status: 'pending',
            requestedAt: approval.requestedAt,
          },
        },
        202
      );
    }

    // User approved or existing → generate tokens and redirect
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    setCookie(c, 'access_token', accessToken, cookieOpts());
    setCookie(c, 'refresh_token', refreshToken, {
      ...cookieOpts(),
      maxAge: 7 * 24 * 60 * 60,
    });

    return c.json({
      message: 'OAuth login successful',
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        email: user.email,
        role: user.role,
      },
      isNew,
      accessToken,
      refreshToken,
    });
  } catch (err: any) {
    const status = err.statusCode || 500;
    return c.json(
      { error: { message: err.message || 'OAuth exchange failed' } },
      status
    );
  }
}

export default { startGoogleOAuth, handleGoogleCallback };
