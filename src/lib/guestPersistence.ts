import { GUEST_TOKEN_REGEX, sanitizeGuestName } from '../../worker/lib/guest';
import type { LocalGuestAttemptRef } from './types';

const IDENTITY_KEY = 'proasn_guest_identity_v1';
const ATTEMPTS_KEY = 'proasn_guest_attempts_v1';
const DISMISSED_KEY = 'proasn_guest_claim_dismissed_v1';
const MAX_LOCAL_ATTEMPTS = 50;

export interface GuestIdentity {
  guestToken: string;
  guestName: string;
  isCustomName: boolean;
  updatedAt: number;
}

function emitGuestLocalUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('proasn:guest-local-updated'));
  }
}

export function loadGuestIdentity(): GuestIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestIdentity>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      guestToken: typeof parsed.guestToken === 'string' && GUEST_TOKEN_REGEX.test(parsed.guestToken) ? parsed.guestToken : '',
      guestName: sanitizeGuestName(parsed.guestName) || '',
      isCustomName: Boolean(parsed.isCustomName),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveGuestIdentity(partial: {
  guestToken?: string;
  guestName?: string;
  isCustomName?: boolean;
}): GuestIdentity | null {
  try {
    const prev = loadGuestIdentity();
    const nextToken =
      partial.guestToken && GUEST_TOKEN_REGEX.test(partial.guestToken)
        ? partial.guestToken
        : prev?.guestToken || '';
    const nextName =
      partial.guestName !== undefined
        ? sanitizeGuestName(partial.guestName) || ''
        : prev?.guestName || '';
    const next: GuestIdentity = {
      guestToken: nextToken,
      guestName: nextName,
      isCustomName:
        partial.isCustomName !== undefined ? partial.isCustomName : prev?.isCustomName ?? Boolean(nextName),
      updatedAt: Date.now(),
    };
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(next));
    emitGuestLocalUpdated();
    return next;
  } catch {
    return null;
  }
}

export function getDeviceGuestToken(): string | null {
  const id = loadGuestIdentity();
  if (id?.guestToken && GUEST_TOKEN_REGEX.test(id.guestToken)) {
    return id.guestToken;
  }
  const attempts = loadLocalGuestAttempts();
  for (const a of attempts) {
    if (a.guestToken && GUEST_TOKEN_REGEX.test(a.guestToken)) {
      return a.guestToken;
    }
  }
  return null;
}

export function loadLocalGuestAttempts(): LocalGuestAttemptRef[] {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is LocalGuestAttemptRef => Boolean(x && typeof x.attemptId === 'string' && x.attemptId))
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      .slice(0, MAX_LOCAL_ATTEMPTS);
  } catch {
    return [];
  }
}

export function upsertLocalGuestAttempt(entry: LocalGuestAttemptRef): void {
  try {
    const list = loadLocalGuestAttempts();
    const idx = list.findIndex((item) => item.attemptId === entry.attemptId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...entry };
    } else {
      list.unshift(entry);
    }
    const sorted = list
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      .slice(0, MAX_LOCAL_ATTEMPTS);
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(sorted));
    emitGuestLocalUpdated();
  } catch {
    // ignore storage errors
  }
}

export function updateLocalGuestAttempt(attemptId: string, patch: Partial<LocalGuestAttemptRef>): void {
  try {
    const list = loadLocalGuestAttempts();
    const idx = list.findIndex((item) => item.attemptId === attemptId);
    if (idx < 0) return;
    list[idx] = { ...list[idx], ...patch };
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(list));
    emitGuestLocalUpdated();
  } catch {
    // ignore storage errors
  }
}

export function removeLocalGuestAttempts(attemptIds: string[]): void {
  if (!attemptIds.length) return;
  try {
    const delSet = new Set(attemptIds);
    const next = loadLocalGuestAttempts().filter((a) => !delSet.has(a.attemptId));
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    emitGuestLocalUpdated();
  } catch {
    // ignore storage errors
  }
}

export function getGuestTokenForAttempt(attemptId: string): string | null {
  if (attemptId) {
    const list = loadLocalGuestAttempts();
    const hit = list.find((a) => a.attemptId === attemptId);
    if (hit?.guestToken && GUEST_TOKEN_REGEX.test(hit.guestToken)) {
      return hit.guestToken;
    }
  }
  return getDeviceGuestToken();
}

export function getAllKnownGuestTokens(): string[] {
  const out = new Set<string>();
  const id = loadGuestIdentity();
  if (id?.guestToken && GUEST_TOKEN_REGEX.test(id.guestToken)) {
    out.add(id.guestToken);
  }
  for (const a of loadLocalGuestAttempts()) {
    if (a.guestToken && GUEST_TOKEN_REGEX.test(a.guestToken)) {
      out.add(a.guestToken);
    }
  }
  return Array.from(out).slice(0, 20);
}

function loadDismissedMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function isGuestAttemptDismissedForUser(userId: string, attemptId: string): boolean {
  if (!userId || !attemptId) return false;
  const map = loadDismissedMap();
  const arr = Array.isArray(map[userId]) ? map[userId] : [];
  return arr.includes(attemptId);
}

export function markGuestAttemptsDismissedForUser(userId: string, attemptIds: string[]): void {
  if (!userId || !attemptIds.length) return;
  try {
    const map = loadDismissedMap();
    const set = new Set<string>(Array.isArray(map[userId]) ? map[userId] : []);
    for (const id of attemptIds) {
      if (id) set.add(id);
    }
    map[userId] = Array.from(set).slice(-100);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearGuestSessionLocal(): void {
  try {
    localStorage.removeItem(IDENTITY_KEY);
    localStorage.removeItem(ATTEMPTS_KEY);
    localStorage.removeItem(DISMISSED_KEY);
    emitGuestLocalUpdated();
  } catch {
    // ignore
  }
}
