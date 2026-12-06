import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import {
  clearPersistentSession,
  loadCachedAuthUser,
  loadPersistentSessionToken,
  savePersistentSession,
} from '../lib/authPersistence';
import type { UserProfile } from '../lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  googleOAuthConfigured: boolean;
  refreshUser: () => Promise<void>;
  setUserDirect: (u: UserProfile | null, sessionToken?: string | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  googleOAuthConfigured: false,
  refreshUser: async () => {},
  setUserDirect: () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);

  const setUserDirect = useCallback((u: UserProfile | null, sessionToken?: string | null) => {
    setUser(u);
    if (u) {
      void savePersistentSession(sessionToken, u);
    } else {
      void clearPersistentSession();
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{
        user: UserProfile | null;
        sessionToken?: string;
        googleOAuthConfigured: boolean;
      }>('/api/auth/me');
      setGoogleOAuthConfigured(Boolean(res.googleOAuthConfigured));

      if (res.user) {
        setUser(res.user);
        void savePersistentSession(res.sessionToken, res.user);
        return;
      }

      // If cookies were evicted by browser/PWA OS cleanup, silently restore permanent session when online
      if (typeof navigator === 'undefined' || navigator.onLine) {
        const savedToken = await loadPersistentSessionToken();
        if (savedToken) {
          try {
            const restored = await apiFetch<{
              ok: boolean;
              user: UserProfile | null;
              sessionToken?: string;
            }>('/api/auth/restore-session', {
              method: 'POST',
              body: JSON.stringify({ sessionToken: savedToken }),
            });
            if (restored.user) {
              setUser(restored.user);
              await savePersistentSession(restored.sessionToken || savedToken, restored.user);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('proasn:auth-changed', {
                    detail: { userId: restored.user.id, restored: true },
                  })
                );
              }
              return;
            }
          } catch (restoreErr: any) {
            if (restoreErr?.status === 401 || restoreErr?.status === 400) {
              await clearPersistentSession();
              setUser(null);
              return;
            }
            // Transient error: fall back to cached user so user is never randomly logged out
            const cached = await loadCachedAuthUser();
            if (cached) {
              setUser(cached);
              return;
            }
          }
        }
      }

      setUser(null);
    } catch {
      // Offline or transient error: preserve current user or cached user profile
      setUser((prev) => prev);
      const cached = await loadCachedAuthUser();
      if (cached) {
        setUser((prev) => prev || cached);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRestoreTrigger = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void refreshUser();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onRestoreTrigger();
      }
    };
    window.addEventListener('online', onRestoreTrigger);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onRestoreTrigger);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshUser]);

  useEffect(() => {
    const nextId = user?.id ?? null;
    if (nextId && nextId !== prevUserIdRef.current && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('proasn:auth-changed', { detail: { userId: nextId } }));
    }
    prevUserIdRef.current = nextId;
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSynced = () => {
      refreshUser();
    };
    window.addEventListener('proasn:offline-synced', onSynced);
    return () => window.removeEventListener('proasn:offline-synced', onSynced);
  }, [refreshUser]);

  const logout = useCallback(async () => {
    const savedToken = await loadPersistentSessionToken();
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify(savedToken ? { sessionToken: savedToken } : {}),
      });
    } catch {
      // still clear local persistence on explicit user logout
    } finally {
      await clearPersistentSession();
      setUser(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('proasn:auth-changed', { detail: { userId: null } }));
      }
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, googleOAuthConfigured, refreshUser, setUserDirect, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
