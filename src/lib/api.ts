import { getDeviceGuestToken, getGuestTokenForAttempt } from './guestPersistence';
import { handleOfflineApi } from './offlineEngine';
import { getOfflineAttempt, hasOfflineAttempt, saveApiSnapshot } from './offlineStore';

function extractOfflineAttemptId(path: string): string | null {
  const match = path.match(/\/attempts\/(off_att_[a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function extractAnyAttemptId(path: string): string | null {
  const match = path.match(/\/attempts\/((?:off_)?att_[a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function isResultReadPath(path: string): boolean {
  return /\/attempts\/(?:off_)?att_[a-zA-Z0-9_-]+\/result(?:\?|$)/.test(path);
}

function resolveSnapshotKey(path: string): string | null {
  try {
    const u = new URL(path, 'https://tryout.buseldata.com');
    const clean = u.pathname.replace(/^\/AsesmenProASN/, '');
    if (clean === '/api/auth/me') return 'auth_me';
    if (clean === '/api/sets') return 'sets';
    if (clean === '/api/profile/me') {
      return `profile_me:${u.searchParams.get('tab') || 'akumulasi'}`;
    }
    if (clean === '/api/leaderboard') {
      return `leaderboard:${u.searchParams.get('tab') || 'akumulasi'}:${u.searchParams.get('participant') || 'user'}:${u.searchParams.get('setId') || 'all'}:${
        u.searchParams.get('view') || 'best'
      }:${u.searchParams.get('subtest') || 'all'}`;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { attemptNonce?: string } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const offlineAttemptId = extractOfflineAttemptId(path);
  const anyAttemptId = extractAnyAttemptId(path);
  const onlineAttemptId = anyAttemptId && !offlineAttemptId ? anyAttemptId : null;

  if (offline) {
    if (onlineAttemptId) {
      const err = new Error('Koneksi internet terputus sementara. Menunggu jaringan kembali...') as Error & {
        status?: number;
        code?: string;
      };
      err.status = 0;
      err.code = 'NETWORK_OFFLINE';
      throw err;
    }
    return handleOfflineApi<T>(path, options);
  }

  let localOfflineRecord: Awaited<ReturnType<typeof getOfflineAttempt>> = null;
  if (offlineAttemptId) {
    if (method === 'GET' && isResultReadPath(path)) {
      localOfflineRecord = await getOfflineAttempt(offlineAttemptId);
      if (localOfflineRecord && !localOfflineRecord.synced_at) {
        return handleOfflineApi<T>(path, options);
      }
      // If already synced (or not stored locally), prefer fresh server state first!
    } else if (await hasOfflineAttempt(offlineAttemptId)) {
      return handleOfflineApi<T>(path, options);
    }
  }

  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.attemptNonce) {
    headers.set('X-Attempt-Nonce', options.attemptNonce);
  }
  const guestTok = anyAttemptId ? getGuestTokenForAttempt(anyAttemptId) : getDeviceGuestToken();
  if (guestTok && !headers.has('X-Guest-Token')) {
    headers.set('X-Guest-Token', guestTok);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof TypeError) {
      if (onlineAttemptId) {
        const netErr = new Error('Koneksi internet terputus sementara. Menunggu jaringan kembali...') as Error & {
          status?: number;
          code?: string;
        };
        netErr.status = 0;
        netErr.code = 'NETWORK_OFFLINE';
        throw netErr;
      }
      return handleOfflineApi<T>(path, options);
    }
    throw err;
  }

  if (res.status === 404 && offlineAttemptId && method === 'GET' && isResultReadPath(path) && localOfflineRecord) {
    return handleOfflineApi<T>(path, options);
  }

  const data = await res.json().catch(() => ({
    ok: false,
    error:
      res.status >= 500
        ? `Gangguan sementara pada server (HTTP ${res.status}). Silakan coba lagi.`
        : `Permintaan gagal (HTTP ${res.status})`,
  }));
  if (!res.ok) {
    const err = new Error(data?.error || `Permintaan gagal (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  if (method === 'GET') {
    const snapKey = resolveSnapshotKey(path);
    if (snapKey) {
      void saveApiSnapshot(snapKey, data);
    }
  }

  return data as T;
}

export function getStoredNonce(attemptId: string): string {
  try {
    return sessionStorage.getItem(`proasn_nonce_${attemptId}`) || localStorage.getItem(`proasn_nonce_${attemptId}`) || '';
  } catch {
    return '';
  }
}

export function saveAttemptNonce(attemptId: string, nonce: string): void {
  try {
    sessionStorage.setItem(`proasn_nonce_${attemptId}`, nonce);
    localStorage.setItem(`proasn_nonce_${attemptId}`, nonce);
  } catch {
    // ignore storage limits
  }
}

export function formatDurationClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMinutesLabel(sec: number): string {
  const mins = sec / 60;
  if (Number.isInteger(mins)) return `${mins} mnt`;
  return `${mins.toFixed(1).replace('.', ',')} mnt`;
}
