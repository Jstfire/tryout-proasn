import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, saveAttemptNonce } from '../lib/api';
import { UserAvatar } from '../components/PresetAvatars';
import { OfflineReadyCard } from '../components/PwaControls';
import { ChevronRightIcon } from '../components/Icons';

interface TopLeaderRow {
  rank: number;
  name: string;
  username: string;
  avatarType: string;
  avatarValue: string;
  instansi: string;
  score: number;
  points: number;
}

const BLUEPRINT_SEGMENTS = [
  { label: 'Potensi Kognitif', count: 270, pct: 43.5, varColor: 'var(--chart-bar-1)' },
  { label: 'Mansoskul SJT', count: 45, pct: 7.2, varColor: 'var(--chart-bar-2)' },
  { label: 'Literasi Digital', count: 48, pct: 7.7, varColor: 'var(--chart-bar-3)' },
  { label: 'Tripatha RIASEC', count: 168, pct: 27.1, varColor: 'var(--chart-bar-4)' },
  { label: 'Talent DNA', count: 90, pct: 14.5, varColor: 'var(--chart-bar-5)' },
];

export const ProAsnHomePage: React.FC = () => {
  const { user } = useAuth();
  const nav = useNavigate();
  const [leaders, setLeaders] = useState<TopLeaderRow[]>([]);
  const [weakCount, setWeakCount] = useState(0);
  const [launching, setLaunching] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    apiFetch<{ entries: TopLeaderRow[] }>('/api/leaderboard?tab=akumulasi')
      .then((res) => setLeaders(res.entries.slice(0, 5)))
      .catch(() => {});
    apiFetch<{ weakSpotCount: number }>('/api/sets')
      .then((res) => setWeakCount(res.weakSpotCount || 0))
      .catch(() => {});
  }, [user?.id]);

  const quickStart = async (
    mode: 'flashcard' | 'blitz_sprint' | 'review_salah',
    sectionOrSubtest?: string,
    questionCount?: number
  ) => {
    setErrorMsg('');
    setLaunching(mode);
    try {
      const res = await apiFetch<{ attemptId: string; sessionNonce: string }>('/api/attempts/start', {
        method: 'POST',
        body: JSON.stringify({ mode, sectionOrSubtest, questionCount }),
      });
      saveAttemptNonce(res.attemptId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${res.attemptId}`);
    } catch (e: any) {
      setErrorMsg(e.message || 'Gagal memulai sesi latihan');
    } finally {
      setLaunching(null);
    }
  };

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-7 page-stage-enter';

  return (
    <div className={containerCls}>
      {/* Band 1: Asymmetric Hero & Blueprint Readiness */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="space-y-3.5">
            <h1 className="font-display text-[var(--text-display)] font-extrabold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)]">
              Ukur kesiapan 16 subtes ProASN sebelum hari tes.
            </h1>
            <p className="text-[var(--text-secondary)] text-sm sm:text-base leading-relaxed max-w-[60ch]">
              Latih Matriks Gambar 3x3 6 pilihan, kecepatan 150 komparasi angka, studi kasus Mansoskul 3 opsi, Literasi Digital 4 pilar, Tripatha 48-48-60-12, serta slider Talent DNA dengan timer server, lalu lihat rapor ala MyASN.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
              <Link to="/AsesmenProASN/simulasi" className="btn btn-primary">
                Mulai Simulasi Penuh
                <ChevronRightIcon className="w-4 h-4" />
              </Link>
              <button
                type="button"
                disabled={launching === 'flashcard'}
                onClick={() => quickStart('flashcard', 'all', 621)}
                className="btn btn-secondary"
              >
                {launching === 'flashcard' ? 'Menyiapkan Deck...' : 'Latihan Flash Card (20 dtk/soal)'}
              </button>
            </div>
          </div>

          {/* Factual Quick Metrics Strip eliminating lower-hero blank gap */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] overflow-hidden">
            <div className="bg-[var(--surface-card)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Bank Soal Unik</div>
              <div className="text-base sm:text-lg font-mono-num font-bold text-[var(--text-primary)] mt-0.5">3.105</div>
            </div>
            <div className="bg-[var(--surface-card)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Paket Simulasi</div>
              <div className="text-base sm:text-lg font-mono-num font-bold text-[var(--text-primary)] mt-0.5">5 Paket</div>
            </div>
            <div className="bg-[var(--surface-card)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Subtes Berantai</div>
              <div className="text-base sm:text-lg font-mono-num font-bold text-[var(--accent-text)] mt-0.5">16 Subtes</div>
            </div>
            <div className="bg-[var(--surface-card)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)]">Total Durasi</div>
              <div className="text-base sm:text-lg font-mono-num font-bold text-[var(--text-primary)] mt-0.5">152 mnt</div>
            </div>
          </div>
        </div>

        {/* Readiness & Blueprint Panel */}
        <aside className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between gap-4">
          {user ? (
            <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  avatarType={user.avatarType}
                  avatarValue={user.avatarValue}
                  name={user.name}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--text-primary)] truncate">{user.name}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    @{user.username} - {user.jenjangTarget}
                  </div>
                </div>
              </div>
              <Link to="/AsesmenProASN/profil" className="text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0">
                Rapor Saya
              </Link>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[var(--text-primary)]">Sesi Mode Guest</div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Hasil keluar di akhir sesi. Daftar gratis tanpa verifikasi email untuk menyimpan riwayat MyASN.
                </p>
              </div>
              <Link to="/AsesmenProASN/register" className="btn btn-secondary btn-sm shrink-0">
                Daftar
              </Link>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Komposisi 1 Paket Simulasi</span>
              <span className="text-xs font-mono-num font-bold text-[var(--text-primary)]">621 Butir / 152 Menit</span>
            </div>

            <div className="h-3 w-full rounded-[var(--radius-xs)] overflow-hidden flex gap-0.5 bg-[var(--surface-subtle)]" aria-hidden="true">
              {BLUEPRINT_SEGMENTS.map((seg, segIdx) => (
                <div
                  key={seg.label}
                  style={{
                    width: `${seg.pct}%`,
                    backgroundColor: seg.varColor,
                    animationDelay: `${segIdx * 70}ms`,
                  }}
                  className="h-full bar-grow-x"
                  title={`${seg.label}: ${seg.count} soal`}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1">
              {BLUEPRINT_SEGMENTS.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] truncate">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: seg.varColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--text-primary)] shrink-0">{seg.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Paket A - E terkalibrasi BKN</span>
            <Link to="/AsesmenProASN/simulasi/set_1/pembahasan" className="font-semibold text-[var(--accent-text)] hover:underline">
              Pelajari Pembahasan
            </Link>
          </div>
        </aside>
      </section>

      {errorMsg && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      <OfflineReadyCard />

      {/* Band 2: Mode Latihan */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <h2 className="font-display text-[var(--text-h2)] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Metode Latihan
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Pilih simulasi penuh berwaktu ketat atau latihan cepat sesuai waktu luang.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 surface-panel border-t-2 border-t-[var(--accent-primary)] p-5 flex flex-col justify-between gap-4 card-lift">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[var(--accent-text)]">Simulasi Utama</span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">5 Paket A - E</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                Simulasi Penuh ProASN (621 Butir)
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                152 menit terbagi ke 15 subtes CAT BKN (531 soal) + modul slider Talent DNA (90 pernyataan) dengan timer server independen dan urutan soal acak. Pembahasan keluar setelah selesai, atau buka Pembahasan Langsung.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <Link to="/AsesmenProASN/simulasi" className="btn btn-primary btn-sm">
                Pilih Paket Simulasi
                <ChevronRightIcon className="w-4 h-4" />
              </Link>
              <Link to="/AsesmenProASN/simulasi/set_1/pembahasan" className="btn btn-secondary btn-sm">
                Pembahasan Paket A
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 surface-panel border-t-2 border-t-[var(--game-gold)] p-5 flex flex-col justify-between gap-4 card-lift">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[var(--status-warning-text)]">Tempo 20 Detik</span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">621 butir / 16 subtes berurutan</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                Flash Card Kilat
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Sama seperti Simulasi Penuh (16 subtes berurutan termasuk Tripatha &amp; Talent DNA) dengan soal acak unik dari seluruh 5 paket (3.105 soal) tanpa pengulangan dalam satu sesi, jeda aman untuk pindah aplikasi setelah menjawab, dan bisa diakhiri kapan saja.
              </p>
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                disabled={launching === 'flashcard'}
                onClick={() => quickStart('flashcard', 'all', 621)}
                className="btn btn-ink btn-sm w-full"
              >
                {launching === 'flashcard' ? 'Menyiapkan Deck...' : 'Mulai Flash Card Sekarang'}
              </button>
            </div>
          </div>
        </div>

        <div className="surface-panel divide-y divide-[var(--border-subtle)] overflow-hidden">
          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">Blitz Sprint Adaptasi Subtes</h3>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">25 soal / ~11 menit</span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Latihan kilat 5 Matriks 3x3 (A-F), 5 Komparasi Angka, 5 Numerik Dasar, 5 Mansoskul SJT, dan 5 Literasi Digital berurutan.
              </p>
            </div>
            <button
              type="button"
              disabled={launching === 'blitz_sprint'}
              onClick={() => quickStart('blitz_sprint')}
              className="btn btn-secondary btn-sm w-full sm:w-auto shrink-0"
            >
              {launching === 'blitz_sprint' ? 'Memulai...' : 'Mulai Blitz Sprint'}
            </button>
          </div>

          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">Drill Subtes, Tripatha RIASEC & Talent DNA</h3>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">16 subtes + 2 instrumen</span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Latih subtes spesifik atau lengkapi Tripatha Karier (168 butir) dan Talent DNA (90 butir) secara mandiri.
              </p>
            </div>
            <Link to="/AsesmenProASN/subtes" className="btn btn-secondary btn-sm w-full sm:w-auto shrink-0">
              Pilih Subtes
            </Link>
          </div>

          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">Mastery Bank Soal Salah</h3>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {user ? `${weakCount} soal tersimpan` : 'Khusus akun login'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Ulangi khusus soal yang sebelumnya salah dijawab atau ditandai bookmark.
              </p>
            </div>
            {user ? (
              <button
                type="button"
                disabled={launching === 'review_salah' || weakCount === 0}
                onClick={() => quickStart('review_salah')}
                className="btn btn-secondary btn-sm w-full sm:w-auto shrink-0"
              >
                {weakCount === 0 ? 'Belum Ada Soal Salah' : `Review ${weakCount} Soal`}
              </button>
            ) : (
              <Link to="/AsesmenProASN/login" className="btn btn-secondary btn-sm w-full sm:w-auto shrink-0">
                Masuk untuk Akses
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Band 3: Leaderboard Preview + Rules */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[var(--border-subtle)]">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[var(--text-h2)] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Peringkat Akumulasi Teratas
            </h2>
            <Link to="/AsesmenProASN/leaderboard" className="text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:underline">
              Lihat semua
            </Link>
          </div>

          <div className="surface-panel overflow-hidden">
            {leaders.length === 0 ? (
              <div className="p-6 text-center space-y-1.5">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Belum ada skor peringkat tercatat</div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Selesaikan Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, atau Review Salah dengan akun login untuk masuk peringkat pertama.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {leaders.map((l) => (
                  <Link
                    key={l.username}
                    to={`/AsesmenProASN/profil/${l.username}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 interactive-row transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-xs font-mono-num font-bold text-[var(--text-muted)] shrink-0">
                        #{l.rank}
                      </span>
                      <UserAvatar avatarType={l.avatarType} avatarValue={l.avatarValue} name={l.name} sizeClass="w-8 h-8" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{l.name}</div>
                        <div className="text-xs text-[var(--text-muted)] truncate">{l.instansi || `@${l.username}`}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono-num font-bold text-[var(--text-primary)]">{l.score}%</div>
                      <div className="text-xs font-mono-num text-[var(--text-muted)]">{l.points} pts</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-[var(--text-h2)] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Skoring & Privasi Data
          </h2>
          <dl className="surface-panel p-4 sm:p-5 divide-y divide-[var(--border-subtle)] text-xs sm:text-sm">
            <div className="pb-3">
              <dt className="font-semibold text-[var(--text-primary)]">Subtes Bernilai vs Profil</dt>
              <dd className="text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Leaderboard hanya dihitung dari Potensi, Mansoskul, dan Literasi Digital. RIASEC & Talent DNA bersifat profil non-skor.
              </dd>
            </div>
            <div className="py-3">
              <dt className="font-semibold text-[var(--text-primary)]">Privasi Antar-Pengguna</dt>
              <dd className="text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Profil publik hanya menampilkan identitas dan hasil Tripatha Karier RIASEC. Skor detail JPM & 9-Box tetap privat.
              </dd>
            </div>
            <div className="pt-3">
              <dt className="font-semibold text-[var(--text-primary)]">Integritas Timer Server</dt>
              <dd className="text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Batas waktu dihitung di server, kunci jawaban tersembunyi saat sesi aktif, dan opsi diacak per attempt.
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Band 4: Factual FAQ matching FAQPage JSON-LD */}
      <section className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[var(--text-h2)] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Pertanyaan Umum Tryout ProASN 2026
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Portal latihan independen (bukan situs resmi BKN)
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              q: 'Apakah Tryout ProASN di tryout.buseldata.com gratis dan bisa tanpa akun?',
              a: 'Ya, gratis sepenuhnya (Rp 0) dan mendukung Mode Guest tanpa pendaftaran maupun akun terdaftar (tanpa verifikasi email) serta Login Google.',
            },
            {
              q: 'Apa perbedaan platform ini dengan portal resmi MyASN BKN?',
              a: 'Portal ini adalah situs latihan independen (projek iseng dari Jstfire) untuk persiapan Asesmen Profiling ASN (ProASN) 2026, bukan situs resmi Badan Kepegawaian Negara (BKN).',
            },
            {
              q: 'Bagaimana struktur Simulasi Penuh ProASN 2026 di aplikasi ini?',
              a: 'Tersedia 5 paket unik (Paket A sampai E) mengikuti struktur proasn.bkn.go.id: 531 soal CAT BKN dalam 15 subtes (Potensi 270 soal/56 mnt, Mansoskul 9+36 soal/39 mnt, Literasi Digital 4x12 soal/24 mnt, Tripatha 48-48-60-12/18 mnt) ditambah 90 pernyataan slider Talent DNA (15 mnt) menjadi 621 butir dalam 152 menit (~2,5 jam, koridor SE Kepala BKN No. 6/2026 maks 180 mnt).',
            },
            {
              q: 'Apa keunggulan mode Flash Card Kilat 20 detik per soal?',
              a: 'Peserta tidak harus meluangkan waktu 152 menit penuh; seluruh 16 subtes (621 butir mencakup Potensi, Mansoskul, Literasi Digital, Tripatha RIASEC, dan Talent DNA) tampil berurutan satu soal per satu dengan soal diacak unik dari seluruh 5 paket (3.105 soal) tanpa pengulangan dalam satu sesi, batas 20 detik per soal, pembahasan instan, boleh berpindah aplikasi setelah soal terjawab, serta dapat diakhiri kapan saja.',
            },
            {
              q: 'Bagaimana format rapor profil ala MyASN yang ditampilkan setelah selesai?',
              a: 'Rapor mencakup tampilan Detail Kompetensi (Manajerial dan Sosiokultural skala 1-4 beserta Nilai Kuantitatif dan Riwayat SIMTA 4 desimal, Literasi Digital skala 1-5), Job-Person Match (JPM), Pemetaan 9 Kotak Talenta, Psikogram Potensi, Tripatha Karier RIASEC, serta Talent DNA.',
            },
          ].map((faq, faqIdx) => (
            <div key={faq.q} style={{ '--stagger-i': faqIdx } as React.CSSProperties} className="surface-panel p-4 space-y-1.5 card-lift stagger-item">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">{faq.q}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
