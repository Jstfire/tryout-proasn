import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { UserAvatar } from '../components/PresetAvatars';

export const LeaderboardPage: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<'akumulasi' | 'simulasi' | 'flashcard'>('akumulasi');
  const [setId, setSetId] = useState<string>('all');
  const [view, setView] = useState<'best' | 'attempts'>('best');
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ tab });
    if (tab === 'simulasi') {
      qs.set('setId', setId);
      qs.set('view', view);
    }
    apiFetch<{ entries: any[] }>(`/api/leaderboard?${qs.toString()}`)
      .then((res) => setEntries(res.entries || []))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [tab, setId, view]);

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  return (
    <div className={containerCls}>
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
            Papan Peringkat ProASN
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Dihitung hanya dari subtes bernilai (Potensi, Mansoskul, dan Literasi Digital) pada sesi bersih terverifikasi.
          </p>
        </div>

        <div role="tablist" aria-label="Kategori papan peringkat" className="segmented-track w-fit max-w-full flex-nowrap overflow-x-auto shrink-0">
          {[
            { id: 'akumulasi', label: 'Akumulasi Total' },
            { id: 'simulasi', label: 'Simulasi Penuh' },
            { id: 'flashcard', label: 'Flash Card' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as any)}
              className="segmented-tab whitespace-nowrap shrink-0"
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {tab === 'simulasi' && (
        <div className="surface-panel p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">Paket:</span>
            {['all', 'set_1', 'set_2', 'set_3', 'set_4', 'set_5'].map((s, idx) => (
              <button
                key={s}
                type="button"
                onClick={() => setSetId(s)}
                className={`min-h-[34px] px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors duration-150 ${
                  setId === s
                    ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--surface-page)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                {s === 'all' ? 'Semua' : `Paket ${String.fromCharCode(64 + idx)}`}
              </button>
            ))}
          </div>

          <div className="segmented-track w-fit">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'best'}
              onClick={() => setView('best')}
              className="segmented-tab text-xs"
            >
              Skor Terbaik
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'attempts'}
              onClick={() => setView('attempts')}
              className="segmented-tab text-xs"
            >
              Per Attempt
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="surface-panel p-8 text-center text-sm font-medium text-[var(--text-muted)]">
          Memuat peringkat...
        </div>
      ) : entries.length === 0 ? (
        <div className="surface-panel p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-display font-bold text-base sm:text-lg text-[var(--text-primary)]">
              Belum Ada Data Peringkat di Kategori Ini
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Masuk akun dan selesaikan Simulasi Penuh atau Flash Card untuk mencatat skor resmi di Leaderboard.
            </p>
          </div>
          <Link to="/AsesmenProASN/simulasi" className="btn btn-primary btn-sm shrink-0">
            Mulai Simulasi Sekarang
          </Link>
        </div>
      ) : (
        <div className="space-y-5 enter-panel">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {entries.slice(0, 3).map((e, idx) => (
              <Link
                key={`${e.userId}-${e.attemptId || e.rank}`}
                to={`/AsesmenProASN/profil/${e.username}`}
                style={{ '--stagger-i': idx } as React.CSSProperties}
                className={`${
                  idx === 0
                    ? 'md:col-span-6 bg-[var(--surface-card)] border-[var(--game-gold)] border-t-2'
                    : 'md:col-span-3 bg-[var(--surface-card)] border-[var(--border-subtle)]'
                } rounded-[var(--radius-lg)] border p-4 sm:p-5 flex items-center gap-4 card-lift stagger-item`}
              >
                <div className="relative shrink-0">
                  <UserAvatar
                    avatarType={e.avatarType}
                    avatarValue={e.avatarValue}
                    name={e.name}
                    sizeClass={idx === 0 ? 'w-14 h-14' : 'w-11 h-11'}
                  />
                  <span
                    className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full text-xs font-extrabold font-mono-num flex items-center justify-center border-2 border-[var(--surface-card)] ${
                      idx === 0
                        ? 'bg-[var(--game-gold)] text-white'
                        : idx === 1
                        ? 'bg-[var(--border-strong)] text-[var(--text-primary)]'
                        : 'bg-[var(--surface-ink)] text-[var(--text-on-ink)]'
                    }`}
                  >
                    {e.rank}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">{e.name}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">@{e.username}</div>
                  <div className="mt-1 flex items-center gap-3 text-xs font-mono-num">
                    <span className="font-bold text-[var(--accent-text)]">{e.score}%</span>
                    <span className="text-[var(--text-secondary)]">{e.points} pts</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="surface-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Peringkat</th>
                    <th className="py-2.5 px-4 font-semibold">Peserta</th>
                    <th className="py-2.5 px-4 font-semibold">Instansi</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Akurasi</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Poin</th>
                    <th className="py-2.5 px-4 font-semibold">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {entries.map((e) => (
                    <tr key={`${e.userId}-${e.attemptId || e.rank}`} className="interactive-row transition-colors duration-100">
                      <td className="py-2.5 px-4 font-mono-num font-bold text-[var(--text-primary)]">#{e.rank}</td>
                      <td className="py-2.5 px-4">
                        <Link to={`/AsesmenProASN/profil/${e.username}`} className="flex items-center gap-2.5 group">
                          <UserAvatar avatarType={e.avatarType} avatarValue={e.avatarValue} name={e.name} sizeClass="w-8 h-8" />
                          <div>
                            <div className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                              {e.name}
                            </div>
                            <div className="text-xs text-[var(--text-muted)]">@{e.username}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-secondary)] text-xs">{e.instansi || '-'}</td>
                      <td className="py-2.5 px-4 font-mono-num font-bold text-[var(--accent-text)] text-right">
                        {e.score}%
                      </td>
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-[var(--text-primary)] text-right">
                        {e.points}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[var(--text-muted)]">
                        {tab === 'flashcard'
                          ? `${e.totalCards} kartu (Streak ${e.bestStreak}x)`
                          : tab === 'simulasi' && e.setId
                          ? `${e.setId.toUpperCase()} (${e.jpmCategory || '-'})`
                          : `${e.attemptCount || 1}x sesi`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
