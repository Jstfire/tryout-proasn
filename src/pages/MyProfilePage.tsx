import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDurationClock, saveAttemptNonce } from '../lib/api';
import { PRESET_AVATARS, PresetAvatarSvg, UserAvatar } from '../components/PresetAvatars';
import { Listbox } from '../components/Listbox';
import {
  JpmGauge,
  NineBoxTalentMatrix,
  RiasecHexagonChart,
  TalentDnaClusterBars,
} from '../components/MyAsnCharts';
import { MyAsnDetailKompetensi } from '../components/MyAsnDetailKompetensi';
import { IntegrityFlagNotice } from '../components/IntegrityNotice';
import { UploadIcon, UserIcon } from '../components/Icons';

type ProfileTab = 'akumulasi' | 'simulasi' | 'flashcard' | 'blitz' | 'drill' | 'review';

const PROFILE_TABS: Array<{ id: ProfileTab; label: string; shortLabel: string }> = [
  { id: 'akumulasi', label: 'Akumulasi Total', shortLabel: 'Akumulasi' },
  { id: 'simulasi', label: 'Simulasi Penuh', shortLabel: 'Simulasi' },
  { id: 'flashcard', label: 'Flash Card', shortLabel: 'Flash Card' },
  { id: 'blitz', label: 'Blitz Sprint', shortLabel: 'Blitz' },
  { id: 'drill', label: 'Drill Subtes', shortLabel: 'Drill' },
  { id: 'review', label: 'Review Salah', shortLabel: 'Review' },
];

const MODE_LABELS: Record<string, string> = {
  simulasi_penuh: 'Simulasi Penuh',
  flashcard: 'Flash Card',
  blitz_sprint: 'Blitz Sprint',
  subtes_drill: 'Drill Subtes',
  review_salah: 'Review Salah',
};

const POTENSI_LABELS: Record<string, string> = {
  figural_matriks: 'Matriks Figural 3x3',
  numerik: 'Numerik & Pola Angka',
  komparasi_angka: 'Komparasi Angka Cepat',
  figural_rotasi: 'Figural Rotasi',
  figural_pola: 'Figural Pola',
  verbal: 'Verbal & Logika',
  penalaran: 'Penalaran',
};

const JENJANG_OPTIONS = [
  { value: 'Pelaksana / Terampil', label: 'Pelaksana / Terampil (Lv 1)' },
  { value: 'Ahli Pertama', label: 'Ahli Pertama / Pengawas (Lv 2)' },
  { value: 'Ahli Muda', label: 'Ahli Muda / Administrator (Lv 3)' },
  { value: 'Ahli Madya', label: 'Ahli Madya (Lv 4)' },
  { value: 'JPT Pratama', label: 'JPT Pratama (Lv 4-5)' },
];

export const MyProfilePage: React.FC = () => {
  const { user, setUserDirect, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<ProfileTab>('akumulasi');
  const [attemptId, setAttemptId] = useState<string>('');
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [launchingMode, setLaunchingMode] = useState<string>('');

  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editInstansi, setEditInstansi] = useState('');
  const [editJabatan, setEditJabatan] = useState('');
  const [editJenjang, setEditJenjang] = useState('Ahli Pertama');
  const [editBio, setEditBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');

  const handleTabChange = (nextTab: ProfileTab) => {
    setTab(nextTab);
    setAttemptId('');
  };

  const launchQuickMode = async (mode: 'review_salah' | 'flashcard' | 'blitz_sprint') => {
    setLaunchingMode(mode);
    setMsg('');
    try {
      const res = await apiFetch<{ attemptId: string; sessionNonce: string }>('/api/attempts/start', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      saveAttemptNonce(res.attemptId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${res.attemptId}`);
    } catch (e: any) {
      setMsg(e.message || 'Gagal memulai sesi latihan');
    } finally {
      setLaunchingMode('');
    }
  };

  const loadProfile = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab });
      if (tab !== 'akumulasi' && attemptId) qs.set('attemptId', attemptId);
      const res = await apiFetch<any>(`/api/profile/me?${qs.toString()}`);
      setProfileData(res);
      if (tab === 'simulasi' && !attemptId && res.selectedAttemptId) {
        setAttemptId(res.selectedAttemptId);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user, tab, attemptId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const onClaimed = () => {
      void loadProfile();
    };
    window.addEventListener('proasn:guest-claimed', onClaimed);
    return () => window.removeEventListener('proasn:guest-claimed', onClaimed);
  }, [loadProfile]);

  useEffect(() => {
    if (!showEdit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowEdit(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showEdit]);

  const openEditor = () => {
    if (!user) return;
    setEditName(user.name);
    setEditInstansi(user.instansi);
    setEditJabatan(user.jabatan);
    setEditJenjang(user.jenjangTarget);
    setEditBio(user.bio || '');
    setMsg('');
    setShowEdit(true);
  };

  const saveProfileInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const res = await apiFetch<any>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          instansi: editInstansi,
          jabatan: editJabatan,
          jenjang_target: editJenjang,
          bio: editBio,
        }),
      });
      if (res.user) setUserDirect(res.user);
      setShowEdit(false);
      loadProfile();
    } catch (err: any) {
      setMsg(err.message || 'Gagal menyimpan profil');
    } finally {
      setSaving(false);
    }
  };

  const selectPresetAvatar = async (presetId: string) => {
    setSaving(true);
    setMsg('');
    try {
      const res = await apiFetch<any>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ presetAvatar: presetId }),
      });
      if (res.user) setUserDirect(res.user);
      setMsg('Avatar preset diperbarui.');
    } catch (err: any) {
      setMsg(err.message || 'Gagal mengganti avatar');
    } finally {
      setSaving(false);
    }
  };

  const uploadCustomAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMsg('Ukuran file maksimal 2 MB.');
      return;
    }
    setUploading(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<any>('/api/avatars/upload', {
        method: 'POST',
        body: fd,
      });
      if (res.user) setUserDirect(res.user);
      setMsg('Avatar berhasil diunggah ke Google Drive.');
    } catch (err: any) {
      setMsg(err.message || 'Gagal mengunggah gambar ke Google Drive');
    } finally {
      setUploading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 text-center text-sm font-medium text-[var(--text-muted)]">
        Memuat profil...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="surface-panel p-7 text-center space-y-4">
          <UserIcon className="w-10 h-10 text-[var(--accent-text)] mx-auto" />
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Profil MyASN Tersedia untuk Akun Terdaftar
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Pada mode Guest, menu Profil tidak ditampilkan dan hasil tryout muncul di akhir sesi. Masuk atau daftar akun gratis (tanpa verifikasi email) untuk membuka sidebar Profil MyASN permanen.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm">
              Masuk
            </Link>
            <Link to="/AsesmenProASN/register" className="btn btn-secondary btn-sm">
              Daftar Akun
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const report = profileData?.report;
  const summary = profileData?.summary;
  const byMode = summary?.byMode;
  const subtestTitles: Record<string, string> = profileData?.subtestTitles || {};
  const simAttempts: any[] = profileData?.simulasiAttempts || [];
  const modeAttempts: any[] = profileData?.modeAttempts || [];
  const recentAttempts: any[] = profileData?.recentAttempts || [];

  const activeSimId = tab === 'simulasi' ? attemptId || simAttempts[0]?.id || '' : attemptId;
  const selectedAttempt =
    tab === 'simulasi'
      ? simAttempts.find((a) => a.id === activeSimId) || null
      : tab !== 'akumulasi' && attemptId
      ? modeAttempts.find((a) => a.id === attemptId) || null
      : null;

  const formatAttemptLabel = (a: any, idx: number): string => {
    if (a.mode === 'simulasi_penuh') {
      return `Attempt #${idx + 1} - ${(a.set_id || '').toUpperCase()}`;
    }
    if (a.mode === 'subtes_drill' && a.subtest_filter) {
      return `Sesi #${idx + 1} - ${subtestTitles[a.subtest_filter] || a.subtest_filter}`;
    }
    return `Sesi #${idx + 1} - ${MODE_LABELS[a.mode] || a.mode}`;
  };

  const formatAttemptScope = (a: any): string => {
    if (a.set_id) return String(a.set_id).toUpperCase();
    if (a.subtest_filter) return subtestTitles[a.subtest_filter] || a.subtest_filter;
    return '-';
  };

  const activityTitle =
    tab === 'simulasi' && selectedAttempt
      ? `Profiling Talenta ProASN ${(selectedAttempt.set_id || '').toUpperCase()}`
      : tab === 'flashcard'
      ? 'Akumulasi Flash Card ProASN 2026'
      : tab === 'blitz'
      ? 'Akumulasi Blitz Sprint ProASN 2026'
      : tab === 'drill'
      ? 'Akumulasi Drill Subtes ProASN 2026'
      : tab === 'review'
      ? 'Akumulasi Review Soal Salah ProASN 2026'
      : 'Akumulasi Profiling Talenta ProASN 2026';

  const activityYear = selectedAttempt?.finished_at
    ? String(new Date(selectedAttempt.finished_at).getFullYear())
    : '2026';

  const attemptOptions =
    tab === 'simulasi'
      ? simAttempts.map((a, idx) => ({
          value: a.id,
          label: formatAttemptLabel(a, idx),
          meta: `${a.score_overall ?? '-'}% (${a.finished_at ? new Date(a.finished_at).toLocaleDateString('id-ID') : '-'})`,
        }))
      : [
          { value: '', label: 'Semua Sesi (Akumulasi Mode)', meta: `${modeAttempts.length} sesi` },
          ...modeAttempts.map((a, idx) => ({
            value: a.id,
            label: formatAttemptLabel(a, idx),
            meta: `${a.score_overall !== null && a.score_overall !== undefined ? `${a.score_overall}%` : `${a.answered_count} butir`} (${
              a.finished_at ? new Date(a.finished_at).toLocaleDateString('id-ID') : '-'
            })`,
          })),
        ];

  const simStat = byMode?.simulasi_penuh;
  const fcStat = byMode?.flashcard;
  const blitzStat = byMode?.blitz_sprint;
  const drillStat = byMode?.subtes_drill;
  const reviewStat = byMode?.review_salah;
  const weakSpotCount: number = profileData?.weakSpotCount ?? 0;
  const activeAttempts: any[] = profileData?.activeAttempts || [];
  const latestSimId: string = simAttempts[0]?.id || '';

  const resumeActiveFromProfile = async (actId: string) => {
    try {
      const res = await apiFetch<{ status: string; sessionNonce?: string }>(`/api/attempts/${actId}/resume`, {
        method: 'POST',
      });
      if (res.status === 'completed') {
        nav(`/AsesmenProASN/hasil/${actId}`);
        return;
      }
      if (res.sessionNonce) saveAttemptNonce(actId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${actId}`);
    } catch {
      void loadProfile();
    }
  };

  const summaryCards: Array<{
    tabId: ProfileTab;
    title: string;
    value: string;
    subtext: string;
    accent?: boolean;
  }> = [
    {
      tabId: 'akumulasi',
      title: 'Total Sesi',
      value: String(summary?.totalSessions ?? 0),
      subtext: `${summary?.totalAnswered ?? 0} soal dijawab`,
    },
    {
      tabId: 'simulasi',
      title: 'Simulasi Penuh',
      value: `${simStat?.sessions ?? summary?.simulasiCount ?? 0}x`,
      subtext: simStat?.bestScore !== null && simStat?.bestScore !== undefined ? `Terbaik ${simStat.bestScore}%` : 'Paket 16 subtes',
      accent: true,
    },
    {
      tabId: 'flashcard',
      title: 'Flash Card',
      value: `${fcStat?.sessions ?? summary?.flashcard?.sessions ?? 0}x`,
      subtext: `${fcStat?.totalAnswered ?? summary?.flashcard?.totalCards ?? 0} kartu`,
    },
    {
      tabId: 'blitz',
      title: 'Blitz Sprint',
      value: `${blitzStat?.sessions ?? 0}x`,
      subtext: blitzStat?.bestScore !== null && blitzStat?.bestScore !== undefined ? `Terbaik ${blitzStat.bestScore}%` : `${blitzStat?.totalAnswered ?? 0} soal`,
    },
    {
      tabId: 'drill',
      title: 'Drill Subtes',
      value: `${drillStat?.sessions ?? 0}x`,
      subtext: `${drillStat?.totalAnswered ?? 0} butir latihan`,
    },
    {
      tabId: 'review',
      title: 'Review Salah',
      value: `${reviewStat?.sessions ?? 0}x`,
      subtext:
        (reviewStat?.sessions ?? 0) === 0 && weakSpotCount > 0
          ? `${weakSpotCount} soal siap direview`
          : `${reviewStat?.totalAnswered ?? 0} soal diulang`,
    },
  ];

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter">
      <section className="surface-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar
              avatarType={user.avatarType}
              avatarValue={user.avatarValue}
              name={user.name}
              sizeClass="w-14 h-14 sm:w-16 sm:h-16"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] truncate">
                  {user.name}
                </h1>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">@{user.username}</span>
              </div>
              <div className="text-xs sm:text-sm text-[var(--text-secondary)]">
                {user.jabatan} | {user.instansi}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs font-mono-num text-[var(--text-secondary)]">
                <span>Target: {user.jenjangTarget}</span>
                <span>{user.xp} XP</span>
                <span>Best Streak {user.streakBest}x</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap w-full lg:w-auto gap-2.5 shrink-0">
            <Link to={`/AsesmenProASN/profil/${user.username}`} className="btn btn-secondary btn-sm">
              Tampilan Publik
            </Link>
            <button type="button" onClick={openEditor} className="btn btn-primary btn-sm">
              Edit Profil & Avatar
            </button>
          </div>
        </div>
        {user.bio && (
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
            {user.bio}
          </p>
        )}
      </section>

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Kategori rapor MyASN"
          className="segmented-track grid grid-cols-3 lg:inline-flex w-full lg:w-fit"
        >
          {PROFILE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => handleTabChange(t.id)}
              className="segmented-tab whitespace-nowrap text-center px-2 sm:px-3"
            >
              <span className="lg:hidden">{t.shortLabel}</span>
              <span className="hidden lg:inline">{t.label}</span>
            </button>
          ))}
        </div>

        {((tab === 'simulasi' && simAttempts.length > 0) ||
          (tab !== 'akumulasi' && tab !== 'simulasi' && modeAttempts.length > 0)) && (
          <div className="w-full sm:w-80 shrink-0">
            <Listbox
              id="profile-attempt-picker"
              value={tab === 'simulasi' ? attemptId || simAttempts[0]?.id || '' : attemptId}
              options={attemptOptions}
              onChange={(val) => setAttemptId(val)}
              placeholder="Pilih sesi latihan"
            />
          </div>
        )}
      </div>

      {activeAttempts.length > 0 && (
        <section aria-label="Sesi latihan aktif" className="surface-panel border-[var(--accent-border)] bg-[var(--accent-soft)]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[var(--accent-text)]">
              Sesi Aktif Belum Diselesaikan ({activeAttempts.length})
            </div>
            <div className="text-xs text-[var(--text-secondary)] truncate">
              {MODE_LABELS[activeAttempts[0].mode] || activeAttempts[0].mode}
              {activeAttempts[0].setId ? ` (${String(activeAttempts[0].setId).toUpperCase()})` : ''} - Progres {activeAttempts[0].answeredCount}/{activeAttempts[0].totalQuestions} butir
              {activeAttempts[0].expiresAt
                ? ` - Sisa spare ${formatDurationClock(Math.max(0, Math.ceil((activeAttempts[0].expiresAt - Date.now()) / 1000)))}`
                : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void resumeActiveFromProfile(activeAttempts[0].id)}
            className="btn btn-primary btn-sm shrink-0 w-fit"
          >
            Lanjutkan Sesi
          </button>
        </section>
      )}

      {summary && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] overflow-hidden">
          {summaryCards.map((card) => {
            const isActive = tab === card.tabId;
            return (
              <button
                key={card.tabId}
                type="button"
                onClick={() => handleTabChange(card.tabId)}
                className={`p-3.5 sm:p-4 text-left transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--accent-soft)]'
                    : 'bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">{card.title}</div>
                <div
                  className={`text-lg sm:text-xl font-extrabold font-mono-num mt-0.5 ${
                    isActive || card.accent ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {card.value}
                </div>
                <div className="text-[11px] font-mono-num text-[var(--text-secondary)] mt-0.5 truncate">
                  {card.subtext}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {loading ? (
        <div className="surface-panel p-8 text-center text-sm font-medium text-[var(--text-muted)]">
          Menyusun profil MyASN...
        </div>
      ) : !report ? (
        tab === 'review' ? (
          <div className="surface-panel p-8 text-center space-y-3">
            <div className="font-display font-bold text-lg text-[var(--text-primary)]">
              {weakSpotCount > 0
                ? 'Belum Ada Sesi Review Salah yang Diselesaikan'
                : 'Belum Ada Soal Salah atau Bookmark'}
            </div>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
              {weakSpotCount > 0
                ? `Anda sudah memiliki ${weakSpotCount} butir soal salah / bookmark dari sesi sebelumnya (termasuk Simulasi Penuh, Flash Card, atau Blitz) yang siap diulang. Tab ini akan terisi rapor setelah Anda menyelesaikan sesi latihan Review Salah.`
                : 'Belum ada butir soal salah atau bookmark yang terkumpul dari sesi latihan Anda untuk diulang pada mode Review Salah.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {weakSpotCount > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={launchingMode === 'review_salah'}
                    onClick={() => launchQuickMode('review_salah')}
                    className="btn btn-primary btn-sm"
                  >
                    {launchingMode === 'review_salah'
                      ? 'Menyiapkan Soal...'
                      : `Mulai Review Salah (${Math.min(40, weakSpotCount)} Soal)`}
                  </button>
                  {latestSimId ? (
                    <Link to={`/AsesmenProASN/hasil/${latestSimId}`} className="btn btn-secondary btn-sm">
                      Lihat Pembahasan Simulasi Terakhir
                    </Link>
                  ) : (
                    <Link to="/AsesmenProASN/simulasi" className="btn btn-secondary btn-sm">
                      Buka Simulasi Penuh
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/AsesmenProASN/simulasi" className="btn btn-primary btn-sm">
                    Mulai Simulasi Penuh
                  </Link>
                  <Link to="/AsesmenProASN/subtes" className="btn btn-secondary btn-sm">
                    Buka Drill &amp; Blitz
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="surface-panel p-8 text-center space-y-3">
            <div className="font-display font-bold text-lg text-[var(--text-primary)]">
              {tab === 'simulasi'
                ? 'Belum Ada Sesi Simulasi Penuh'
                : tab === 'flashcard'
                ? 'Belum Ada Sesi Flash Card'
                : tab === 'blitz'
                ? 'Belum Ada Sesi Blitz Sprint'
                : tab === 'drill'
                ? 'Belum Ada Sesi Drill Subtes'
                : 'Belum Ada Data Asesmen untuk Kategori Ini'}
            </div>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
              {tab === 'simulasi'
                ? 'Selesaikan satu paket Simulasi Penuh 16 subtes standar BKN untuk menampilkan rapor simulasi di tab ini.'
                : tab === 'flashcard'
                ? 'Mulai Flash Card Kilat (tempo adaptif 5-53 detik/soal sesuai subtes Simulasi Penuh) untuk melatih refleks cepat sekaligus menyimpan histori di tab ini.'
                : tab === 'blitz'
                ? 'Selesaikan sesi Blitz Sprint 25 soal cepat untuk memetakan akurasi lintas konteks di tab ini.'
                : tab === 'drill'
                ? 'Pilih salah satu subtes atau instrumen Tripatha / Talent DNA pada menu Drill Subtes untuk mengisi tab ini.'
                : 'Selesaikan Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, atau Review Salah untuk mengisi laporan MyASN Anda.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {tab === 'flashcard' ? (
                <button
                  type="button"
                  disabled={launchingMode === 'flashcard'}
                  onClick={() => launchQuickMode('flashcard')}
                  className="btn btn-primary btn-sm"
                >
                  {launchingMode === 'flashcard' ? 'Menyiapkan...' : 'Mulai Flash Card Kilat'}
                </button>
              ) : tab === 'blitz' ? (
                <button
                  type="button"
                  disabled={launchingMode === 'blitz_sprint'}
                  onClick={() => launchQuickMode('blitz_sprint')}
                  className="btn btn-primary btn-sm"
                >
                  {launchingMode === 'blitz_sprint' ? 'Menyiapkan...' : 'Mulai Blitz Sprint'}
                </button>
              ) : tab === 'drill' ? (
                <Link to="/AsesmenProASN/subtes" className="btn btn-primary btn-sm">
                  Buka Drill Subtes
                </Link>
              ) : (
                <>
                  <Link to="/AsesmenProASN/simulasi" className="btn btn-primary btn-sm">
                    Mulai Simulasi Penuh
                  </Link>
                  <Link to="/AsesmenProASN/subtes" className="btn btn-secondary btn-sm">
                    Buka Drill &amp; Blitz
                  </Link>
                </>
              )}
            </div>
          </div>
        )
      ) : (
        <div className="space-y-5 enter-panel">
          {selectedAttempt && (
            <div className="surface-panel px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Layanan ASN - {MODE_LABELS[selectedAttempt.mode] || selectedAttempt.mode}
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
                  {tab === 'simulasi' ? activityTitle : `${MODE_LABELS[selectedAttempt.mode] || selectedAttempt.mode} - ${formatAttemptScope(selectedAttempt)}`}
                </div>
                <div className="text-xs font-mono-num text-[var(--text-muted)]">
                  {activityYear} - Selesai{' '}
                  {selectedAttempt.finished_at
                    ? new Date(selectedAttempt.finished_at).toLocaleString('id-ID')
                    : '-'}
                </div>
              </div>
              <Link
                to={`/AsesmenProASN/hasil/${selectedAttempt.id}`}
                className="btn btn-secondary btn-sm shrink-0"
              >
                Buka Pembahasan & Rapor Sesi
              </Link>
            </div>
          )}

          {selectedAttempt?.integrity_status === 'flagged' && (
            <IntegrityFlagNotice
              integrityStatus={selectedAttempt.integrity_status}
              violationCount={selectedAttempt.violation_count || 0}
              events={selectedAttempt.integrity_events || []}
            />
          )}

          {report.detail && (
            <MyAsnDetailKompetensi
              detail={report.detail}
              riasec={report.riasec}
              activityTitle={activityTitle}
              yearLabel={activityYear}
              jpmPercent={report.jpmPercent}
            />
          )}

          {report.scoreOverall !== null && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 surface-panel p-5 flex flex-col gap-4">
                <JpmGauge percent={report.jpmPercent} category={report.jpmCategory} />
                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] pt-3.5 border-t border-[var(--border-subtle)] text-center">
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Potensi</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {report.scorePotensi !== null ? `${report.scorePotensi}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Mansoskul</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {report.scoreMansoskul !== null ? `${report.scoreMansoskul}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Lit. Digital</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {report.scoreLiterasi !== null ? `${report.scoreLiterasi}%` : '-'}
                    </div>
                  </div>
                </div>
                {report.detail?.potensiPsychogram?.some((p: any) => p.count > 0) && (
                  <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Psikogram Potensi (Skala 1 - 5)
                    </div>
                    {report.detail.potensiPsychogram
                      .filter((p: any) => p.count > 0)
                      .map((p: any) => (
                        <div key={p.key} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-[var(--text-secondary)]">
                              {POTENSI_LABELS[p.key] || p.key.replace('_', ' ')}
                            </span>
                            <span className="font-mono-num text-[var(--text-primary)]">
                              {p.scale5} / 5 ({p.pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                            <div className="h-full bg-[var(--accent-primary)] rounded-full" style={{ width: `${p.pct}%` }} />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 surface-panel p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Kotak Manajemen Talenta (9-Box)
                  </h2>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Skema Manajemen Talenta BKN</span>
                </div>
                <NineBoxTalentMatrix
                  activeBox={report.nineBoxPos}
                  scorePotensi={report.scorePotensi}
                  scoreMansoskul={report.scoreMansoskul}
                  scoreOverall={report.scoreOverall}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-6 surface-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Tripatha Karier (RIASEC)</h2>
                {report.riasec && (
                  <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-mono-num font-bold whitespace-nowrap shrink-0">
                    Kode: {report.riasec.hollandCode}
                  </span>
                )}
              </div>
              {report.riasec ? (
                <>
                  <RiasecHexagonChart riasec={report.riasec} />
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {report.riasec.careerTracks.map((tr: any) => (
                      <div key={tr.track} className="flex items-center justify-between text-xs py-2">
                        <span className="font-medium text-[var(--text-primary)]">{tr.label}</span>
                        <span className="font-mono-num font-bold text-[var(--accent-text)]">{tr.pct}%</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-5 text-center text-xs text-[var(--text-muted)] space-y-2.5">
                  <p>Belum ada data Tripatha Karier RIASEC.</p>
                  <Link to="/AsesmenProASN/subtes" className="btn btn-ink btn-sm">
                    Isi Tripatha Karier
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 surface-panel p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Talent DNA (45 Bakat Alami)</h2>
              {report.talentDna ? (
                <>
                  <TalentDnaClusterBars talentDna={report.talentDna} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <div>
                      <div className="text-xs font-bold text-[var(--status-success-text)] mb-1.5">Top 10 Talenta Dominan</div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {report.talentDna.top10.map((t: any, i: number) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="truncate">{i + 1}. {t.label}</span>
                            <span className="font-mono-num font-bold text-[var(--status-success-text)] shrink-0">{t.score}%</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--status-warning-text)] mb-1.5">Bottom 5 Area Rentan</div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {report.talentDna.bottom5.map((t: any, i: number) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="truncate">{i + 1}. {t.label}</span>
                            <span className="font-mono-num font-bold text-[var(--status-warning-text)] shrink-0">{t.score}%</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-5 text-center text-xs text-[var(--text-muted)] space-y-2.5">
                  <p>Belum ada data Talent DNA.</p>
                  <Link to="/AsesmenProASN/subtes" className="btn btn-secondary btn-sm">
                    Isi Talent DNA
                  </Link>
                </div>
              )}
            </div>
          </div>

          {recentAttempts.length > 0 && (
            <div />
          )}
        </div>
      )}

      {!loading && recentAttempts.length > 0 && (
        <section className="surface-panel overflow-hidden enter-panel">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
              Riwayat Sesi Latihan
            </h2>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {recentAttempts.length} sesi terbaru
            </span>
          </div>
          <div className="lg:hidden divide-y divide-[var(--border-subtle)]">
            {recentAttempts.map((a) => (
              <div key={`m-${a.id}`} className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-xs text-[var(--text-primary)]">
                      <span>{MODE_LABELS[a.mode] || a.mode}</span>
                      {a.status === 'abandoned' && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                          Diarsipkan
                        </span>
                      )}
                      {a.finish_reason === 'auto_expired' && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-info-soft)] border border-[var(--status-info-border)] text-[10px] font-semibold text-[var(--status-info-text)] whitespace-nowrap shrink-0">
                          Otomatis
                        </span>
                      )}
                      {a.integrity_status === 'flagged' && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[10px] font-bold text-[var(--status-danger-text)] whitespace-nowrap shrink-0">
                          Flagged (Privat)
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">{formatAttemptScope(a)}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono-num font-bold text-xs ${
                        a.status === 'abandoned' ? 'text-[var(--text-muted)]' : 'text-[var(--accent-text)]'
                      }`}
                    >
                      {a.status === 'abandoned'
                        ? 'Arsip'
                        : a.score_overall !== null && a.score_overall !== undefined
                        ? `${a.score_overall}%`
                        : 'Profil'}
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--text-muted)]">{a.points_total} pts</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono-num text-[var(--text-muted)]">
                    {(a.finished_at || a.started_at) ? new Date(a.finished_at || a.started_at).toLocaleDateString('id-ID') : '-'} | {a.answered_count}/{a.total_questions} soal
                  </span>
                  <Link
                    to={`/AsesmenProASN/hasil/${a.id}`}
                    className={`font-semibold hover:underline ${
                      a.status === 'abandoned' ? 'text-[var(--text-secondary)]' : 'text-[var(--accent-text)]'
                    }`}
                  >
                    {a.status === 'abandoned' ? 'Lihat Arsip' : 'Buka Rapor'}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Metode</th>
                  <th className="py-2.5 px-4 font-semibold">Paket / Subtes</th>
                  <th className="py-2.5 px-4 font-semibold">Tanggal</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Terjawab</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Skor</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Poin</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Rapor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {recentAttempts.map((a) => (
                  <tr key={a.id} className="interactive-row transition-colors duration-100">
                    <td className="py-2.5 px-4 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      <span>{MODE_LABELS[a.mode] || a.mode}</span>
                      {a.status === 'abandoned' && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[10px] font-bold text-[var(--text-secondary)] align-middle whitespace-nowrap shrink-0">
                          Diarsipkan
                        </span>
                      )}
                      {a.finish_reason === 'auto_expired' && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-info-soft)] border border-[var(--status-info-border)] text-[10px] font-semibold text-[var(--status-info-text)] align-middle whitespace-nowrap shrink-0">
                          Otomatis
                        </span>
                      )}
                      {a.integrity_status === 'flagged' && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[10px] font-bold text-[var(--status-danger-text)] align-middle whitespace-nowrap shrink-0">
                          Flagged (Privat)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">
                      {formatAttemptScope(a)}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono-num text-[var(--text-muted)] whitespace-nowrap">
                      {(a.finished_at || a.started_at) ? new Date(a.finished_at || a.started_at).toLocaleDateString('id-ID') : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono-num text-[var(--text-secondary)] text-right">
                      {a.answered_count}/{a.total_questions}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono-num font-bold text-right ${
                        a.status === 'abandoned' ? 'text-[var(--text-muted)]' : 'text-[var(--accent-text)]'
                      }`}
                    >
                      {a.status === 'abandoned'
                        ? 'Arsip'
                        : a.score_overall !== null && a.score_overall !== undefined
                        ? `${a.score_overall}%`
                        : 'Profil'}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-[var(--text-primary)] text-right">
                      {a.points_total}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <Link
                        to={`/AsesmenProASN/hasil/${a.id}`}
                        className={`text-xs font-semibold hover:underline ${
                          a.status === 'abandoned' ? 'text-[var(--text-secondary)]' : 'text-[var(--accent-text)]'
                        }`}
                      >
                        {a.status === 'abandoned' ? 'Lihat Arsip' : 'Buka Rapor'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showEdit &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            className="fixed inset-0 z-[70] bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div className="bg-[var(--surface-card)] rounded-t-[var(--radius-lg)] sm:rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden modal-dialog">
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] shrink-0">
                <h2 id="edit-profile-title" className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                  Edit Profil & Avatar
                </h2>
                <button type="button" onClick={() => setShowEdit(false)} className="btn btn-ghost btn-sm">
                  Tutup
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-5">
                {msg && (
                  <div className="rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent-border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-text)]">
                    {msg}
                  </div>
                )}

                <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Pilih Avatar Preset atau Unggah Foto Sendiri
                    </span>
                    <label className="btn btn-ink btn-sm cursor-pointer w-full sm:w-auto">
                      <UploadIcon className="w-4 h-4" />
                      {uploading ? 'Mengunggah ke Drive...' : 'Upload Foto (Max 2MB)'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={uploadCustomAvatar}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {PRESET_AVATARS.map((av) => {
                      const active = user.avatarType === 'preset' && user.avatarValue === av.id;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          disabled={saving}
                          onClick={() => selectPresetAvatar(av.id)}
                          title={av.label}
                          className={`p-1.5 rounded-[var(--radius-md)] border-2 transition-[border-color,background-color] duration-150 flex flex-col items-center ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-transparent hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <PresetAvatarSvg id={av.id} className="w-11 h-11" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form id="edit-profile-form" onSubmit={saveProfileInfo} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="edit-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Nama Lengkap
                      </label>
                      <input
                        id="edit-name"
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="field-input"
                      />
                    </div>
                    <Listbox
                      id="edit-jenjang"
                      label="Jenjang Target"
                      value={editJenjang}
                      options={JENJANG_OPTIONS}
                      onChange={setEditJenjang}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="edit-instansi" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Instansi
                      </label>
                      <input
                        id="edit-instansi"
                        type="text"
                        value={editInstansi}
                        onChange={(e) => setEditInstansi(e.target.value)}
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-jabatan" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Jabatan
                      </label>
                      <input
                        id="edit-jabatan"
                        type="text"
                        value={editJabatan}
                        onChange={(e) => setEditJabatan(e.target.value)}
                        className="field-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-bio" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Bio Singkat
                    </label>
                    <textarea
                      id="edit-bio"
                      rows={2}
                      maxLength={240}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      className="field-input min-h-[76px]"
                    />
                  </div>
                </form>
              </div>

              <div
                style={{ paddingBottom: 'calc(0.875rem + env(safe-area-inset-bottom, 0px))' }}
                className="px-5 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0"
              >
                <button type="button" onClick={() => setShowEdit(false)} className="btn btn-secondary btn-sm">
                  Batal
                </button>
                <button type="submit" form="edit-profile-form" disabled={saving} className="btn btn-primary btn-sm">
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
