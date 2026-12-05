import { getApiSnapshot, saveApiSnapshot } from './offlineStore';
import type { UserProfile } from './types';

const LS_SESSION_KEY = 'proasn_persist_session_v1';
const SNAP_SESSION_KEY = 'persist_session';

interface PersistedSessionRecord {
  sessionToken: string;
  userId: string;
  updatedAt: number;
}

export async function savePersistentSession(
  sessionToken: string | null | undefined,
  user: UserProfile | null
): Promise<void> {
  if (!user) return;
  await saveApiSnapshot('auth_me', { user, googleOAuthConfigured: false });
  if (!sessionToken || sessionToken.length < 16) return;

  const rec: PersistedSessionRecord = {
    sessionToken,
    userId: user.id,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(LS_SESSION_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota failure
  }
  await saveApiSnapshot(SNAP_SESSION_KEY, rec);
}

export async function loadPersistentSessionToken(): Promise<string | null> {
  try {
    const raw = localStorage.getItem(LS_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedSessionRecord>;
      if (typeof parsed.sessionToken === 'string' && parsed.sessionToken.length >= 16) {
        return parsed.sessionToken;
      }
    }
  } catch {
    // fallback to IndexedDB snapshot
  }

  try {
    const snap = await getApiSnapshot<PersistedSessionRecord>(SNAP_SESSION_KEY);
    if (snap?.sessionToken && snap.sessionToken.length >= 16) {
      return snap.sessionToken;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function loadCachedAuthUser(): Promise<UserProfile | null> {
  try {
    const snap = await getApiSnapshot<{ user?: UserProfile | null }>('auth_me');
    return snap?.user ?? null;
  } catch {
    return null;
  }
}

export async function clearPersistentSession(): Promise<void> {
  try {
    localStorage.removeItem(LS_SESSION_KEY);
  } catch {
    // ignore
  }
  await saveApiSnapshot(SNAP_SESSION_KEY, null);
  await saveApiSnapshot('auth_me', { user: null, googleOAuthConfigured: false });
}
