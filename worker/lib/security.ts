import type { Context } from 'hono';
import type { Env } from '../types';
import { storeRpc } from '../store_do';

const DEV_FALLBACK_SECRET = 'tryout-proasn-local-dev-secret-change-in-prod-2026';

export function getSessionSecret(env: Env): string {
  return env.SESSION_SECRET || DEV_FALLBACK_SECRET;
}

export function getClientIp(c: Context): string {
  const cf = c.req.header('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = c.req.header('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return '127.0.0.1';
}

export function randomId(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
  return `${payload}.${base64UrlEncode(sig)}`;
}

export async function hmacVerify(signed: string, secret: string): Promise<string | null> {
  const dot = signed.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = signed.slice(0, dot);
  const sigB64 = signed.slice(dot + 1);
  const expected = await hmacSign(payload, secret);
  const expectedSig = expected.slice(expected.lastIndexOf('.') + 1);
  if (!constantTimeEqual(sigB64, expectedSig)) return null;
  return payload;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// PBKDF2-SHA256 using native Web Crypto (fast inside CF Workers 10ms CPU budget)
const PBKDF2_ITERATIONS = 100_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${base64UrlEncode(salt)}$${base64UrlEncode(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000) return false;
  const salt = base64UrlDecode(parts[2]);
  const expectedHash = parts[3];
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256
  );
  const actualHash = base64UrlEncode(new Uint8Array(bits));
  return constantTimeEqual(actualHash, expectedHash);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

// 400 days is the maximum browser cookie lifetime under RFC 6265bis; server sessions never expire (expires_at = 0)
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 400; // 400 days
export const PERMANENT_SESSION_EXPIRES_AT = 0;

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge?: number; httpOnly?: boolean; secure?: boolean; sameSite?: 'Lax' | 'Strict' | 'None'; path?: string }
): string {
  const segs = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? '/'}`];
  if (opts.maxAge !== undefined) {
    segs.push(`Max-Age=${opts.maxAge}`);
    segs.push(`Expires=${new Date(Date.now() + opts.maxAge * 1000).toUTCString()}`);
  }
  if (opts.httpOnly !== false) segs.push('HttpOnly');
  if (opts.secure) segs.push('Secure');
  segs.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  return segs.join('; ');
}

export function isHttpsRequest(req: Request): boolean {
  const u = new URL(req.url);
  return u.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
}

export function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const referer = req.headers.get('referer');
  const host = req.headers.get('host') || new URL(req.url).host;
  const checkHost = (val: string | null): boolean => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.host === host || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  };
  if (origin && !checkHost(origin)) return false;
  if (!origin && referer && !checkHost(referer)) return false;
  return true;
}

export const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export const BLOCKED_SCAN_PATTERNS = [
  /\.php$/i,
  /\.env/i,
  /\.git/i,
  /^\/wp-/i,
  /xmlrpc/i,
  /\.sql$/i,
  /\.bak$/i,
];

export async function checkRateLimit(
  env: Env,
  bucketKey: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  try {
    const res = await storeRpc<{ ok: boolean; allowed: boolean; remaining: number; resetAt: number }>(
      env,
      'checkRateLimit',
      { bucketKey, limit, windowMs }
    );
    if (res && typeof res.allowed === 'boolean') return res;
  } catch {
    // Allow gracefully on transient DO hiccup
  }
  return { allowed: true, remaining: limit, resetAt: Date.now() + windowMs };
}
