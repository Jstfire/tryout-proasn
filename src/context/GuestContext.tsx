import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { generateRandomGuestName, sanitizeGuestName } from '../../worker/lib/guest';
import { useAuth } from './AuthContext';
import { apiFetch, saveAttemptNonce } from '../lib/api';
import {
  getAllKnownGuestTokens,
  getDeviceGuestToken,
  loadGuestIdentity,
  loadLocalGuestAttempts,
  saveGuestIdentity,
  upsertLocalGuestAttempt,
  type GuestIdentity,
} from '../lib/guestPersistence';
import { listOfflineAttempts } from '../lib/offlineStore';
import type { LocalGuestAttemptRef } from '../lib/types';
import { RefreshCwIcon, ShieldCheckIcon, UserIcon } from '../components/Icons';

export type ExamTrainingMode =
  | 'simulasi_penuh'
  | 'flashcard'
  | 'subtes_drill'
  | 'blitz_sprint'
  | 'review_salah';

export interface StartAttemptRequest {
  mode: ExamTrainingMode;
  setId?: string;
  sectionOrSubtest?: string;
  questionCount?: number;
  title?: string;
  onError?: (msg: string) => void;
}

interface GuestContextValue {
  guestIdentity: GuestIdentity | null;
  localAttempts: LocalGuestAttemptRef[];
  refreshLocalAttempts: () => Promise<void>;
  openEditGuestName: () => void;
  requestStartAttempt: (req: StartAttemptRequest) => Promise<void>;
}

const MODE_DISPLAY_TITLES: Record<ExamTrainingMode, string> = {
  simulasi_penuh: 'Simulasi Penuh ProASN',
  flashcard: 'Flash Card Kilat',
  subtes_drill: 'Drill Subtes Terarah',
  blitz_sprint: 'Blitz Sprint Adaptasi',
  review_salah: 'Review Soal Salah',
};

const GuestContext = createContext<GuestContextValue>({
  guestIdentity: null,
  localAttempts: [],
  refreshLocalAttempts: async () => {},
  openEditGuestName: () => {},
  requestStartAttempt: async () => {},
});

export const GuestProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const nav = useNavigate();

  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity | null>(() => loadGuestIdentity());
  const [localAttempts, setLocalAttempts] = useState<LocalGuestAttemptRef[]>(() => loadLocalGuestAttempts());
  const [pendingStart, setPendingStart] = useState<StartAttemptRequest | null>(null);
  const [editOnlyOpen, setEditOnlyOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [starting, setStarting] = useState(false);
  const [modalError, setModalError] = useState('');

  const syncFromStorage = useCallback(() => {
    setGuestIdentity(loadGuestIdentity());
    setLocalAttempts(loadLocalGuestAttempts());
  }, []);

  const refreshLocalAttempts = useCallback(async () => {
    // Reconcile local offline Guest attempts (all 5 modes) from IndexedDB
    try {
      const existingLocal = loadLocalGuestAttempts();
      const existingMap = new Map(existingLocal.map((item) => [item.attemptId, item]));
      const fallbackToken = getDeviceGuestToken() || '';
      const offlineList = await listOfflineAttempts();
      for (const oa of offlineList) {
        if (oa.user_id !== null) continue;
        const prev = existingMap.get(oa.id);
        upsertLocalGuestAttempt({
          attemptId: oa.id,
          guestToken: oa.guest_token || prev?.guestToken || fallbackToken,
          guestName: oa.guest_name || prev?.guestName || 'Guest Offline',
          mode: oa.mode,
          setId: oa.set_id ?? null,
          subtestFilter: oa.subtest_filter ?? null,
          status: oa.status === 'completed' ? 'completed' : oa.status === 'abandoned' ? 'abandoned' : 'active',
          scoreOverall: oa.score_overall ?? null,
          pointsTotal: oa.points_total ?? 0,
          answeredCount: oa.answered_count ?? 0,
          correctCount: oa.correct_count ?? 0,
          totalQuestions: oa.total_questions ?? 0,
          integrityStatus: oa.integrity_status || 'clean',
          violationCount: oa.violation_count || 0,
          finishReason: oa.finish_reason ?? null,
          expiresAt: oa.expires_at ?? null,
          startedAt: oa.started_at || Date.now(),
          finishedAt: oa.finished_at ?? null,
        });
      }
    } catch {
      // ignore IndexedDB errors
    }

    const local = loadLocalGuestAttempts();
    setLocalAttempts(local);
    setGuestIdentity(loadGuestIdentity());

    if (user || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    const guestTokens = getAllKnownGuestTokens();
    if (guestTokens.length === 0) {
      return;
    }

    try {
      const res = await apiFetch<{
        ok: boolean;
        attempts: Array<{
          id: string;
          mode: string;
          setId?: string | null;
          subtestFilter?: string | null;
          status: string;
          guestName: string;
          scoreOverall: number | null;
          pointsTotal: number;
          answeredCount: number;
          correctCount: number;
          totalQuestions: number;
          integrityStatus: string;
          violationCount: number;
          finishReason?: string | null;
          expiresAt?: number | null;
          startedAt: number;
          finishedAt: number | null;
        }>;
      }>('/api/attempts/guest-lookup', {
        method: 'POST',
        body: JSON.stringify({ guestTokens }),
      });

      const localMap = new Map(local.map((item) => [item.attemptId, item]));
      const fallbackToken = getDeviceGuestToken() || '';
      for (const srv of res.attempts || []) {
        const prev = localMap.get(srv.id);
        upsertLocalGuestAttempt({
          attemptId: srv.id,
          guestToken: prev?.guestToken || fallbackToken,
          guestName: srv.guestName || prev?.guestName || 'Guest',
          mode: srv.mode,
          setId: srv.setId ?? prev?.setId ?? null,
          subtestFilter: srv.subtestFilter ?? prev?.subtestFilter ?? null,
          status: srv.status === 'completed' ? 'completed' : srv.status === 'abandoned' ? 'abandoned' : 'active',
          scoreOverall: srv.scoreOverall,
          pointsTotal: srv.pointsTotal,
          answeredCount: srv.answeredCount,
          correctCount: srv.correctCount,
          totalQuestions: srv.totalQuestions,
          integrityStatus: srv.integrityStatus,
          violationCount: srv.violationCount,
          finishReason: srv.finishReason ?? prev?.finishReason ?? null,
          expiresAt: srv.expiresAt ?? prev?.expiresAt ?? null,
          startedAt: srv.startedAt || prev?.startedAt || Date.now(),
          finishedAt: srv.finishedAt ?? prev?.finishedAt ?? null,
        });
      }
      setLocalAttempts(loadLocalGuestAttempts());
    } catch {
      // keep existing local list if offline or transient error
    }
  }, [user]);

  useEffect(() => {
    void refreshLocalAttempts();
  }, [refreshLocalAttempts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onLocalChange = () => syncFromStorage();
    const onOfflineRefresh = () => {
      void refreshLocalAttempts();
    };
    window.addEventListener('proasn:guest-local-updated', onLocalChange);
    window.addEventListener('proasn:guest-claimed', onLocalChange);
    window.addEventListener('proasn:offline-attempt-completed', onOfflineRefresh);
    window.addEventListener('proasn:offline-synced', onOfflineRefresh);
    window.addEventListener('online', onOfflineRefresh);
    return () => {
      window.removeEventListener('proasn:guest-local-updated', onLocalChange);
      window.removeEventListener('proasn:guest-claimed', onLocalChange);
      window.removeEventListener('proasn:offline-attempt-completed', onOfflineRefresh);
      window.removeEventListener('proasn:offline-synced', onOfflineRefresh);
      window.removeEventListener('online', onOfflineRefresh);
    };
  }, [syncFromStorage, refreshLocalAttempts]);

  const modalOpen = Boolean(pendingStart) || editOnlyOpen;

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !starting) {
        setPendingStart(null);
        setEditOnlyOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, starting]);

  const openEditGuestName = useCallback(() => {
    const id = loadGuestIdentity();
    setNameInput(id?.guestName || '');
    setModalError('');
    setPendingStart(null);
    setEditOnlyOpen(true);
  }, []);

  const requestStartAttempt = useCallback(
    async (req: StartAttemptRequest) => {
      if (user) {
        try {
          const res = await apiFetch<{ attemptId: string; sessionNonce: string }>('/api/attempts/start', {
            method: 'POST',
            body: JSON.stringify({
              mode: req.mode,
              setId: req.setId,
              sectionOrSubtest: req.sectionOrSubtest,
              questionCount: req.questionCount,
            }),
          });
          saveAttemptNonce(res.attemptId, res.sessionNonce);
          nav(`/AsesmenProASN/exam/${res.attemptId}`);
        } catch (err: any) {
          req.onError?.(err?.message || 'Gagal memulai sesi latihan');
        }
        return;
      }

      const id = loadGuestIdentity();
      setNameInput(id?.guestName || '');
      setModalError('');
      setEditOnlyOpen(false);
      setPendingStart(req);
    },
    [user, nav]
  );

  const handleCloseModal = () => {
    if (starting) return;
    setPendingStart(null);
    setEditOnlyOpen(false);
  };

  const handleRandomizeName = () => {
    setNameInput(generateRandomGuestName());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    const cleaned = sanitizeGuestName(nameInput);

    if (editOnlyOpen && !pendingStart) {
      saveGuestIdentity({
        guestName: cleaned || '',
        isCustomName: Boolean(cleaned),
      });
      setGuestIdentity(loadGuestIdentity());
      setEditOnlyOpen(false);
      return;
    }

    if (!pendingStart) return;
    setStarting(true);
    try {
      const res = await apiFetch<{
        attemptId: string;
        sessionNonce: string;
        totalQuestions: number;
        expiresAt?: number;
        guestToken?: string;
        guestName?: string;
      }>('/api/attempts/start', {
        method: 'POST',
        body: JSON.stringify({
          mode: pendingStart.mode,
          setId: pendingStart.setId,
          sectionOrSubtest: pendingStart.sectionOrSubtest,
          questionCount: pendingStart.questionCount,
          ...(cleaned ? { guestName: cleaned } : {}),
        }),
      });

      const resolvedName = res.guestName || cleaned || generateRandomGuestName();
      const resolvedToken = res.guestToken || getDeviceGuestToken() || '';

      saveGuestIdentity({
        ...(res.guestToken ? { guestToken: res.guestToken } : {}),
        guestName: cleaned || resolvedName,
        isCustomName: Boolean(cleaned),
      });

      upsertLocalGuestAttempt({
        attemptId: res.attemptId,
        guestToken: resolvedToken,
        guestName: resolvedName,
        mode: pendingStart.mode,
        setId: pendingStart.setId ?? null,
        subtestFilter: pendingStart.sectionOrSubtest ?? null,
        status: 'active',
        totalQuestions: res.totalQuestions,
        expiresAt: res.expiresAt ?? null,
        startedAt: Date.now(),
      });

      saveAttemptNonce(res.attemptId, res.sessionNonce);
      const targetId = res.attemptId;
      setPendingStart(null);
      setEditOnlyOpen(false);
      syncFromStorage();
      nav(`/AsesmenProASN/exam/${targetId}`);
    } catch (err: any) {
      const msg = err?.message || 'Gagal memulai latihan mode Guest';
      setModalError(msg);
      pendingStart.onError?.(msg);
    } finally {
      setStarting(false);
    }
  };

  const modeBadgeLabel = pendingStart
    ? pendingStart.title || MODE_DISPLAY_TITLES[pendingStart.mode]
    : '';

  return (
    <GuestContext.Provider
      value={{
        guestIdentity,
        localAttempts,
        refreshLocalAttempts,
        openEditGuestName,
        requestStartAttempt,
      }}
    >
      {children}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-[var(--surface-backdrop)] backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseModal();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="guest-modal-title"
              className="w-full max-w-md surface-panel shadow-[var(--shadow-modal)] p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h2
                      id="guest-modal-title"
                      className="font-display text-base sm:text-lg font-extrabold text-[var(--text-primary)] leading-snug"
                    >
                      {pendingStart ? 'Mulai Latihan Mode Guest' : 'Atur Nama Tampilan Guest'}
                    </h2>
                    {modeBadgeLabel && (
                      <div className="text-xs font-semibold text-[var(--accent-text)] break-words">
                        {modeBadgeLabel}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-sm)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] px-3 py-2 text-xs font-medium text-[var(--status-danger-text)]"
                >
                  {modalError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-name-input"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Nama Tampilan di Leaderboard (Opsional)
                  </label>
                  <div className="flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center gap-2">
                    <input
                      id="guest-name-input"
                      type="text"
                      maxLength={40}
                      autoFocus
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Kosongkan untuk nama acak otomatis"
                      className="field-input flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      onClick={handleRandomizeName}
                      className="btn btn-secondary btn-sm shrink-0 whitespace-nowrap"
                    >
                      <RefreshCwIcon className="w-3.5 h-3.5" />
                      <span>Acak Nama</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    Minimal 2 karakter ASCII (maks. 40 karakter). Jika dikosongkan, sistem memberi nama acak seperti Guest Garuda XXXX.
                  </p>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <ShieldCheckIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                    <span>Penyimpanan Sementara &amp; Leaderboard Guest</span>
                  </div>
                  <p>1. Hasil seluruh mode latihan (Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, &amp; Review Salah) disimpan sementara di perangkat ini.</p>
                  <p>2. Sesi bersih Guest masuk tab Leaderboard Guest &amp; Gabungan. Login/daftar kapan saja agar hasil tersimpan permanen di Profil MyASN dan masuk Leaderboard Akun Login atas nama akun Anda.</p>
                </div>

                <div className="flex flex-col-reverse min-[380px]:flex-row items-stretch min-[380px]:items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={handleCloseModal}
                    className="btn btn-secondary btn-sm"
                  >
                    Batal
                  </button>
                  <button type="submit" disabled={starting} className="btn btn-primary btn-sm">
                    {starting
                      ? 'Menyiapkan Sesi...'
                      : pendingStart
                      ? 'Mulai Latihan'
                      : 'Simpan Nama Guest'}
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                Sudah punya akun ProASN?{' '}
                <Link
                  to="/AsesmenProASN/login"
                  onClick={() => {
                    setPendingStart(null);
                    setEditOnlyOpen(false);
                  }}
                  className="font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Masuk
                </Link>
              </div>
            </div>
          </div>,
          document.body
        )}
    </GuestContext.Provider>
  );
};

export function useGuest() {
  return useContext(GuestContext);
}
