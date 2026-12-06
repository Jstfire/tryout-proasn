import { Hono } from 'hono';
import type { AppVariables, Env, UserRow } from './types';
import {
  BLOCKED_SCAN_PATTERNS,
  PERMANENT_SESSION_EXPIRES_AT,
  SECURITY_HEADERS,
  SESSION_MAX_AGE_SEC,
  getClientIp,
  getSessionSecret,
  hmacSign,
  hmacVerify,
  isAllowedOrigin,
  isHttpsRequest,
  parseCookies,
  randomId,
  serializeCookie,
  sha256Hex,
} from './lib/security';
import { buildMetaHeadHtml, resolveCanonicalRedirect, resolveRouteSeoMeta } from './lib/seo';
import { authRoutes, avatarRoutes } from './routes/auth';
import { examRoutes } from './routes/exam';
import { leaderboardRoutes, profileMeRoutes, publicProfileRoutes } from './routes/profile_leaderboard';
import { adminRoutes } from './routes/admin';
import { isAccountDisabled } from './lib/roles';
import { GUEST_TOKEN_REGEX } from './lib/guest';
import { storeRpc } from './store_do';
export { ProAsnStoreDO } from './store_do';

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.onError((err, c) => {
  console.error('Unhandled Worker Error:', err);
  if (c.req.path.startsWith('/api/')) {
    return c.json(
      { ok: false, error: 'Gangguan sementara pada server. Silakan coba lagi beberapa saat.' },
      500,
      SECURITY_HEADERS
    );
  }
  return c.text('Terjadi gangguan sementara pada server.', 500, SECURITY_HEADERS);
});

// 1. Block vulnerability scanner paths & enforce security headers on ALL Worker responses
app.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (BLOCKED_SCAN_PATTERNS.some((rx) => rx.test(path))) {
    return c.text('Not Found', 404, SECURITY_HEADERS);
  }

  await next();

  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    c.res.headers.set(k, v);
  }
});

// 2. CSRF origin verification & auth/guest context hydration on /api/*
app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') {
    if (!isAllowedOrigin(c.req.raw)) {
      return c.json({ ok: false, error: 'Cross-origin request ditolak' }, 403);
    }
  }

  c.set('clientIp', getClientIp(c));
  const cookies = parseCookies(c.req.header('cookie'));

  let user: UserRow | null = null;
  let activeRawSession: string | null = null;
  const rawSession = cookies['tryout_session'];
  const secureCookie = isHttpsRequest(c.req.raw);
  if (rawSession) {
    const tokenHash = await sha256Hex(rawSession);
    const doSess = await storeRpc<{ user: UserRow | null; renewed?: boolean }>(c.env, 'getSession', { tokenHash }).catch(
      () => ({ user: null, renewed: false })
    );
    user = doSess.user;
    if (user) {
      activeRawSession = rawSession;
    }

    if (user && doSess.renewed) {
      c.header(
        'Set-Cookie',
        serializeCookie('tryout_session', rawSession, {
          maxAge: SESSION_MAX_AGE_SEC,
          httpOnly: true,
          secure: secureCookie,
          sameSite: 'Lax',
        }),
        { append: true }
      );
    }

    if (!user) {
      try {
        const sess = await c.env.DB.prepare(
          'SELECT user_id, expires_at FROM sessions WHERE token_hash = ? LIMIT 1'
        )
          .bind(tokenHash)
          .first<{ user_id: string; expires_at: number }>();

        if (sess && (sess.expires_at === 0 || sess.expires_at > Date.now())) {
          const d1User = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
            .bind(sess.user_id)
            .first<UserRow>();
          if (d1User) {
            user = d1User;
            activeRawSession = rawSession;
            await storeRpc(c.env, 'upsertUser', { user: d1User }).catch(() => {});
            await storeRpc(c.env, 'createSession', {
              tokenHash,
              userId: d1User.id,
              expiresAt: PERMANENT_SESSION_EXPIRES_AT,
            }).catch(() => {});
            c.header(
              'Set-Cookie',
              serializeCookie('tryout_session', rawSession, {
                maxAge: SESSION_MAX_AGE_SEC,
                httpOnly: true,
                secure: secureCookie,
                sameSite: 'Lax',
              }),
              { append: true }
            );
          }
        }
      } catch {
        // D1 fallback unavailable; ignore gracefully
      }
    }
  }

  // Backup signed auth cookie recovery if session token was evicted while account still active and not logged out
  if (!user && cookies['tryout_auth_sig']) {
    const verifiedSig = await hmacVerify(cookies['tryout_auth_sig'], getSessionSecret(c.env));
    if (verifiedSig) {
      try {
        const parsedSig = JSON.parse(verifiedSig) as { uid?: string; th?: string; perm?: number; exp?: number };
        const notExpired = parsedSig.perm === 1 || (typeof parsedSig.exp === 'number' && parsedSig.exp > Date.now());
        if (parsedSig.uid && notExpired) {
          let isRevoked = false;
          if (parsedSig.th) {
            const revRes = await storeRpc<{ revoked: boolean }>(c.env, 'isTokenRevoked', { tokenHash: parsedSig.th }).catch(
              () => ({ revoked: false })
            );
            isRevoked = Boolean(revRes.revoked);
          }
          if (!isRevoked) {
            let found = (await storeRpc<{ user: UserRow | null }>(c.env, 'getUserById', { id: parsedSig.uid })).user;
            if (!found) {
              try {
                found = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
                  .bind(parsedSig.uid)
                  .first<UserRow>();
                if (found) await storeRpc(c.env, 'upsertUser', { user: found }).catch(() => {});
              } catch {
                found = null;
              }
            }
            if (found) {
              user = found;
              const nextToken = randomId(32);
              const nextHash = await sha256Hex(nextToken);
              activeRawSession = nextToken;
              await storeRpc(c.env, 'createSession', {
                tokenHash: nextHash,
                userId: found.id,
                expiresAt: PERMANENT_SESSION_EXPIRES_AT,
              }).catch(() => {});
              c.header(
                'Set-Cookie',
                serializeCookie('tryout_session', nextToken, {
                  maxAge: SESSION_MAX_AGE_SEC,
                  httpOnly: true,
                  secure: secureCookie,
                  sameSite: 'Lax',
                }),
                { append: true }
              );
              const nextSig = await hmacSign(
                JSON.stringify({ uid: found.id, th: nextHash, perm: 1 }),
                getSessionSecret(c.env)
              );
              c.header(
                'Set-Cookie',
                serializeCookie('tryout_auth_sig', nextSig, {
                  maxAge: SESSION_MAX_AGE_SEC,
                  httpOnly: true,
                  secure: secureCookie,
                  sameSite: 'Lax',
                }),
                { append: true }
              );
            }
          }
        }
      } catch {
        // ignore invalid sig payload
      }
    }
  }

  if (user && isAccountDisabled(user)) {
    user = null;
    activeRawSession = null;
    c.header(
      'Set-Cookie',
      serializeCookie('tryout_session', '', {
        maxAge: 0,
        httpOnly: true,
        secure: secureCookie,
        sameSite: 'Lax',
      }),
      { append: true }
    );
    c.header(
      'Set-Cookie',
      serializeCookie('tryout_auth_sig', '', {
        maxAge: 0,
        httpOnly: true,
        secure: secureCookie,
        sameSite: 'Lax',
      }),
      { append: true }
    );
  }

  let guestTokenHash: string | null = null;
  let rawGuestToken: string | null = null;
  const headerGuest = (c.req.header('x-guest-token') || '').trim();
  const rawGuest = cookies['tryout_guest'];
  if (headerGuest && GUEST_TOKEN_REGEX.test(headerGuest)) {
    rawGuestToken = headerGuest;
    guestTokenHash = await sha256Hex(headerGuest);
  } else if (rawGuest) {
    rawGuestToken = rawGuest;
    guestTokenHash = await sha256Hex(rawGuest);
  } else if (cookies['tryout_guest_sig']) {
    const verified = await hmacVerify(cookies['tryout_guest_sig'], getSessionSecret(c.env));
    if (verified) {
      rawGuestToken = verified;
      guestTokenHash = await sha256Hex(verified);
    }
  }

  c.set('auth', { user, guestTokenHash, rawGuestToken, rawSessionToken: activeRawSession });
  await next();
});

app.get('/api/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT COUNT(*) as total FROM questions').first<{ total: number }>();
  return c.json({
    ok: true,
    service: 'tryout-proasn',
    questionsLoaded: row?.total ?? 0,
    timestamp: Date.now(),
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/avatars', avatarRoutes);
app.route('/api', examRoutes);
app.route('/api/profile', profileMeRoutes);
app.route('/api/profiles', publicProfileRoutes);
app.route('/api/leaderboard', leaderboardRoutes);
app.route('/api/admin', adminRoutes);

// Compatibility alias if frontend hits /AsesmenProASN/api/*
app.all('/AsesmenProASN/api/*', async (c) => {
  const u = new URL(c.req.url);
  u.pathname = u.pathname.replace(/^\/AsesmenProASN/, '');
  const req = new Request(u.toString(), c.req.raw);
  return app.fetch(req, c.env, c.executionCtx);
});

// Serve static SPA assets & inject per-route SEO/GEO metadata on HTML responses
app.all('*', async (c) => {
  const reqUrl = new URL(c.req.url);
  if (c.req.method === 'GET' || c.req.method === 'HEAD') {
    const redirectTarget = resolveCanonicalRedirect(reqUrl);
    if (redirectTarget) {
      const redir = Response.redirect(redirectTarget, 301);
      const outRedir = new Response(null, { status: 301, headers: redir.headers });
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        outRedir.headers.set(k, v);
      }
      return outRedir;
    }
  }

  const res = await c.env.ASSETS.fetch(c.req.raw);
  const contentType = res.headers.get('content-type') || '';
  const urlPath = reqUrl.pathname;

  if ((c.req.method === 'GET' || c.req.method === 'HEAD') && contentType.includes('text/html')) {
    const seoMeta = resolveRouteSeoMeta(urlPath);
    const metaHtml = buildMetaHeadHtml(seoMeta);

    const rewritten = new HTMLRewriter()
      .on('title', {
        element(el) {
          el.remove();
        },
      })
      .on(
        'meta[name="description"], meta[name="keywords"], meta[name="robots"], meta[name="googlebot"], link[rel="canonical"], link[rel="alternate"], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]',
        {
          element(el) {
            el.remove();
          },
        }
      )
      .on('head', {
        element(el) {
          el.append(metaHtml, { html: true });
        },
      })
      .on('div#root', {
        element(el) {
          el.setInnerContent(
            `<div class="boot-shell" aria-hidden="true"><div class="boot-bar"></div></div><noscript>${seoMeta.preHydrationHtml}</noscript>`,
            { html: true }
          );
        },
      })
      .transform(res);

    const headers = new Headers(rewritten.headers);
    headers.delete('etag');
    headers.delete('content-length');
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('X-Robots-Tag', seoMeta.xRobotsTag);
    if (seoMeta.isIndexable) {
      headers.set('Link', `<${seoMeta.canonical}>; rel="canonical"`);
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    } else {
      headers.delete('Link');
      headers.set('Cache-Control', 'private, no-store');
    }
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      headers.set(k, v);
    }

    return new Response(c.req.method === 'HEAD' ? null : rewritten.body, {
      status: seoMeta.status,
      headers,
    });
  }

  const cloned = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    cloned.headers.set(k, v);
  }
  return cloned;
});

export default app;
