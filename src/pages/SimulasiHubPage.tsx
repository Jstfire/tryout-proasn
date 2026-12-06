import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGuest } from '../context/GuestContext';
import { apiFetch, formatMinutesLabel } from '../lib/api';
import type { ExamSet, SubtestMeta } from '../lib/types';
import { ChevronRightIcon, ShieldCheckIcon } from '../components/Icons';

export const SimulasiHubPage: React.FC = () => {
  const { user } = useAuth();
  const { requestStartAttempt } = useGuest();
  const [sets, setSets] = useState<ExamSet[]>([]);
  const [subtests, setSubtests] = useState<SubtestMeta[]>([]);
  const [userStats, setUserStats] = useState<Record<string, { attempts: number; bestScore: number | null }>>({});
  const [loading, setLoading] = useState(true);
  const [startingSet, setStartingSet] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadSets = useCallback(() => {
    apiFetch<{
      sets: ExamSet[];
      subtests: SubtestMeta[];
      userSetStats: Record<string, { attempts: number; bestScore: number | null }>;
    }>('/api/sets')
      .then((res) => {
        setSets(res.sets);
        setSubtests(res.subtests);
        setUserStats(res.userSetStats || {});
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadSets();
  }, [user?.id, loadSets]);

  useEffect(() => {
    const onClaimed = () => loadSets();
    window.addEventListener('proasn:guest-claimed', onClaimed);
    return () => window.removeEventListener('proasn:guest-claimed', onClaimed);
  }, [loadSets]);

  const startSimulasi = async (setId: string, setTitle: string) => {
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
            Setiap paket mengikuti struktur proasn.bkn.go.id: 531 soal CAT BKN (15 subtes) + 90 pernyataan slider Talent DNA = 621 butir unik berdurasi 152 menit (~2,5 jam, batas SE Kepala BKN No. 6/2026 180 menit). Pilih kerjakan soal atau buka pembahasan langsung.
          </p>
        </div>

        <div className="surface-subtle px-4 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-secondary)] shrink-0">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          <span>3+ perpindahan tab menandai sesi Flagged (dikeluarkan dari Leaderboard)</span>
        </div>
      </header>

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
                    <button
                      type="button"
                      disabled={startingSet === s.id}
                      onClick={() => startSimulasi(s.id, s.title)}
                      className="btn btn-primary btn-sm"
                    >
                      {startingSet === s.id ? 'Menyiapkan CAT...' : `Mulai Paket ${s.code}`}
                      <ChevronRightIcon className="w-4 h-4" />
                    </button>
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
                        className={`inline-block px-2 py-0.5 rounded-[var(--radius-xs)] text-xs font-medium ${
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
