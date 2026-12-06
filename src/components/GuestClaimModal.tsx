import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import {
  getAllKnownGuestTokens,
  isGuestAttemptDismissedForUser,
  markGuestAttemptsDismissedForUser,
  removeLocalGuestAttempts,
} from '../lib/guestPersistence';
import { listUnsyncedOfflineAttempts, markOfflineAttemptSynced } from '../lib/offlineStore';
import { syncPendingOfflineAttempts } from '../lib/offlineSync';
import type { GuestClaimCandidate } from '../lib/types';
import { CheckCircleIcon, CheckIcon, ShieldCheckIcon } from './Icons';

const MODE_LABELS: Record<string, string> = {
  simulasi_penuh: 'Simulasi Penuh',
  flashcard: 'Flash Card',
  blitz_sprint: 'Blitz Sprint',
  subtes_drill: 'Drill Subtes',
  review_salah: 'Review Salah',
};

function formatDateTimeShort(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return '-';
  try {
    return new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export const GuestClaimModal: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [candidates, setCandidates] = useState<GuestClaimCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toastText, setToastText] = useState('');

  useEffect(() => {
    if (!user?.id) {
      setCandidates([]);
      setSelectedIds(new Set());
      setModalOpen(false);
      return;
    }

    let cancelled = false;

    const inspectPendingGuestResults = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const guestTokens = getAllKnownGuestTokens();

      const offlineUnsynced = await listUnsyncedOfflineAttempts({ userId: null, includeGuest: true }).catch(() => []);
      const offlineGuest = offlineUnsynced.filter((a) => a.user_id === null && a.answered_count > 0);

      if (guestTokens.length === 0 && offlineGuest.length === 0) {
        return;
      }

      const combined: GuestClaimCandidate[] = [];
      const seen = new Set<string>();

      if (guestTokens.length > 0) {
        try {
          const res = await apiFetch<{
            ok: boolean;
            attempts: Array<{
              id: string;
              mode: string;
              setId?: string | null;
              subtestFilter?: string | null;
              guestName: string;
              scoreOverall: number | null;
              pointsTotal: number;
              answeredCount: number;
              correctCount: number;
              totalQuestions: number;
              integrityStatus: string;
              violationCount: number;
              startedAt: number;
              finishedAt: number | null;
            }>;
          }>('/api/attempts/guest-claim/preview', {
            method: 'POST',
            body: JSON.stringify({ guestTokens }),
          });

          for (const a of res.attempts || []) {
            if (seen.has(a.id)) continue;
            seen.add(a.id);
            combined.push({
              id: a.id,
              source: 'online',
              mode: a.mode,
              setId: a.setId ?? null,
              subtestFilter: a.subtestFilter ?? null,
              guestName: a.guestName || 'Guest',
              scoreOverall: a.scoreOverall,
              pointsTotal: a.pointsTotal,
              answeredCount: a.answeredCount,
              correctCount: a.correctCount,
              totalQuestions: a.totalQuestions,
              integrityStatus: a.integrityStatus,
              violationCount: a.violationCount || 0,
              startedAt: a.startedAt,
              finishedAt: a.finishedAt,
            });
          }
        } catch {
          // ignore transient network failure
        }
      }

      for (const oa of offlineGuest) {
        if (seen.has(oa.id)) continue;
        seen.add(oa.id);
        combined.push({
          id: oa.id,
          source: 'offline',
          mode: oa.mode,
          setId: oa.set_id ?? null,
          subtestFilter: oa.subtest_filter ?? null,
          guestName: oa.guest_name || 'Guest Offline',
          scoreOverall: oa.score_overall,
          pointsTotal: oa.points_total || 0,
          answeredCount: oa.answered_count || 0,
          correctCount: oa.correct_count || 0,
          totalQuestions: oa.total_questions || 0,
          integrityStatus: oa.integrity_status || 'clean',
          violationCount: oa.violation_count || 0,
          startedAt: oa.started_at,
          finishedAt: oa.finished_at ?? null,
        });
      }

      const eligible = combined.filter((c) => !isGuestAttemptDismissedForUser(user.id, c.id));
      if (!cancelled && eligible.length > 0) {
        setCandidates(eligible);
        setSelectedIds(new Set(eligible.map((c) => c.id)));
        setError('');
        setModalOpen(true);
      }
    };

    void inspectPendingGuestResults();

    const onOnline = () => {
      void inspectPendingGuestResults();
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, submitting]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDecline = () => {
    if (!user?.id || submitting) return;
    markGuestAttemptsDismissedForUser(
      user.id,
      candidates.map((c) => c.id)
    );
    setModalOpen(false);
  };

  const handleClaim = async () => {
    if (!user?.id || submitting || selectedIds.size === 0) return;
    setSubmitting(true);
    setError('');

    const chosen = candidates.filter((c) => selectedIds.has(c.id));
    const onlineIds = chosen.filter((c) => c.source === 'online').map((c) => c.id);
    const offlineIds = chosen.filter((c) => c.source === 'offline').map((c) => c.id);
    const unselectedIds = candidates.filter((c) => !selectedIds.has(c.id)).map((c) => c.id);

    try {
      let claimedTotal = 0;
      const succeededIds = new Set<string>();
      const failureMessages: string[] = [];

      if (onlineIds.length > 0) {
        const res = await apiFetch<{ ok: boolean; claimedIds: string[] }>('/api/attempts/guest-claim', {
          method: 'POST',
          body: JSON.stringify({
            attemptIds: onlineIds,
            guestTokens: getAllKnownGuestTokens(),
          }),
        });
        const doneOnline = res.claimedIds || [];
        for (const id of doneOnline) {
          succeededIds.add(id);
          if (id.startsWith('off_att_')) {
            await markOfflineAttemptSynced(id, Date.now(), { userId: user.id, syncedAsGuest: false });
          }
        }
        claimedTotal += doneOnline.length;
        removeLocalGuestAttempts(doneOnline);
      }

      if (offlineIds.length > 0) {
        const syncRes = await syncPendingOfflineAttempts({
          includeGuestOffline: true,
          onlyAttemptIds: offlineIds,
          currentUserId: user.id,
        });
        for (const id of syncRes.syncedIds) {
          succeededIds.add(id);
        }
        claimedTotal += syncRes.syncedIds.length;
        if (syncRes.syncedIds.length > 0) {
          removeLocalGuestAttempts(syncRes.syncedIds);
        }
        if (syncRes.failedIds.length > 0 || syncRes.error || syncRes.offline || syncRes.needsLogin) {
          failureMessages.push(
            syncRes.error ||
              (syncRes.offline
                ? 'Koneksi terputus saat mengunggah hasil offline. Hubungkan internet lalu coba lagi.'
                : syncRes.needsLogin
                ? 'Sesi login berakhir. Silakan muat ulang atau login kembali.'
                : 'Sebagian hasil offline gagal disimpan ke akun.')
          );
        }
      }

      if (failureMessages.length > 0) {
        const remaining = candidates.filter((c) => !succeededIds.has(c.id));
        setCandidates(remaining);
        setSelectedIds(new Set(remaining.filter((c) => selectedIds.has(c.id)).map((c) => c.id)));
        if (claimedTotal > 0) {
          await refreshUser().catch(() => {});
          window.dispatchEvent(new CustomEvent('proasn:guest-claimed', { detail: { count: claimedTotal } }));
        }
        setError(failureMessages.join(' '));
        return;
      }

      if (unselectedIds.length > 0) {
        markGuestAttemptsDismissedForUser(user.id, unselectedIds);
      }

      await refreshUser();
      window.dispatchEvent(new CustomEvent('proasn:guest-claimed', { detail: { count: claimedTotal } }));
      setModalOpen(false);
      setToastText(
        `${claimedTotal || chosen.length} hasil latihan Guest berhasil disimpan ke akun @${user.username}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan hasil latihan Guest ke akun');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {toastText && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto sm:max-w-md z-40 rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--surface-card)] shadow-[var(--shadow-modal)] p-3.5 flex items-start justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircleIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold text-[var(--text-primary)] leading-snug">{toastText}</p>
              <Link to="/AsesmenProASN/profil" className="inline-block font-bold text-[var(--accent-text)] hover:underline">
                Lihat Profil MyASN
              </Link>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setToastText('')}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold px-1.5 py-0.5 shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {modalOpen &&
        user &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-[var(--surface-backdrop)] backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="guest-claim-title"
              className="w-full max-w-lg surface-panel shadow-[var(--shadow-modal)] p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                  <ShieldCheckIcon className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2
                    id="guest-claim-title"
                    className="font-display text-base sm:text-lg font-extrabold text-[var(--text-primary)] leading-snug"
                  >
                    Simpan Hasil Latihan Guest ke Akun Anda?
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Ditemukan <span className="font-bold text-[var(--text-primary)]">{candidates.length}</span> hasil latihan Mode Guest pada perangkat ini. Pindahkan ke akun{' '}
                    <span className="font-bold text-[var(--text-primary)]">{user.name}</span> (@{user.username})?
                  </p>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-sm)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] px-3 py-2 text-xs font-medium text-[var(--status-danger-text)]"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {candidates.map((c) => {
                  const checked = selectedIds.has(c.id);
                  const modeLabel = MODE_LABELS[c.mode] || c.mode;
                  const metaDetail = c.setId
                    ? c.setId.toUpperCase()
                    : c.subtestFilter && c.subtestFilter !== 'all'
                    ? c.subtestFilter.replace(/_/g, ' ')
                    : null;
                  return (
                    <label
                      key={c.id}
                      className={`flex items-start gap-2.5 p-3 rounded-[var(--radius-sm)] border cursor-pointer transition-colors duration-100 ${
                        checked
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/40'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-page)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface-card)]'
                        }`}
                      >
                        {checked && <CheckIcon className="w-3 h-3" />}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(c.id)}
                        className="sr-only"
                      />
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[var(--text-primary)]">
                            {modeLabel}
                            {metaDetail ? ` (${metaDetail})` : ''}
                          </span>
                          <span className="font-mono-num font-bold text-[var(--accent-text)]">
                            {c.scoreOverall !== null ? `${Math.round(c.scoreOverall)}%` : 'Profil'} - {c.pointsTotal} pts
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)]">
                          <span>Nama Guest: {c.guestName}</span>
                          <span>|</span>
                          <span>{c.answeredCount}/{c.totalQuestions} dijawab</span>
                          <span>|</span>
                          <span>{formatDateTimeShort(c.finishedAt || c.startedAt)}</span>
                          {(c.source === 'offline' || c.id.startsWith('off_att_')) && (
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-semibold whitespace-nowrap shrink-0">
                              Offline
                            </span>
                          )}
                          {c.integrityStatus === 'flagged' && (
                            <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] font-bold whitespace-nowrap shrink-0">
                              Flagged (Privat)
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Jika disimpan:</span>{' '}
                  Hasil dipindahkan ke Profil MyASN Anda, entri Papan Peringkat diperbarui memakai nama akun Anda tanpa duplikasi, dan XP sesi bersih ditambahkan.
                </p>
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Jika ditolak:</span>{' '}
                  Hasil tetap berstatus Guest di perangkat ini.
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDecline}
                  className="btn btn-secondary btn-sm"
                >
                  Jangan Simpan
                </button>
                <button
                  type="button"
                  disabled={submitting || selectedIds.size === 0}
                  onClick={() => void handleClaim()}
                  className="btn btn-primary btn-sm"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : `Simpan ke Akun Saya (${selectedIds.size})`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
