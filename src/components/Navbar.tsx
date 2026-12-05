import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLockup } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';
import { InstallAppButton } from './PwaControls';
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
        <div className="max-w-7xl mx-auto px-2.5 min-[360px]:px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* Left: Brand Lockup */}
          <Link to="/AsesmenProASN" aria-label="Beranda ProASN Arena" className="min-w-0 shrink">
            <BrandLockup markClassName="w-7 h-7 sm:w-8 sm:h-8" />
          </Link>

          {/* Center: Open Underline Nav Links (4 Guest items, NO outer box, NO Profil) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-stretch h-full gap-0.5 lg:gap-2"
          >
            {navItems.map((it) => {
              const active = isActive(it.to);
              const Icon = it.Icon;
              return (
                <Link
                  key={it.to}
                  to={it.to}
                  aria-current={active ? 'page' : undefined}
                  className="relative inline-flex items-center px-0.5 lg:px-1 text-xs lg:text-[13.5px] transition-colors duration-150 group shrink-0"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3.5 py-2 rounded-[var(--radius-sm)] transition-[background-color,color] duration-150 whitespace-nowrap ${
                      active
                        ? 'text-[var(--accent-text)] font-bold bg-[var(--accent-soft)]/70'
                        : 'text-[var(--text-secondary)] font-medium group-hover:text-[var(--text-primary)] group-hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:-translate-y-[1px] ${
                        active
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    />
                    <span>{it.label}</span>
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-2 lg:inset-x-2.5 h-[2.5px] rounded-t-full bg-[var(--accent-primary)] nav-indicator-in"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Theme Toggle + Install CTA (Desktop) + Crisp Auth Actions */}
          <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />
            <InstallAppButton compact className="hidden lg:inline-flex" />
            <span aria-hidden="true" className="hidden lg:block h-5 w-px bg-[var(--border-subtle)] mx-0.5" />
            <span className="inline-flex md:hidden lg:inline-flex">
              <Link to="/AsesmenProASN/register" className="btn btn-ghost btn-sm px-2 min-[360px]:px-2.5 sm:px-3.5 min-h-[38px]">
                Daftar
              </Link>
            </span>
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm px-2 min-[360px]:px-2.5 sm:px-3.5 min-h-[38px]">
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
                className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-semibold transition-colors duration-150 active:scale-95 ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-[var(--accent-primary)] nav-indicator-in"
                  />
                )}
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
