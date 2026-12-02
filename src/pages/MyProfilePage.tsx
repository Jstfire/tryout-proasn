import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { PRESET_AVATARS, PresetAvatarSvg, UserAvatar } from '../components/PresetAvatars';
import { Listbox } from '../components/Listbox';
import {
  JpmGauge,
  NineBoxTalentMatrix,
  RiasecHexagonChart,
  TalentDnaClusterBars,
} from '../components/MyAsnCharts';
import { MyAsnDetailKompetensi } from '../components/MyAsnDetailKompetensi';
import { UploadIcon, UserIcon } from '../components/Icons';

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
  const [tab, setTab] = useState<'akumulasi' | 'simulasi' | 'flashcard'>('akumulasi');
  const [attemptId, setAttemptId] = useState<string>('');
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editInstansi, setEditInstansi] = useState('');
  const [editJabatan, setEditJabatan] = useState('');
  const [editJenjang, setEditJenjang] = useState('Ahli Pertama');
  const [editBio, setEditBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');

  const loadProfile = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab });
      if (tab === 'simulasi' && attemptId) qs.set('attemptId', attemptId);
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
  const simAttempts: any[] = profileData?.simulasiAttempts || [];
  const activeSimId = attemptId || simAttempts[0]?.id || '';
  const selectedSimAttempt = simAttempts.find((a) => a.id === activeSimId) || null;
  const activityTitle =
    tab === 'simulasi' && selectedSimAttempt
      ? `Profiling Talenta ProASN ${(selectedSimAttempt.set_id || '').toUpperCase()}`
      : tab === 'flashcard'
      ? 'Akumulasi Flash Card ProASN 2026'
      : 'Akumulasi Profiling Talenta ProASN 2026';
  const activityYear =
    tab === 'simulasi' && selectedSimAttempt?.finished_at
      ? String(new Date(selectedSimAttempt.finished_at).getFullYear())
      : '2026';
  const attemptOptions = simAttempts.map((a, idx) => ({
    value: a.id,
    label: `Attempt #${idx + 1} - ${(a.set_id || '').toUpperCase()}`,
    meta: `${a.score_overall ?? '-'}% (${new Date(a.finished_at).toLocaleDateString('id-ID')})`,
  }));

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter">
      <section className="surface-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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

          <div className="flex flex-wrap gap-2.5 shrink-0">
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

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div role="tablist" aria-label="Kategori rapor MyASN" className="segmented-track w-fit">
          {[
            { id: 'akumulasi', label: 'Akumulasi Total' },
            { id: 'simulasi', label: 'Hasil Simulasi Penuh' },
            { id: 'flashcard', label: 'Akumulasi Flash Card' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as any)}
              className="segmented-tab"
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'simulasi' && simAttempts.length > 0 && (
          <div className="w-full sm:w-80">
            <Listbox
              id="simulasi-attempt-picker"
              value={attemptId || simAttempts[0]?.id || ''}
              options={attemptOptions}
              onChange={(val) => setAttemptId(val)}
              placeholder="Pilih sesi simulasi"
            />
          </div>
        )}
      </div>

      {summary && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] overflow-hidden">
          <div className="bg-[var(--surface-card)] p-4">
            <div className="text-xs text-[var(--text-muted)]">Total Sesi Selesai</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
              {summary.totalSessions}
            </div>
          </div>
          <div className="bg-[var(--surface-card)] p-4">
            <div className="text-xs text-[var(--text-muted)]">Simulasi Penuh</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--accent-text)] mt-0.5">
              {summary.simulasiCount}x
            </div>
          </div>
          <div className="bg-[var(--surface-card)] p-4">
            <div className="text-xs text-[var(--text-muted)]">Kartu Flash Card</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
              {summary.flashcard?.totalCards ?? 0}
            </div>
          </div>
          <div className="bg-[var(--surface-card)] p-4">
            <div className="text-xs text-[var(--text-muted)]">Akurasi Flash Card</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
              {summary.flashcard?.totalCards > 0
                ? `${Math.round((summary.flashcard.totalCorrect / summary.flashcard.totalCards) * 100)}%`
                : '-'}
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <div className="surface-panel p-8 text-center text-sm font-medium text-[var(--text-muted)]">
          Menyusun profil MyASN...
        </div>
      ) : !report ? (
        <div className="surface-panel p-8 text-center space-y-3">
          <div className="font-display font-bold text-lg text-[var(--text-primary)]">
            Belum Ada Data Asesmen untuk Kategori Ini
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Selesaikan Simulasi Penuh, Flash Card, atau Drill Subtes untuk mengisi laporan MyASN Anda.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link to="/AsesmenProASN/simulasi" className="btn btn-primary btn-sm">
              Mulai Simulasi Penuh
            </Link>
            <Link to="/AsesmenProASN/subtes" className="btn btn-secondary btn-sm">
              Isi RIASEC / Talent DNA
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5 enter-panel">
          {tab === 'simulasi' && selectedSimAttempt && (
            <div className="surface-panel border-l-4 border-l-[var(--myasn-blue)] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Layanan ASN - Kompetensi ASN
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
                  {activityTitle}
                </div>
                <div className="text-xs font-mono-num text-[var(--text-muted)]">
                  {activityYear} - Selesai {new Date(selectedSimAttempt.finished_at).toLocaleString('id-ID')}
                </div>
              </div>
              <Link
                to={`/AsesmenProASN/hasil/${selectedSimAttempt.id}`}
                className="btn btn-secondary btn-sm shrink-0"
              >
                Buka Pembahasan & Rapor Sesi
              </Link>
            </div>
          )}

          {report.detail && (
            <MyAsnDetailKompetensi
              detail={report.detail}
              activityTitle={activityTitle}
              yearLabel={activityYear}
              jpmPercent={report.jpmPercent}
            />
          )}

          {report.scoreOverall !== null && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between gap-4">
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
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Pemetaan mengacu pada skema Manajemen Talenta BKN: Sumbu X Potensial (Kompetensi Mansoskul 40% + Potensi 25% dari ProASN, ditambah Kualifikasi 20% + Integritas &amp; Moralitas 15% pada Profil Talenta) dan Sumbu Y Kinerja (Utama 60% + Penguat 40%).
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 surface-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Tripatha Karier (RIASEC)</h2>
                {report.riasec && (
                  <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-mono-num font-bold">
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
        </div>
      )}

      {showEdit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          className="fixed inset-0 z-50 bg-[var(--surface-backdrop)] backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[var(--surface-card)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] shadow-[var(--shadow-modal)] max-w-2xl w-full p-6 sm:p-7 space-y-5 my-8 modal-dialog">
            <div className="flex items-center justify-between">
              <h2 id="edit-profile-title" className="font-display text-xl font-bold text-[var(--text-primary)]">
                Edit Profil & Avatar
              </h2>
              <button type="button" onClick={() => setShowEdit(false)} className="btn btn-ghost btn-sm">
                Tutup
              </button>
            </div>

            {msg && (
              <div className="rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent-border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-text)]">
                {msg}
              </div>
            )}

            <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Pilih Avatar Preset atau Unggah Foto Sendiri
                </span>
                <label className="btn btn-ink btn-sm cursor-pointer">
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

            <form onSubmit={saveProfileInfo} className="space-y-4">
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

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setShowEdit(false)} className="btn btn-secondary btn-sm">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
