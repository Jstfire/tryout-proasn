import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { UserAvatar } from '../components/PresetAvatars';
import { Listbox } from '../components/Listbox';

type LeaderboardTab = 'akumulasi' | 'simulasi' | 'flashcard' | 'blitz' | 'drill' | 'review';
type ParticipantFilter = 'user' | 'guest' | 'all';

interface SubtestOption {
  id: string;
  title: string;
  sectionCode: string;
}

const PARTICIPANT_TABS: Array<{ id: ParticipantFilter; label: string; shortLabel: string }> = [
  { id: 'user', label: 'Akun Login', shortLabel: 'Akun Login' },
  { id: 'guest', label: 'Guest', shortLabel: 'Guest' },
  { id: 'all', label: 'Gabungan (Login + Guest)', shortLabel: 'Gabungan' },
];

const LEADERBOARD_TABS: Array<{ id: LeaderboardTab; label: string; shortLabel: string }> = [
  { id: 'akumulasi', label: 'Akumulasi Total', shortLabel: 'Akumulasi' },
  { id: 'simulasi', label: 'Simulasi Penuh', shortLabel: 'Simulasi' },
  { id: 'flashcard', label: 'Flash Card', shortLabel: 'Flash Card' },
  { id: 'blitz', label: 'Blitz Sprint', shortLabel: 'Blitz' },
  { id: 'drill', label: 'Drill Subtes', shortLabel: 'Drill' },
  { id: 'review', label: 'Review Salah', shortLabel: 'Review' },
];

function formatModeSummary(mc?: Record<string, number>): string {
  if (!mc) return '';
  const parts: string[] = [];
  if (mc.simulasi_penuh > 0) parts.push(`Sim ${mc.simulasi_penuh}`);
  if (mc.flashcard > 0) parts.push(`FC ${mc.flashcard}`);
  if (mc.blitz_sprint > 0) parts.push(`Blitz ${mc.blitz_sprint}`);
  if (mc.subtes_drill > 0) parts.push(`Drill ${mc.subtes_drill}`);
  if (mc.review_salah > 0) parts.push(`Rev ${mc.review_salah}`);
  return parts.join(', ');
}

function renderEntryDetail(e: any, tab: LeaderboardTab, view: 'best' | 'attempts'): string {
  if (tab === 'flashcard') {
    return `${e.totalCards ?? 0} kartu (Streak ${e.bestStreak ?? 0}x)`;
  }
  if (tab === 'simulasi') {
    return e.setId ? `${String(e.setId).toUpperCase()} (${e.jpmCategory || '-'})` : `${e.attemptCount || 1}x simulasi`;
  }
  if (tab === 'blitz') {
    if (view === 'attempts') {
      return `${e.answeredCount ?? 0} soal (Streak ${e.bestStreak ?? 0}x)`;
    }
    return `${e.attemptCount || 1}x blitz (Streak ${e.bestStreak ?? 0}x)`;
  }
  if (tab === 'drill') {
    return `${e.totalAnswered ?? 0} soal, ${e.subtestCount ?? 1} subtes (${e.attemptCount || 1}x sesi)`;
  }
  if (tab === 'review') {
    return `${e.totalAnswered ?? 0} soal direview (${e.attemptCount || 1}x sesi)`;
  }
  const modeSummary = formatModeSummary(e.modeCounts);
  const base = `${e.attemptCount || 1}x sesi (${e.totalAnswered ?? 0} soal)`;
  return modeSummary ? `${base} - ${modeSummary}` : base;
}

export const LeaderboardPage: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<LeaderboardTab>('akumulasi');
  const [participant, setParticipant] = useState<ParticipantFilter>('user');
  const [setId, setSetId] = useState<string>('all');
  const [view, setView] = useState<'best' | 'attempts'>('best');
  const [subtest, setSubtest] = useState<string>('all');
  const [subtestOptions, setSubtestOptions] = useState<SubtestOption[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = useCallback(() => {
    setLoading(true);
    const qs = new URLSearchParams({ tab, participant });
    if (tab === 'simulasi') {
      qs.set('setId', setId);
      qs.set('view', view);
    } else if (tab === 'blitz') {
      qs.set('view', view);
    } else if (tab === 'drill') {
      qs.set('subtest', subtest);
    }
    apiFetch<{ entries: any[]; subtestOptions?: SubtestOption[] }>(`/api/leaderboard?${qs.toString()}`)
      .then((res) => {
        setEntries(res.entries || []);
        if (res.subtestOptions && res.subtestOptions.length > 0) {
          setSubtestOptions(res.subtestOptions);
        }
      })
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [tab, participant, setId, view, subtest]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    const onClaimed = () => loadLeaderboard();
    window.addEventListener('proasn:guest-claimed', onClaimed);
    return () => window.removeEventListener('proasn:guest-claimed', onClaimed);
  }, [loadLeaderboard]);

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  const drillListboxOptions = [
    { value: 'all', label: 'Semua Subtes Bernilai', meta: 'Potensi, Mansoskul, LitDig' },
    ...subtestOptions.map((s) => ({
      value: s.id,
      label: s.title,
      meta: s.sectionCode.replace('_', ' ').toUpperCase(),
    })),
  ];

  const ctaTarget = tab === 'drill' || tab === 'blitz' ? '/AsesmenProASN/subtes' : '/AsesmenProASN/simulasi';
  const ctaLabel = tab === 'drill' || tab === 'blitz' ? 'Mulai Drill atau Blitz' : 'Mulai Simulasi Sekarang';

  return (
    <div className={containerCls}>
      <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
            Papan Peringkat ProASN
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Merekap seluruh metode latihan bernilai (Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, dan Review Salah) dari akun terdaftar maupun peserta Mode Guest pada sesi bersih terverifikasi.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Kategori papan peringkat"
          className="segmented-track grid grid-cols-3 md:inline-flex w-full md:w-fit shrink-0"
        >
          {LEADERBOARD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="segmented-tab whitespace-nowrap text-center px-2 sm:px-3"
            >
              <span className="md:hidden">{t.shortLabel}</span>
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="surface-panel p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sumber peserta papan peringkat"
          className="segmented-track grid grid-cols-3 sm:inline-flex w-full sm:w-fit shrink-0"
        >
          {PARTICIPANT_TABS.map((pt) => (
            <button
              key={pt.id}
              type="button"
              role="tab"
              aria-selected={participant === pt.id}
              onClick={() => setParticipant(pt.id)}
              className="segmented-tab whitespace-nowrap text-center text-xs px-2 sm:px-3.5"
            >
              <span className="sm:hidden">{pt.shortLabel}</span>
              <span className="hidden sm:inline">{pt.label}</span>
            </button>
          ))}
        </div>

        {participant === 'all' ? (
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-primary)] shrink-0" aria-hidden="true" />
              <span className="text-[var(--accent-text)] font-semibold">Akun Login</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-warning)] shrink-0" aria-hidden="true" />
              <span className="text-[var(--status-warning-text)] font-semibold">Guest</span>
            </span>
          </div>
        ) : participant === 'guest' ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Menampilkan peserta Mode Guest. Login untuk memindahkan skor ke papan Akun Login.
          </p>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            Menampilkan peringkat peserta dengan akun login terdaftar (default).
          </p>
        )}
      </div>

      {tab === 'simulasi' && (
        <div className="surface-panel p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5">
            <span className="col-span-3 sm:col-span-1 text-xs font-semibold text-[var(--text-muted)] mr-1">Paket:</span>
            {['all', 'set_1', 'set_2', 'set_3', 'set_4', 'set_5'].map((s, idx) => (
              <button
                key={s}
                type="button"
                onClick={() => setSetId(s)}
                className={`min-h-[36px] px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors duration-150 ${
                  setId === s
                    ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--surface-page)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                {s === 'all' ? 'Semua' : `Paket ${String.fromCharCode(64 + idx)}`}
              </button>
            ))}
          </div>

          <div className="segmented-track grid grid-cols-2 w-full sm:w-fit sm:inline-flex">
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

      {tab === 'blitz' && (
        <div className="surface-panel p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Blitz Sprint menguji 25 soal cepat lintas 5 subtes utama dalam batas waktu ketat.
          </div>
          <div className="segmented-track grid grid-cols-2 w-full sm:w-fit sm:inline-flex shrink-0">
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

      {tab === 'drill' && (
        <div className="surface-panel p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Filter peringkat Drill Subtes berdasarkan bagian utama atau subtes bernilai tertentu.
          </div>
          <div className="w-full sm:w-80 shrink-0">
            <Listbox
              id="drill-subtest-filter"
              value={subtest}
              options={drillListboxOptions}
              onChange={(val) => setSubtest(val)}
              placeholder="Pilih filter subtes"
            />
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
              {participant === 'user'
                ? 'Belum ada skor dari peserta akun login di kategori ini. Masuk akun dan selesaikan sesi bersih untuk masuk peringkat utama.'
                : participant === 'guest'
                ? 'Belum ada skor dari peserta Mode Guest di kategori ini.'
                : 'Selesaikan Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, atau Review Salah (akun terdaftar maupun Mode Guest) untuk mencatat skor di Leaderboard.'}
            </p>
          </div>
          <Link to={ctaTarget} className="btn btn-primary btn-sm shrink-0">
            {ctaLabel}
          </Link>
        </div>
      ) : (
        <div className="space-y-5 enter-panel">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
            {entries.slice(0, 3).map((e, idx) => {
              const isGuest = Boolean(e.isGuest || !e.username);
              const isCombined = participant === 'all';
              const toneSurface = isCombined
                ? isGuest
                  ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)]'
                  : 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                : idx === 0
                ? 'bg-[var(--surface-card)] border-[var(--status-warning-border)]'
                : 'bg-[var(--surface-card)] border-[var(--border-subtle)]';
              const topAccent = idx === 0 ? 'md:col-span-2 xl:col-span-6' : 'md:col-span-1 xl:col-span-3';
              const cardCls = `${topAccent} ${toneSurface} rounded-[var(--radius-lg)] border p-4 sm:p-5 flex items-center gap-4 stagger-item ${
                isGuest ? '' : 'card-lift'
              }`;
              const cardContent = (
                <>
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
                          ? 'bg-[var(--game-gold)] text-[var(--text-on-gold)]'
                          : idx === 1
                          ? 'bg-[var(--border-strong)] text-[var(--text-primary)]'
                          : 'bg-[var(--surface-ink)] text-[var(--text-on-ink)]'
                      }`}
                    >
                      {e.rank}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">{e.name}</span>
                      {isGuest ? (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] border text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                            isCombined
                              ? 'bg-[var(--surface-card)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                              : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {isCombined && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--status-warning)]" />}
                          Guest
                        </span>
                      ) : isCombined ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--accent-border)] text-[10px] font-semibold text-[var(--accent-text)] shrink-0 whitespace-nowrap">
                          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                          Akun Login
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {isGuest ? 'Peserta Guest' : `@${e.username}`}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs font-mono-num">
                      <span className="font-bold text-[var(--accent-text)]">{e.score}%</span>
                      <span className="text-[var(--text-secondary)]">{e.points} pts</span>
                    </div>
                  </div>
                </>
              );

              if (isGuest) {
                return (
                  <div
                    key={`${e.userId}-${e.attemptId || e.rank}`}
                    style={{ '--stagger-i': idx } as React.CSSProperties}
                    className={cardCls}
                  >
                    {cardContent}
                  </div>
                );
              }
              return (
                <Link
                  key={`${e.userId}-${e.attemptId || e.rank}`}
                  to={`/AsesmenProASN/profil/${e.username}`}
                  style={{ '--stagger-i': idx } as React.CSSProperties}
                  className={cardCls}
                >
                  {cardContent}
                </Link>
              );
            })}
          </div>

          <div className="surface-panel overflow-hidden">
            <div className="lg:hidden divide-y divide-[var(--border-subtle)]">
              {entries.map((e) => {
                const isGuest = Boolean(e.isGuest || !e.username);
                const isCombined = participant === 'all';
                const mobileRowTone = isCombined
                  ? isGuest
                    ? 'bg-[var(--status-warning-soft)]'
                    : 'bg-[var(--accent-soft)]'
                  : '';
                const rowBody = (
                  <>
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 min-w-[2rem] px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-center text-xs font-mono-num font-bold text-[var(--text-primary)] shrink-0">
                        #{e.rank}
                      </span>
                      <UserAvatar avatarType={e.avatarType} avatarValue={e.avatarValue} name={e.name} sizeClass="w-8 h-8" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-xs text-[var(--text-primary)] truncate">{e.name}</span>
                          {isGuest ? (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] border text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                                isCombined
                                  ? 'bg-[var(--surface-card)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                                  : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {isCombined && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--status-warning)]" />}
                              Guest
                            </span>
                          ) : isCombined ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--accent-border)] text-[10px] font-semibold text-[var(--accent-text)] shrink-0 whitespace-nowrap">
                              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                              Akun Login
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {isGuest ? 'Mode Guest' : `@${e.username}${e.instansi ? ` - ${e.instansi}` : ''}`}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {renderEntryDetail(e, tab, view)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num font-bold text-sm text-[var(--accent-text)]">{e.score}%</div>
                      <div className="font-mono-num text-[11px] font-semibold text-[var(--text-primary)]">{e.points} pts</div>
                    </div>
                  </>
                );
                if (isGuest) {
                  return (
                    <div
                      key={`m-${e.userId}-${e.attemptId || e.rank}`}
                      className={`p-3.5 flex items-start justify-between gap-3 ${mobileRowTone}`}
                    >
                      {rowBody}
                    </div>
                  );
                }
                return (
                  <Link
                    key={`m-${e.userId}-${e.attemptId || e.rank}`}
                    to={`/AsesmenProASN/profil/${e.username}`}
                    className={`p-3.5 flex items-start justify-between gap-3 interactive-row ${mobileRowTone}`}
                  >
                    {rowBody}
                  </Link>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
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
                  {entries.map((e) => {
                    const isGuest = Boolean(e.isGuest || !e.username);
                    const isCombined = participant === 'all';
                    const rowToneCls = isCombined
                      ? isGuest
                        ? 'bg-[var(--status-warning-soft)]'
                        : 'bg-[var(--accent-soft)]'
                      : 'interactive-row';
                    return (
                      <tr key={`${e.userId}-${e.attemptId || e.rank}`} className={`${rowToneCls} transition-colors duration-100`}>
                        <td className="py-2.5 px-4 font-mono-num font-bold text-[var(--text-primary)]">#{e.rank}</td>
                        <td className="py-2.5 px-4">
                          {isGuest ? (
                            <div className="flex items-center gap-2.5">
                              <UserAvatar avatarType={e.avatarType} avatarValue={e.avatarValue} name={e.name} sizeClass="w-8 h-8" />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[var(--text-primary)]">{e.name}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] border text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                                      isCombined
                                        ? 'bg-[var(--surface-card)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                                        : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                    }`}
                                  >
                                    {isCombined && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--status-warning)]" />}
                                    Guest
                                  </span>
                                </div>
                                <div className="text-xs text-[var(--text-muted)]">Peserta Guest</div>
                              </div>
                            </div>
                          ) : (
                            <Link to={`/AsesmenProASN/profil/${e.username}`} className="flex items-center gap-2.5 group">
                              <UserAvatar avatarType={e.avatarType} avatarValue={e.avatarValue} name={e.name} sizeClass="w-8 h-8" />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                                    {e.name}
                                  </span>
                                  {isCombined && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-card)] border border-[var(--accent-border)] text-[10px] font-semibold text-[var(--accent-text)] shrink-0 whitespace-nowrap">
                                      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                                      Akun Login
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[var(--text-muted)]">@{e.username}</div>
                              </div>
                            </Link>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-secondary)] text-xs">
                          {isGuest ? 'Mode Guest' : e.instansi || '-'}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num font-bold text-[var(--accent-text)] text-right">
                          {e.score}%
                        </td>
                        <td className="py-2.5 px-4 font-mono-num font-semibold text-[var(--text-primary)] text-right">
                          {e.points}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[var(--text-muted)]">
                          {renderEntryDetail(e, tab, view)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
