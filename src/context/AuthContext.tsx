import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { UserProfile } from '../lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  googleOAuthConfigured: boolean;
  refreshUser: () => Promise<void>;
  setUserDirect: (u: UserProfile | null) => void;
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

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: UserProfile | null; googleOAuthConfigured: boolean }>('/api/auth/me');
      setUser(res.user);
      setGoogleOAuthConfigured(Boolean(res.googleOAuthConfigured));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    refreshUser();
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
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, googleOAuthConfigured, refreshUser, setUserDirect: setUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
