export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { attemptNonce?: string } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.attemptNonce) {
    headers.set('X-Attempt-Nonce', options.attemptNonce);
  }
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });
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
