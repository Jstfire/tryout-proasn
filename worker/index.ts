import { Hono } from 'hono';
import type { AppVariables, Env, UserRow } from './types';
import {
  BLOCKED_SCAN_PATTERNS,
  SECURITY_HEADERS,
  getClientIp,
  getSessionSecret,
  hmacVerify,
  isAllowedOrigin,
  parseCookies,
  sha256Hex,
} from './lib/security';
import { buildMetaHeadHtml, resolveCanonicalRedirect, resolveRouteSeoMeta } from './lib/seo';
import { authRoutes, avatarRoutes } from './routes/auth';
import { examRoutes } from './routes/exam';
import { leaderboardRoutes, profileMeRoutes, publicProfileRoutes } from './routes/profile_leaderboard';

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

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
  const rawSession = cookies['tryout_session'];
  if (rawSession) {
    const tokenHash = await sha256Hex(rawSession);
    const sess = await c.env.DB.prepare(
      'SELECT user_id, expires_at FROM sessions WHERE token_hash = ? LIMIT 1'
    )
      .bind(tokenHash)
      .first<{ user_id: string; expires_at: number }>();

    if (sess && sess.expires_at > Date.now()) {
      user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').bind(sess.user_id).first<UserRow>();
    }
  }

  let guestTokenHash: string | null = null;
  let rawGuestToken: string | null = null;
  const rawGuest = cookies['tryout_guest'];
  if (rawGuest && !user) {
    rawGuestToken = rawGuest;
    guestTokenHash = await sha256Hex(rawGuest);
  } else if (cookies['tryout_guest_sig'] && !user) {
    const verified = await hmacVerify(cookies['tryout_guest_sig'], getSessionSecret(c.env));
    if (verified) {
      rawGuestToken = verified;
      guestTokenHash = await sha256Hex(verified);
    }
  }

  c.set('auth', { user, guestTokenHash, rawGuestToken });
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
