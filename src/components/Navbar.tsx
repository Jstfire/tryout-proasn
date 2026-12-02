import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLockup } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';
import { HomeIcon, LayersIcon, TargetIcon, TrophyIcon } from './Icons';

export const Navbar: React.FC = () => {
  const loc = useLocation();

  // Guest Mode strictly excludes Profil from both Desktop Navbar & Mobile Bottom Tab Bar
  const navItems = [
    { to: '/AsesmenProASN', label: 'Beranda', Icon: HomeIcon },
    { to: '/AsesmenProASN/simulasi', label: 'Simulasi', Icon: TargetIcon },
    { to: '/AsesmenProASN/subtes', label: 'Subtes', Icon: LayersIcon },
    { to: '/AsesmenProASN/leaderboard', label: 'Peringkat', Icon: TrophyIcon },
  ];

  const isActive = (to: string) =>
    to === '/AsesmenProASN' ? loc.pathname === to : loc.pathname.startsWith(to);

  return (
    <>
      <header
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="sticky top-0 z-40 nav-elevated backdrop-blur-md border-b border-[var(--border-subtle)]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
          {/* Left: Brand Lockup */}
          <Link to="/AsesmenProASN" aria-label="Beranda ProASN Arena" className="shrink-0">
            <BrandLockup markClassName="w-7 h-7 sm:w-8 sm:h-8" />
          </Link>

          {/* Center: Tactile Pill Navigation Track (4 Guest items, NO Profil) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:inline-flex items-center gap-0.5 p-1 rounded-[var(--radius-md)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
          >
            {navItems.map((it) => {
              const active = isActive(it.to);
              const Icon = it.Icon;
              return (
                <Link
                  key={it.to}
                  to={it.to}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-[var(--radius-sm)] inline-flex items-center gap-2 text-xs lg:text-[13px] font-semibold border transition-[background-color,color,border-color,box-shadow] duration-150 ${
                    active
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--border-subtle)] shadow-[var(--shadow-sm)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'}`} />
                  <span>{it.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Guest Status + Theme Toggle + Crisp Auth Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
              Mode Guest
            </span>
            <ThemeToggle />
            <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-[var(--border-subtle)] mx-0.5" />
            <Link to="/AsesmenProASN/register" className="hidden sm:inline-flex btn btn-ghost btn-sm">
              Daftar
            </Link>
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm">
              Masuk
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Native Bottom Tab Bar (4 tabs for Guest - zero Profil menu) */}
      <nav
        aria-label="Navigasi mobile"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bar-glass backdrop-blur-md border-t border-[var(--border-subtle)]"
      >
        <div className="grid grid-cols-4 px-1">
          {navItems.map((it) => {
            const active = isActive(it.to);
            const Icon = it.Icon;
            return (
              <Link
                key={it.to}
                to={it.to}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className={`px-3.5 py-1 rounded-full transition-colors duration-150 ${
                    active ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate max-w-full leading-none">{it.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};
