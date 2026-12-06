import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGuest } from '../context/GuestContext';
import { apiFetch, formatDurationClock, formatMinutesLabel, saveAttemptNonce } from '../lib/api';
import { updateLocalGuestAttempt } from '../lib/guestPersistence';
import type { ActiveAttemptSummary, ExamSet, SubtestMeta } from '../lib/types';
import { ChevronRightIcon, ClockIcon, ShieldCheckIcon } from '../components/Icons';

export const SimulasiHubPage: React.FC = () => {
  const { user } = useAuth();
  const { requestStartAttempt } = useGuest();
  const nav = useNavigate();
  const [sets, setSets] = useState<ExamSet[]>([]);
  const [subtests, setSubtests] = useState<SubtestMeta[]>([]);
  const [userStats, setUserStats] = useState<Record<string, { attempts: number; bestScore: number | null }>>({});
  const [activeAttempts, setActiveAttempts] = useState<ActiveAttemptSummary[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [startingSet, setStartingSet] = useState<string | null>(null);
  const [resumingId, setResumingId] = useState<string | null>(null);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const [endingId, setEndingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadSets = useCallback(() => {
    apiFetch<{
      sets: ExamSet[];
      subtests: SubtestMeta[];
      userSetStats: Record<string, { attempts: number; bestScore: number | null }>;
      activeAttempts?: ActiveAttemptSummary[];
    }>('/api/sets')
      .then((res) => {
        setSets(res.sets);
        setSubtests(res.subtests);
        setUserStats(res.userSetStats || {});
        setActiveAttempts((res.activeAttempts || []).filter((a) => a.mode === 'simulasi_penuh'));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    loadSets();
  }, [user?.id, loadSets]);

  useEffect(() => {
    const onClaimed = () => loadSets();
    window.addEventListener('proasn:guest-claimed', onClaimed);
    return () => window.removeEventListener('proasn:guest-claimed', onClaimed);
  }, [loadSets]);

  const resumeActiveSimulasi = async (attId: string) => {
    setResumingId(attId);
    setError('');
    try {
      const res = await apiFetch<{ status: string; attemptId: string; sessionNonce?: string }>(`/api/attempts/${attId}/resume`, {
        method: 'POST',
      });
      if (res.status === 'completed') {
        updateLocalGuestAttempt(attId, { status: 'completed', finishedAt: Date.now() });
        nav(`/AsesmenProASN/hasil/${attId}`);
        return;
      }
      if (res.sessionNonce) saveAttemptNonce(attId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${attId}`);
    } catch (e: any) {
      setError(e.message || 'Gagal melanjutkan sesi');
      loadSets();
    } finally {
      setResumingId(null);
    }
  };

  const endActiveSimulasi = async (attId: string) => {
    setEndingId(attId);
    setError('');
    try {
      const res = await apiFetch<{ status: string; sessionNonce?: string }>(`/api/attempts/${attId}/resume`, {
        method: 'POST',
      });
      if (res.status === 'completed') {
        updateLocalGuestAttempt(attId, { status: 'completed', finishedAt: Date.now() });
        nav(`/AsesmenProASN/hasil/${attId}`);
        return;
      }
      if (res.sessionNonce) {
        saveAttemptNonce(attId, res.sessionNonce);
        await apiFetch(`/api/attempts/${attId}/finish`, {
          method: 'POST',
          attemptNonce: res.sessionNonce,
        });
      }
      updateLocalGuestAttempt(attId, { status: 'completed', finishedAt: Date.now() });
      nav(`/AsesmenProASN/hasil/${attId}`);
    } catch (e: any) {
      setError(e.message || 'Gagal mengakhiri sesi simulasi');
    } finally {
      setEndingId(null);
      setConfirmEndId(null);
    }
  };

  const startSimulasi = async (setId: string, setTitle: string) => {
    const activeMatch = activeAttempts.find((a) => a.setId === setId);
    if (activeMatch) {
      await resumeActiveSimulasi(activeMatch.id);
      return;
    }
    setStartingSet(setId);
    setError('');
    try {
      await requestStartAttempt({
        mode: 'simulasi_penuh',
        setId,
        title: `Simulasi Penuh - ${setTitle}`,
        onError: (msg) => setError(msg),
      });
    } finally {
      setStartingSet(null);
    }
  };

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  return (
    <div className={containerCls}>
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
            Simulasi Penuh ProASN (5 Paket x 621 Butir)
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Setiap paket mengikuti struktur proasn.bkn.go.id: 531 soal CAT BKN (15 subtes) + 90 pernyataan slider Talent DNA = 621 butir unik berdurasi latihan 152 menit. Jika keluar atau menutup tab sebelum klik Akhiri, tersedia waktu spare 3 jam sejak memilih paket; jika tidak kembali, sesi otomatis diakhiri dan hasilnya langsung dapat dilihat Anda maupun Superadmin.
          </p>
        </div>

        <div className="surface-subtle px-4 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-secondary)] shrink-0">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          <span>3+ perpindahan tab menandai sesi Flagged (dikeluarkan dari Leaderboard)</span>
        </div>
      </header>

      {!user && (
        <div className="surface-panel border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[var(--accent-text)]">
              Mode Guest: Hasil Simulasi &amp; Latihan Tersimpan Sementara di Perangkat Ini
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Login atau daftar gratis agar hasil &amp; pembahasan dapat dibuka kapan saja di Profil MyASN dan masuk Leaderboard Akun Login atas nama Anda.
            </p>
          </div>
          <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm shrink-0 w-fit">
            Login &amp; Simpan Hasil
          </Link>
        </div>
      )}

      {activeAttempts.map((act) => {
        const remSec = Math.max(0, Math.ceil((act.expiresAt - nowMs) / 1000));
        const pkgCode = act.setId ? act.setId.replace('set_', 'Paket ').toUpperCase() : 'Simulasi';
        const isConfirming = confirmEndId === act.id;
        return (
          <div
            key={act.id}
            role="region"
            aria-label="Sesi Simulasi Aktif"
            className="surface-panel border-[var(--accent-border)] bg-[var(--accent-soft)]/35 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-bold whitespace-nowrap shrink-0">
                  Sesi Simulasi Aktif ({pkgCode})
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-[var(--status-warning-text)]">
                  <ClockIcon className="w-3.5 h-3.5" />
                  Sisa waktu spare: {formatDurationClock(remSec)}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Progres {act.answeredCount}/{act.totalQuestions} butir ({act.activeSubtestTitle || 'Daftar Tes'}). Sesi akan otomatis diselesaikan saat batas spare 3 jam berakhir.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resumingId === act.id}
                onClick={() => resumeActiveSimulasi(act.id)}
                className="btn btn-primary btn-sm"
              >
                {resumingId === act.id ? 'Memuat...' : 'Lanjutkan Sesi'}
              </button>
              {isConfirming ? (
                <>
                  <button
                    type="button"
                    disabled={endingId === act.id}
                    onClick={() => endActiveSimulasi(act.id)}
                    className="btn btn-danger btn-sm"
                  >
                    {endingId === act.id ? 'Mengakhiri...' : 'Ya, Akhiri Sekarang'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEndId(null)}
                    className="btn btn-secondary btn-sm"
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEndId(act.id)}
                  className="btn btn-secondary btn-sm"
                >
                  Akhiri &amp; Lihat Hasil
                </button>
              )}
            </div>
          </div>
        );
      })}

      {error && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      <section aria-label="Daftar paket simulasi">
        {loading ? (
          <div className="surface-panel divide-y divide-[var(--border-subtle)]">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="p-5 animate-pulse flex justify-between items-center gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-5 w-48 bg-[var(--surface-subtle)] rounded" />
                  <div className="h-4 w-80 max-w-full bg-[var(--surface-subtle)] rounded" />
                </div>
                <div className="h-10 w-36 bg-[var(--surface-subtle)] rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="surface-panel divide-y divide-[var(--border-subtle)] overflow-hidden">
            {sets.map((s, idx) => {
              const st = userStats[s.id];
              return (
                <div
                  key={s.id}
                  style={{ '--stagger-i': idx } as React.CSSProperties}
                  className="group p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 interactive-row stagger-item transition-colors duration-150"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-[var(--radius-sm)] bg-[var(--surface-ink)] text-[var(--text-on-ink)] flex items-center justify-center font-display font-bold text-base shrink-0 shadow-[var(--shadow-sm)] transition-transform duration-150 group-hover:scale-105">
                      {s.code}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">{s.title}</h2>
                        <span className="text-xs font-medium text-[var(--text-muted)]">
                          {s.difficulty_label}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                        {s.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono-num text-[var(--text-muted)]">
                        <span>{s.total_questions} butir</span>
                        <span>|</span>
                        <span>152 menit / 16 subtes</span>
                        {st && (
                          <span className="text-[var(--accent-text)] font-semibold">
                            Riwayat: {st.attempts}x attempt{st.bestScore !== null ? ` (Terbaik ${st.bestScore}%)` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    {(() => {
                      const activeMatch = activeAttempts.find((a) => a.setId === s.id);
                      const isBusy = startingSet === s.id || (activeMatch && resumingId === activeMatch.id);
                      return (
                        <button
                          type="button"
                          disabled={Boolean(isBusy)}
                          onClick={() => startSimulasi(s.id, s.title)}
                          className="btn btn-primary btn-sm"
                        >
                          {isBusy
                            ? 'Menyiapkan CAT...'
                            : activeMatch
                            ? `Lanjutkan Paket ${s.code}`
                            : `Mulai Paket ${s.code}`}
                          <ChevronRightIcon className="w-4 h-4" />
                        </button>
                      );
                    })()}
                    <Link
                      to={`/AsesmenProASN/simulasi/${s.id}/pembahasan`}
                      className="btn btn-secondary btn-sm"
                    >
                      Langsung ke Pembahasan
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="font-display text-[var(--text-h2)] font-bold text-[var(--text-primary)]">
            Struktur Resmi 16 Subtes Berantai (BKN 2026)
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Subtes 1-11 masuk skor Leaderboard; Subtes 12-16 memetakan Profil MyASN
          </span>
        </div>

        <div className="surface-panel overflow-hidden">
          <div className="md:hidden divide-y divide-[var(--border-subtle)]">
            {subtests.map((st, idx) => (
              <div key={st.id} className="p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-mono-num font-bold text-[var(--text-secondary)] shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[var(--text-primary)] leading-snug">{st.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{st.section_title}</div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-[var(--radius-xs)] text-[10px] font-semibold ${
                      st.is_scorable === 1
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {st.is_scorable === 1 ? 'Skor' : 'Profil'}
                  </span>
                </div>
                <div className="flex items-center gap-3 pl-8 text-[11px] font-mono-num text-[var(--text-secondary)]">
                  <span>{st.question_count} soal</span>
                  <span>|</span>
                  <span>{formatMinutesLabel(st.duration_sec)}</span>
                </div>
              </div>
            ))}
            <div className="p-3.5 bg-[var(--surface-subtle)] flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <span>Total 16 Subtes</span>
              <span className="font-mono-num">621 soal | 152 mnt</span>
            </div>
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">No</th>
                  <th className="py-2.5 px-4 font-semibold">Bagian Utama</th>
                  <th className="py-2.5 px-4 font-semibold">Subtes</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Soal</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Waktu</th>
                  <th className="py-2.5 px-4 font-semibold">Sifat Penilaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {subtests.map((st, idx) => (
                  <tr key={st.id} className="interactive-row transition-colors duration-100">
                    <td className="py-2.5 px-4 font-mono-num text-[var(--text-muted)]">{idx + 1}</td>
                    <td className="py-2.5 px-4 text-[var(--text-secondary)]">{st.section_title}</td>
                    <td className="py-2.5 px-4 font-semibold text-[var(--text-primary)]">{st.title}</td>
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-right">{st.question_count}</td>
                    <td className="py-2.5 px-4 font-mono-num text-right text-[var(--text-secondary)]">
                      {formatMinutesLabel(st.duration_sec)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-[var(--radius-xs)] text-xs font-medium whitespace-nowrap shrink-0 ${
                          st.is_scorable === 1
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {st.is_scorable === 1 ? 'Bernilai Skor' : 'Pemetaan Profil'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[var(--surface-subtle)] border-t border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
                <tr>
                  <td colSpan={3} className="py-2.5 px-4">Total Satu Paket Simulasi Penuh</td>
                  <td className="py-2.5 px-4 font-mono-num text-right">621</td>
                  <td className="py-2.5 px-4 font-mono-num text-right">152 mnt</td>
                  <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">Timer per subtes</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
