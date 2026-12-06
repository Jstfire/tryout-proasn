import { Hono } from 'hono';
import { z } from 'zod';
import type { AppVariables, Env, UserRow } from '../types';
import {
  PERMANENT_SESSION_EXPIRES_AT,
  SESSION_MAX_AGE_SEC,
  base64UrlEncode,
  checkRateLimit,
  getSessionSecret,
  hashPassword,
  hmacSign,
  hmacVerify,
  isHttpsRequest,
  parseCookies,
  randomId,
  serializeCookie,
  sha256Hex,
  verifyPassword,
} from '../lib/security';
import {
  deleteDriveFileQuietly,
  detectImageMimeByMagicBytes,
  fetchDriveFileMedia,
  uploadAvatarToDrive,
} from '../lib/gdrive';
import { storeRpc } from '../store_do';
import { isAccountDisabled, isRootSuperadminUsername, resolveUserRole } from '../lib/roles';

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,24}$/, 'Username hanya boleh huruf, angka, atau underscore (3-24 karakter)')
    .refine(
      (v) => !['me', 'admin', 'guest', 'login', 'register', 'api', 'root', 'system'].includes(v.toLowerCase()),
      'Username tersebut dicadangkan oleh sistem'
    ),
  email: z.string().trim().email('Format email tidak valid').max(120),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter').max(100),
});

const LoginSchema = z.object({
  identifier: z.string().trim().min(2).max(120),
  password: z.string().min(1).max(100),
});

const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  instansi: z.string().trim().min(2).max(100).optional(),
  jabatan: z.string().trim().min(2).max(100).optional(),
  jenjang_target: z.enum(['Pelaksana / Terampil', 'Ahli Pertama', 'Ahli Muda', 'Ahli Madya', 'JPT Pratama']).optional(),
  bio: z.string().trim().max(240).optional(),
  presetAvatar: z.string().regex(/^asn-(0[1-9]|1[0-6])$/).optional(),
});

export function sanitizeUser(u: UserRow) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    avatarType: u.avatar_type,
    avatarValue: u.avatar_value,
    instansi: u.instansi,
    jabatan: u.jabatan,
    jenjangTarget: u.jenjang_target,
    bio: u.bio,
    xp: u.xp,
    streakBest: u.streak_best,
    role: resolveUserRole(u),
    isDisabled: isAccountDisabled(u),
    createdAt: u.created_at,
  };
}

async function emitSessionCookies(c: any, userId: string, rawToken: string, tokenHash: string): Promise<void> {
  const secure = isHttpsRequest(c.req.raw);
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_session', rawToken, {
      maxAge: SESSION_MAX_AGE_SEC,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );

  // Permanent HMAC-signed auth backup cookie (revoked only on explicit logout)
  const sigToken = await hmacSign(JSON.stringify({ uid: userId, th: tokenHash, perm: 1 }), getSessionSecret(c.env));
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_auth_sig', sigToken, {
      maxAge: SESSION_MAX_AGE_SEC,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );
}

async function createSessionForUser(c: any, userId: string): Promise<string> {
  const rawToken = randomId(32);
  const tokenHash = await sha256Hex(rawToken);
  await storeRpc(c.env, 'createSession', { tokenHash, userId, expiresAt: PERMANENT_SESSION_EXPIRES_AT });
  await emitSessionCookies(c, userId, rawToken, tokenHash);
  return rawToken;
}

authRoutes.get('/me', async (c) => {
  const auth = c.get('auth');
  const googleConfigured = Boolean(c.env.GOOGLE_LOGIN_CLIENT_ID && c.env.GOOGLE_LOGIN_CLIENT_SECRET);
  if (!auth.user) {
    return c.json({
      ok: true,
      user: null,
      isGuest: true,
      googleOAuthConfigured: googleConfigured,
    });
  }
  if (auth.rawSessionToken) {
    const th = await sha256Hex(auth.rawSessionToken);
    await emitSessionCookies(c, auth.user.id, auth.rawSessionToken, th);
  }
  return c.json({
    ok: true,
    user: sanitizeUser(auth.user),
    sessionToken: auth.rawSessionToken || undefined,
    isGuest: false,
    googleOAuthConfigured: googleConfigured,
  });
});

const RestoreSessionSchema = z.object({
  sessionToken: z.string().min(32).max(128),
});

authRoutes.post('/restore-session', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `restore:${ip}`, 60, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak percobaan pemulihan sesi.' }, 429);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Payload JSON tidak valid' }, 400);
  }

  const parsed = RestoreSessionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Token sesi tidak valid' }, 400);
  }

  const rawToken = parsed.data.sessionToken;
  const tokenHash = await sha256Hex(rawToken);
  const doSess = await storeRpc<{ user: UserRow | null }>(c.env, 'getSession', { tokenHash }).catch(() => ({
    user: null,
  }));
  if (!doSess.user) {
    return c.json({ ok: false, error: 'Sesi sudah keluar atau tidak valid' }, 401);
  }
  if (isAccountDisabled(doSess.user)) {
    return c.json({ ok: false, error: 'Akun Anda dinonaktifkan oleh Superadmin.' }, 403);
  }

  await emitSessionCookies(c, doSess.user.id, rawToken, tokenHash);
  return c.json({
    ok: true,
    user: sanitizeUser(doSess.user),
    sessionToken: rawToken,
  });
});

authRoutes.post('/register', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `reg:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.' }, 429);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Payload JSON tidak valid' }, 400);
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid' }, 400);
  }

  const { name, username, email, password } = parsed.data;
  const usernameLower = username.toLowerCase();
  const emailLower = email.toLowerCase();

  let existing: { id: string; username: string; email: string } | null =
    (await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByUsernameEmail', { usernameLower, emailLower })).user;
  if (!existing) {
    try {
      existing = await c.env.DB.prepare(
        'SELECT id, username, email FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1'
      )
        .bind(usernameLower, emailLower)
        .first<{ id: string; username: string; email: string }>();
    } catch {
      existing = null;
    }
  }

  if (existing) {
    const field = existing.username.toLowerCase() === usernameLower ? 'Username' : 'Email';
    return c.json({ ok: false, error: `${field} sudah terdaftar. Silakan gunakan yang lain atau login.` }, 409);
  }

  const userId = `usr_${randomId(10)}`;
  const passwordHash = await hashPassword(password);
  const now = Date.now();
  const avatarNum = String((Math.floor(Math.random() * 16) % 16) + 1).padStart(2, '0');

  const newUser: UserRow = {
    id: userId,
    name,
    username,
    email: emailLower,
    password_hash: passwordHash,
    google_sub: null,
    avatar_type: 'preset',
    avatar_value: `asn-${avatarNum}`,
    avatar_drive_id: null,
    instansi: 'Umum / Pemerintah Daerah',
    jabatan: 'Calon / Peserta ProASN',
    jenjang_target: 'Ahli Pertama',
    bio: '',
    xp: 0,
    streak_best: 0,
    role: resolveUserRole({ username }),
    is_disabled: false,
    created_at: now,
    updated_at: now,
  };

  await storeRpc(c.env, 'upsertUser', { user: newUser });

  const sessionToken = await createSessionForUser(c, newUser.id);
  return c.json({ ok: true, user: sanitizeUser(newUser), sessionToken }, 201);
});

authRoutes.post('/login', async (c) => {
  const ip = c.get('clientIp');
  const rl = await checkRateLimit(c.env, `login:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Terlalu banyak percobaan login. Tunggu 15 menit.' }, 429);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Payload JSON tidak valid' }, 400);
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Masukkan username/email dan kata sandi yang valid' }, 400);
  }

  const ident = parsed.data.identifier.toLowerCase();
  let user = (await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByIdentifier', { identifier: ident })).user;
  if (!user) {
    try {
      user = await c.env.DB.prepare('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1')
        .bind(ident, ident)
        .first<UserRow>();
      if (user) {
        await storeRpc(c.env, 'upsertUser', { user }).catch(() => {});
      }
    } catch {
      user = null;
    }
  }

  if (!user || !user.password_hash) {
    return c.json({ ok: false, error: 'Username/email atau kata sandi salah' }, 401);
  }

  const ok = await verifyPassword(parsed.data.password, user.password_hash);
  if (!ok) {
    return c.json({ ok: false, error: 'Username/email atau kata sandi salah' }, 401);
  }
  if (isAccountDisabled(user)) {
    return c.json({ ok: false, error: 'Akun Anda dinonaktifkan oleh Superadmin.' }, 403);
  }

  const sessionToken = await createSessionForUser(c, user.id);
  return c.json({ ok: true, user: sanitizeUser(user), sessionToken });
});

authRoutes.post('/logout', async (c) => {
  const cookies = parseCookies(c.req.header('cookie'));
  const body = await c.req.json().catch(() => null);
  const hashesToRevoke = new Set<string>();

  const cookieToken = cookies['tryout_session'];
  if (cookieToken) {
    hashesToRevoke.add(await sha256Hex(cookieToken));
  }
  if (body && typeof body.sessionToken === 'string' && body.sessionToken.length >= 16) {
    hashesToRevoke.add(await sha256Hex(body.sessionToken));
  }
  if (cookies['tryout_auth_sig']) {
    const verifiedSig = await hmacVerify(cookies['tryout_auth_sig'], getSessionSecret(c.env));
    if (verifiedSig) {
      try {
        const parsedSig = JSON.parse(verifiedSig) as { th?: string };
        if (parsedSig.th) hashesToRevoke.add(parsedSig.th);
      } catch {
        // ignore
      }
    }
  }

  for (const tokenHash of hashesToRevoke) {
    await storeRpc(c.env, 'deleteSession', { tokenHash }).catch(() => {});
    try {
      await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    } catch {
      // ignore
    }
  }
  const secure = isHttpsRequest(c.req.raw);
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_session', '', {
      maxAge: 0,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_auth_sig', '', {
      maxAge: 0,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );
  return c.json({ ok: true });
});

authRoutes.delete('/me', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Autentikasi diperlukan' }, 401);
  if (isRootSuperadminUsername(auth.user.username)) {
    return c.json({ ok: false, error: 'Akun Superadmin utama tidak dapat dihapus.' }, 403);
  }
  if (auth.user.avatar_drive_id) {
    await deleteDriveFileQuietly(c.env, auth.user.avatar_drive_id).catch(() => {});
  }
  await storeRpc(c.env, 'deleteSelfAccount', { userId: auth.user.id });
  try {
    await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(auth.user.id).run();
  } catch {
    // ignore
  }
  const secure = isHttpsRequest(c.req.raw);
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_session', '', {
      maxAge: 0,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_auth_sig', '', {
      maxAge: 0,
      httpOnly: true,
      secure,
      sameSite: 'Lax',
    }),
    { append: true }
  );
  return c.json({ ok: true });
});

// Google OAuth2 Authorization Code + PKCE S256
authRoutes.get('/google', async (c) => {
  const clientId = c.env.GOOGLE_LOGIN_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_LOGIN_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return c.redirect('/AsesmenProASN/login?error=google_not_configured');
  }

  const state = randomId(16);
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = base64UrlEncode(verifierBytes);
  const challengeDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(challengeDigest));

  const signedPayload = await hmacSign(JSON.stringify({ state, verifier, exp: Date.now() + 600_000 }), getSessionSecret(c.env));
  c.header(
    'Set-Cookie',
    serializeCookie('tryout_oauth_pkce', signedPayload, {
      maxAge: 600,
      httpOnly: true,
      secure: isHttpsRequest(c.req.raw),
      sameSite: 'Lax',
    }),
    { append: true }
  );

  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');

  return c.redirect(authUrl.toString());
});

authRoutes.get('/google/callback', async (c) => {
  const clientId = c.env.GOOGLE_LOGIN_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_LOGIN_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return c.redirect('/AsesmenProASN/login?error=google_not_configured');
  }

  const code = c.req.query('code');
  const state = c.req.query('state');
  const errParam = c.req.query('error');
  if (errParam || !code || !state) {
    return c.redirect('/AsesmenProASN/login?error=google_cancelled');
  }

  const cookies = parseCookies(c.req.header('cookie'));
  const pkceCookie = cookies['tryout_oauth_pkce'];
  if (!pkceCookie) return c.redirect('/AsesmenProASN/login?error=oauth_state_missing');

  const verifiedStr = await hmacVerify(pkceCookie, getSessionSecret(c.env));
  if (!verifiedStr) return c.redirect('/AsesmenProASN/login?error=oauth_state_invalid');

  const pkceData = JSON.parse(verifiedStr) as { state: string; verifier: string; exp: number };
  if (pkceData.state !== state || pkceData.exp < Date.now()) {
    return c.redirect('/AsesmenProASN/login?error=oauth_state_expired');
  }

  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      code_verifier: pkceData.verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenRes.ok) {
    return c.redirect('/AsesmenProASN/login?error=google_token_exchange_failed');
  }

  const tokJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokJson.access_token) {
    return c.redirect('/AsesmenProASN/login?error=google_no_token');
  }

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokJson.access_token}` },
  });
  if (!infoRes.ok) {
    return c.redirect('/AsesmenProASN/login?error=google_userinfo_failed');
  }

  const profile = (await infoRes.json()) as { sub: string; email?: string; name?: string; picture?: string };
  if (!profile.email) {
    return c.redirect('/AsesmenProASN/login?error=google_no_email');
  }

  const emailLower = profile.email.toLowerCase();
  let user = (
    await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByGoogleOrEmail', {
      googleSub: profile.sub,
      emailLower,
    })
  ).user;
  if (!user) {
    try {
      user = await c.env.DB.prepare('SELECT * FROM users WHERE google_sub = ? OR lower(email) = ? LIMIT 1')
        .bind(profile.sub, emailLower)
        .first<UserRow>();
    } catch {
      user = null;
    }
  }

  const now = Date.now();
  if (!user) {
    const baseU = emailLower.split('@')[0].replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'asn';
    let cand = baseU;
    for (let i = 0; i < 6; i++) {
      const doClash = (
        await storeRpc<{ user: UserRow | null }>(c.env, 'findUserByUsernameEmail', {
          usernameLower: cand,
          emailLower: '',
        })
      ).user;
      let d1Clash = null;
      if (!doClash) {
        try {
          d1Clash = await c.env.DB.prepare('SELECT id FROM users WHERE lower(username) = ?').bind(cand).first();
        } catch {
          d1Clash = null;
        }
      }
      if (!doClash && !d1Clash) break;
      cand = `${baseU.slice(0, 14)}_${Math.floor(100 + Math.random() * 899)}`;
    }
    const uid = `usr_${randomId(10)}`;
    const avType = profile.picture ? 'google' : 'preset';
    const avVal = profile.picture || 'asn-01';
    user = {
      id: uid,
      name: (profile.name || cand).slice(0, 80),
      username: cand,
      email: emailLower,
      password_hash: null,
      google_sub: profile.sub,
      avatar_type: avType,
      avatar_value: avVal,
      avatar_drive_id: null,
      instansi: 'Umum / Pemerintah Daerah',
      jabatan: 'Calon / Peserta ProASN',
      jenjang_target: 'Ahli Pertama',
      bio: '',
      xp: 0,
      streak_best: 0,
      role: resolveUserRole({ username: cand }),
      is_disabled: false,
      created_at: now,
      updated_at: now,
    };
    await storeRpc(c.env, 'upsertUser', { user });
  } else if (!user.google_sub) {
    user = { ...user, google_sub: profile.sub, updated_at: now };
    await storeRpc(c.env, 'upsertUser', { user });
  }

  if (!user) return c.redirect('/AsesmenProASN/login?error=user_create_failed');
  if (isAccountDisabled(user)) {
    return c.redirect('/AsesmenProASN/login?error=account_disabled');
  }

  c.header(
    'Set-Cookie',
    serializeCookie('tryout_oauth_pkce', '', { maxAge: 0, httpOnly: true, secure: isHttpsRequest(c.req.raw), sameSite: 'Lax' }),
    { append: true }
  );
  await createSessionForUser(c, user.id);
  return c.redirect('/AsesmenProASN');
});

authRoutes.patch('/profile', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Silakan login terlebih dahulu' }, 401);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'JSON tidak valid' }, 400);
  }

  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: parsed.error.issues[0]?.message || 'Input tidak valid' }, 400);
  }

  const d = parsed.data;
  const now = Date.now();
  const nextName = d.name ?? auth.user.name;
  const nextInstansi = d.instansi ?? auth.user.instansi;
  const nextJabatan = d.jabatan ?? auth.user.jabatan;
  const nextJenjang = d.jenjang_target ?? auth.user.jenjang_target;
  const nextBio = d.bio ?? auth.user.bio;

  let nextAvType = auth.user.avatar_type;
  let nextAvVal = auth.user.avatar_value;
  let nextDriveId = auth.user.avatar_drive_id;

  if (d.presetAvatar) {
    if (auth.user.avatar_drive_id) {
      await deleteDriveFileQuietly(c.env, auth.user.avatar_drive_id);
    }
    nextAvType = 'preset';
    nextAvVal = d.presetAvatar;
    nextDriveId = null;
  }

  const updatedUser: UserRow = {
    ...auth.user,
    name: nextName,
    instansi: nextInstansi,
    jabatan: nextJabatan,
    jenjang_target: nextJenjang,
    bio: nextBio,
    avatar_type: nextAvType,
    avatar_value: nextAvVal,
    avatar_drive_id: nextDriveId,
    updated_at: now,
  };
  await storeRpc(c.env, 'upsertUser', { user: updatedUser });
  return c.json({ ok: true, user: sanitizeUser(updatedUser) });
});

export const avatarRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

avatarRoutes.post('/upload', async (c) => {
  const auth = c.get('auth');
  if (!auth.user) return c.json({ ok: false, error: 'Login diperlukan untuk mengunggah avatar' }, 401);

  const rl = await checkRateLimit(c.env, `avup:${auth.user.id}`, 20, 60 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ ok: false, error: 'Batas unggah avatar tercapai (maksimal 20/jam).' }, 429);
  }

  const ctype = c.req.header('content-type') || '';
  if (!ctype.toLowerCase().includes('multipart/form-data')) {
    return c.json({ ok: false, error: 'Harus mengirim multipart/form-data' }, 400);
  }

  const form = await c.req.formData();
  const rawEntry = form.get('file');
  if (!rawEntry || typeof rawEntry === 'string') {
    return c.json({ ok: false, error: 'Berkas gambar (field: file) wajib disertakan' }, 400);
  }
  const file = rawEntry as unknown as Blob;

  const MAX_BYTES = 2 * 1024 * 1024; // 2MB
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return c.json({ ok: false, error: 'Ukuran gambar harus di bawah 2 MB' }, 400);
  }

  const buf = new Uint8Array(await file.arrayBuffer());
  const detectedMime = detectImageMimeByMagicBytes(buf);
  if (!detectedMime) {
    return c.json({ ok: false, error: 'Format tidak valid. Gunakan gambar PNG, JPG, atau WebP asli.' }, 400);
  }

  const ext = detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';
  const safeName = `avatar-${auth.user.username}-${Date.now()}.${ext}`;

  let uploaded: { id: string; name: string };
  try {
    uploaded = await uploadAvatarToDrive(c.env, buf, safeName, detectedMime);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('belum dikonfigurasi')) {
      return c.json({ ok: false, error: 'Layanan Google Drive belum dikonfigurasi pada server ini', code: 'DRIVE_UNAVAILABLE' }, 503);
    }
    return c.json({ ok: false, error: 'Gagal mengunggah avatar ke penyimpanan awan', code: 'DRIVE_UPLOAD_FAILED' }, 502);
  }

  if (auth.user.avatar_drive_id && auth.user.avatar_drive_id !== uploaded.id) {
    await deleteDriveFileQuietly(c.env, auth.user.avatar_drive_id);
  }

  const avatarProxyUrl = `/api/avatars/${uploaded.id}`;
  const updatedUser: UserRow = {
    ...auth.user,
    avatar_type: 'drive',
    avatar_value: avatarProxyUrl,
    avatar_drive_id: uploaded.id,
    updated_at: Date.now(),
  };
  await storeRpc(c.env, 'upsertUser', { user: updatedUser });
  return c.json({ ok: true, avatarUrl: avatarProxyUrl, driveId: uploaded.id, user: sanitizeUser(updatedUser) });
});

// Strict DB-validated Drive avatar proxy (never proxies arbitrary Drive file IDs!)
avatarRoutes.get('/:fileId', async (c) => {
  const fileId = c.req.param('fileId');
  if (!/^[a-zA-Z0-9_-]{10,80}$/.test(fileId)) {
    return c.json({ ok: false, error: 'ID avatar tidak valid' }, 400);
  }

  let found = (await storeRpc<{ found: boolean }>(c.env, 'findUserByAvatarDriveId', { fileId })).found;
  if (!found) {
    try {
      const owner = await c.env.DB.prepare('SELECT id FROM users WHERE avatar_drive_id = ? LIMIT 1').bind(fileId).first();
      found = Boolean(owner);
    } catch {
      found = false;
    }
  }
  if (!found) {
    return c.json({ ok: false, error: 'Avatar tidak ditemukan' }, 404);
  }

  const driveRes = await fetchDriveFileMedia(c.env, fileId);
  if (!driveRes.ok) {
    return c.json({ ok: false, error: 'Gagal memuat avatar dari penyimpanan' }, 502);
  }

  const contentType = driveRes.headers.get('content-type') || 'image/png';
  const safeMime = contentType.startsWith('image/') && !contentType.includes('svg') ? contentType : 'image/png';
  return new Response(driveRes.body, {
    status: 200,
    headers: {
      'Content-Type': safeMime,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
