import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLockup } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { OfflineReadyCard, OfflineStatusBanner } from '../components/PwaControls';
import { usePageSeo } from '../lib/seo';
import { ChevronRightIcon } from '../components/Icons';

const HUB_SECTIONS = [
  { name: '1. Potensi Kognitif', count: '270 soal', detail: 'Matriks 3x3 (6 opsi), Numerik, 150 Komparasi, Rotasi, Pola + Verbal' },
  { name: '2. Mansoskul', count: '45 soal', detail: 'Subtes I Sosial Kultural (9) + Subtes II Manajerial (36)' },
  { name: '3. Literasi Digital', count: '48 soal', detail: '4 Pilar Komdigi: Skills, Culture, Ethics, Safety (4 x 12)' },
  { name: '4. Tripatha Karier', count: '168 butir', detail: 'Aktivitas (48), Keterampilan (48), Pekerjaan (60), Estimasi (12)' },
  { name: '5. Talent DNA', count: '90 butir', detail: '45 Talenta Alami ESQ (Slider 0%-100%, 3 progres x 30)' },
];

export const HubPage: React.FC = () => {
  const loc = useLocation();
  usePageSeo(loc.pathname);
  return (
    <div className="min-h-[100dvh] bg-arena-canvas text-[var(--text-primary)] flex flex-col overflow-x-clip">
      <header
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="border-b border-[var(--border-subtle)] nav-elevated backdrop-blur-md sticky top-0 z-30"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0 shrink">
            <BrandLockup subtitle="Portal CAT ASN Gratis" markClassName="w-7 h-7 sm:w-8 sm:h-8" hideSubtitleOnMobile />
          </div>
          <nav aria-label="Navigasi hub" className="hidden lg:flex items-stretch h-full gap-1.5">
            {[
              { to: '/AsesmenProASN', label: 'Arena ProASN' },
              { to: '/AsesmenProASN/simulasi', label: 'Simulasi' },
              { to: '/AsesmenProASN/subtes', label: 'Subtes' },
              { to: '/AsesmenProASN/leaderboard', label: 'Peringkat' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="relative inline-flex items-center px-3.5 py-2 my-auto rounded-[var(--radius-sm)] text-[13.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors duration-150"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />
            <Link to="/AsesmenProASN/login" className="hidden sm:inline-flex btn btn-ghost btn-sm">
              Masuk
            </Link>
            <Link to="/AsesmenProASN" className="btn btn-primary btn-sm whitespace-nowrap px-3 sm:px-3.5">
              <span className="sm:hidden">Buka Arena</span>
              <span className="hidden sm:inline">Buka Arena ProASN</span>
            </Link>
          </div>
        </div>
      </header>

      <OfflineStatusBanner />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 page-stage-enter">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="font-display text-[var(--text-display)] font-extrabold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)]">
              Latihan CAT Asesmen ASN, terukur dan gratis.
            </h1>
            <p className="text-[var(--text-secondary)] text-base sm:text-lg leading-relaxed max-w-[58ch]">
              Portal tryout independen untuk menguji kecepatan adaptasi antar-subtes, memetakan profil kompetensi ala MyASN, dan melatih ketahanan konsentrasi sebelum asesmen resmi.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
              <Link to="/AsesmenProASN" className="btn btn-primary">
                Masuk Asesmen ProASN
                <ChevronRightIcon className="w-4 h-4" />
              </Link>
              <Link to="/AsesmenProASN/simulasi" className="btn btn-secondary">
                Lihat 5 Paket Simulasi
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs sm:text-sm">
              <div>
                <div className="text-[11px] sm:text-xs text-[var(--text-muted)]">Bank Unik</div>
                <div className="font-mono-num font-bold text-[var(--text-primary)] mt-0.5">3.105 Soal</div>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs text-[var(--text-muted)]">Timer Subtes</div>
                <div className="font-mono-num font-bold text-[var(--text-primary)] mt-0.5">16 / 152m</div>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs text-[var(--text-muted)]">Biaya Akses</div>
                <div className="font-mono-num font-bold text-[var(--accent-text)] mt-0.5">Gratis (Guest / Akun)</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Link
              to="/AsesmenProASN"
              className="group block surface-panel p-5 sm:p-6 card-lift"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                  Modul Aktif 2026
                </span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  /AsesmenProASN
                </span>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] mt-2 group-hover:text-[var(--accent-text)] transition-colors duration-150">
                Asesmen Profiling ASN (ProASN)
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                Simulasi penuh 16 subtes berantai resmi BKN 2026, Flash Card tempo adaptif sesuai Simulasi Penuh, laporan JPM & 9-Box Talenta, serta Tripatha Karier RIASEC.
              </p>

              <dl className="mt-4 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] text-xs sm:text-sm">
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)] shrink-0">Bank Soal Unik</dt>
                  <dd className="font-mono-num font-bold text-[var(--text-primary)] text-right">5 Paket x 621 Butir</dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)] shrink-0">Mode Latihan</dt>
                  <dd className="font-semibold text-[var(--text-primary)] text-right">Simulasi, Flash Card, Blitz, Drill</dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)] shrink-0">Akses Pengguna</dt>
                  <dd className="font-semibold text-[var(--text-primary)] text-right">Guest & Akun Terdaftar</dd>
                </div>
              </dl>

              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm font-semibold text-[var(--accent-text)]">
                <span>Buka Arena Latihan</span>
                <ChevronRightIcon className="w-4 h-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5" />
              </div>
            </Link>
          </div>
        </section>

        {/* Compact 5-Section Structure Strip */}
        <section className="surface-panel grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] overflow-hidden">
          {HUB_SECTIONS.map((s, idx) => (
            <div key={s.name} style={{ '--stagger-i': idx } as React.CSSProperties} className="p-4 space-y-1 interactive-row stagger-item">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--text-primary)]">{s.name}</span>
                <span className="font-mono-num font-semibold text-[var(--accent-text)] shrink-0">{s.count}</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{s.detail}</p>
            </div>
          ))}
        </section>

        <OfflineReadyCard />

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>
            Pengembangan berikutnya: Modul SKD / SKB & Uji Kompetensi - projek iseng dari{' '}
            <a
              href="https://github.com/Jstfire"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              Jstfire
            </a>
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link to="/AsesmenProASN" className="hover:text-[var(--text-primary)] hover:underline">
              Arena ProASN
            </Link>
            <Link to="/AsesmenProASN/simulasi" className="hover:text-[var(--text-primary)] hover:underline">
              Simulasi
            </Link>
            <Link to="/AsesmenProASN/subtes" className="hover:text-[var(--text-primary)] hover:underline">
              Subtes
            </Link>
            <Link to="/AsesmenProASN/leaderboard" className="hover:text-[var(--text-primary)] hover:underline">
              Peringkat
            </Link>
            <span>Gratis - bukan situs resmi BKN</span>
          </div>
        </div>
      </main>
    </div>
  );
};
