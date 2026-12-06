import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  OFFLINE_BANK_VERSION,
  getOfflineBankMeta,
  listUnsyncedOfflineAttempts,
  saveOfflineBank,
  type OfflineBankMeta,
} from '../lib/offlineStore';
import { loadCachedAuthUser } from '../lib/authPersistence';
import { syncPendingOfflineAttempts } from '../lib/offlineSync';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaContextValue {
  isOnline: boolean;
  isStandalone: boolean;
  canInstall: boolean;
  isIosInstallable: boolean;
  showIosGuide: boolean;
  setShowIosGuide: (open: boolean) => void;
  triggerInstall: () => Promise<void>;
  offlineMeta: OfflineBankMeta;
  syncingBank: boolean;
  syncError: string;
  syncOfflineBank: (force?: boolean) => Promise<void>;
  pendingSyncCount: number;
  syncingResults: boolean;
  lastSyncedCount: number;
  lastSyncedGuestCount: number;
  syncNeedsLogin: boolean;
  syncResultsError: string;
  syncPendingResults: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  isStandalone: false,
  canInstall: false,
  isIosInstallable: false,
  showIosGuide: false,
  setShowIosGuide: () => {},
  triggerInstall: async () => {},
  offlineMeta: { ready: false, version: null, totalQuestions: 0, downloadedAt: null },
  syncingBank: false,
  syncError: '',
  syncOfflineBank: async () => {},
  pendingSyncCount: 0,
  syncingResults: false,
  lastSyncedCount: 0,
  lastSyncedGuestCount: 0,
  syncNeedsLogin: false,
  syncResultsError: '',
  syncPendingResults: async () => {},
});

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function detectIosSafari(standalone: boolean): boolean {
  if (typeof window === 'undefined' || standalone) return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as { MSStream?: unknown }).MSStream;
  return isIos;
}

export const PwaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandalone());
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [offlineMeta, setOfflineMeta] = useState<OfflineBankMeta>(() => {
    try {
      const raw = localStorage.getItem('proasn_offline_meta');
      if (raw) return JSON.parse(raw) as OfflineBankMeta;
    } catch {
      // ignore
    }
    return { ready: false, version: null, totalQuestions: 0, downloadedAt: null };
  });
  const [syncingBank, setSyncingBank] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingResults, setSyncingResults] = useState(false);
  const [lastSyncedCount, setLastSyncedCount] = useState(0);
  const [lastSyncedGuestCount, setLastSyncedGuestCount] = useState(0);
  const [syncNeedsLogin, setSyncNeedsLogin] = useState(false);
  const [syncResultsError, setSyncResultsError] = useState('');

  const isIosInstallable = detectIosSafari(isStandalone);

  const refreshPendingCount = useCallback(async () => {
    const cachedUser = await loadCachedAuthUser();
    const list = await listUnsyncedOfflineAttempts(
      cachedUser?.id ? { userId: cachedUser.id, includeGuest: false } : { userId: null, includeGuest: true }
    );
    setPendingSyncCount(list.length);
    return list.length;
  }, []);

  const syncPendingResults = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await refreshPendingCount();
      return;
    }
    setSyncingResults(true);
    try {
      const cachedUser = await loadCachedAuthUser();
      const summary = await syncPendingOfflineAttempts({ currentUserId: cachedUser?.id ?? null });
      await refreshPendingCount();
      setSyncNeedsLogin(summary.needsLogin);
      setSyncResultsError(summary.error || '');
      const userSynced = Math.max(0, summary.synced - summary.syncedGuest);
      if (userSynced > 0) {
        setLastSyncedCount((prev) => prev + userSynced);
      }
      if (summary.syncedGuest > 0) {
        setLastSyncedGuestCount((prev) => prev + summary.syncedGuest);
      }
    } finally {
      setSyncingResults(false);
    }
  }, [refreshPendingCount]);

  const syncOfflineBank = useCallback(
    async (force = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (force) setSyncError('Koneksi internet diperlukan untuk mengunduh bank soal.');
        return;
      }
      if (!force && typeof window !== 'undefined' && window.location.pathname.includes('/exam/')) {
        return;
      }
      setSyncingBank(true);
      if (force) setSyncError('');
      try {
        const res = await fetch('/api/offline-bank', { credentials: 'include' });
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload?.ok) {
          if (force) {
            setSyncError(payload?.error || `Gagal menyinkronkan data offline (${res.status})`);
          }
          return;
        }
        const meta = await saveOfflineBank({
          version: payload.version || OFFLINE_BANK_VERSION,
          sets: payload.sets || [],
          subtests: payload.subtests || [],
          questions: payload.questions || [],
        });
        setOfflineMeta(meta);
        setSyncError('');
      } catch {
        if (force) {
          setSyncError('Gagal mengunduh bank soal offline. Periksa koneksi Anda.');
        }
      } finally {
        setSyncingBank(false);
      }
    },
    []
  );

  // Register Service Worker & listen to connectivity + install events
  useEffect(() => {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                installing.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(() => {
          // ignore registration failure on unsupported dev environments
        });
    }

    const onOnline = () => {
      setIsOnline(true);
      void syncPendingResults();
    };
    const onOffline = () => setIsOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncPendingResults();
      }
    };
    const onAttemptCompleted = () => {
      void refreshPendingCount().then((count) => {
        if (count > 0 && navigator.onLine) {
          void syncPendingResults();
        }
      });
    };
    const onAuthChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ userId?: string | null }>).detail;
      setSyncNeedsLogin(false);
      if (!detail?.userId) {
        setLastSyncedCount(0);
        setLastSyncedGuestCount(0);
      }
      void refreshPendingCount().then((count) => {
        if (count > 0 && navigator.onLine) {
          void syncPendingResults();
        }
      });
    };
    const onGuestClaimed = () => {
      void refreshPendingCount();
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      setShowIosGuide(false);
    };

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => setIsStandalone(detectStandalone());

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('proasn:offline-attempt-completed', onAttemptCompleted);
    window.addEventListener('proasn:auth-changed', onAuthChanged);
    window.addEventListener('proasn:guest-claimed', onGuestClaimed);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    mql?.addEventListener?.('change', onDisplayChange);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('proasn:offline-attempt-completed', onAttemptCompleted);
      window.removeEventListener('proasn:auth-changed', onAuthChanged);
      window.removeEventListener('proasn:guest-claimed', onGuestClaimed);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      mql?.removeEventListener?.('change', onDisplayChange);
    };
  }, [refreshPendingCount, syncPendingResults]);

  // Initial pending offline results check + auto-upload when online
  useEffect(() => {
    void refreshPendingCount().then((count) => {
      if (count > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
        void syncPendingResults();
      }
    });
  }, [refreshPendingCount, syncPendingResults]);

  // Load IndexedDB metadata & silently pre-sync full offline bank once online
  useEffect(() => {
    let timer: number | undefined;
    let cancelled = false;

    getOfflineBankMeta().then((meta) => {
      if (cancelled) return;
      setOfflineMeta(meta);
      const isExam = window.location.pathname.includes('/exam/');
      const needsSync = !meta.ready || meta.version !== OFFLINE_BANK_VERSION;
      if (navigator.onLine && !isExam && needsSync) {
        timer = window.setTimeout(() => {
          if (!cancelled) void syncOfflineBank(false);
        }, 1500);
      }
    });

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [syncOfflineBank]);

  const triggerInstall = useCallback(async () => {
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstallPrompt(null);
        }
      } catch {
        // ignore prompt cancellation
      }
      return;
    }
    if (isIosInstallable) {
      setShowIosGuide(true);
    }
  }, [installPrompt, isIosInstallable]);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isStandalone,
        canInstall: Boolean(installPrompt),
        isIosInstallable,
        showIosGuide,
        setShowIosGuide,
        triggerInstall,
        offlineMeta,
        syncingBank,
        syncError,
        syncOfflineBank,
        pendingSyncCount,
        syncingResults,
        lastSyncedCount,
        lastSyncedGuestCount,
        syncNeedsLogin,
        syncResultsError,
        syncPendingResults,
      }}
    >
      {children}
      {showIosGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-md w-full p-6 space-y-4 modal-dialog">
              <div className="flex items-center justify-between gap-2">
                <h2 id="ios-pwa-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Instal ProASN Arena di iOS
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  className="btn btn-ghost btn-sm"
                >
                  Tutup
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[var(--text-secondary)] list-decimal pl-5 leading-relaxed">
                <li>Ketuk ikon Bagikan (Share) pada bilah bawah Safari.</li>
                <li>Pilih menu Tambah ke Layar Utama (Add to Home Screen), lalu ketuk Tambah.</li>
              </ol>
              <div className="flex justify-end pt-1">
                <button type="button" onClick={() => setShowIosGuide(false)} className="btn btn-primary btn-sm">
                  Mengerti
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </PwaContext.Provider>
  );
};

export function usePwa() {
  return useContext(PwaContext);
}
