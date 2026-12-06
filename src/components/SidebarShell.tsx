import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BrandLockup } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';
import { UserAvatar } from './PresetAvatars';
import { InstallAppButton, OfflineStatusBanner } from './PwaControls';
import {
  ExternalLinkIcon,
  HomeIcon,
  LayersIcon,
  LogOutIcon,
  PanelLeftIcon,
  ShieldCheckIcon,
  TargetIcon,
  TrophyIcon,
  UserIcon,
} from './Icons';

interface SidebarShellProps {
  children: React.ReactNode;
}

export const SidebarShell: React.FC<SidebarShellProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('proasn_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [isTabletViewport, setIsTabletViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 768 && window.innerWidth < 1024;
  });
  const [tabletExpanded, setTabletExpanded] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const sync = () => {
      setIsTabletViewport(mq.matches);
      if (!mq.matches) setTabletExpanded(false);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (!user) return <>{children}</>;

  const isSuperadminUser = user.role === 'superadmin';
  const collapsed = isTabletViewport ? !tabletExpanded : desktopCollapsed;

  const toggleCollapse = () => {
    if (isTabletViewport) {
      setTabletExpanded((prev) => !prev);
      return;
    }
    setDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('proasn_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const arenaItems = [
    { to: '/AsesmenProASN', label: 'Beranda', Icon: HomeIcon, exact: true },
    { to: '/AsesmenProASN/simulasi', label: 'Simulasi Penuh', Icon: TargetIcon, exact: false },
    { to: '/AsesmenProASN/subtes', label: 'Subtes & Instrumen', Icon: LayersIcon, exact: false },
    { to: '/AsesmenProASN/leaderboard', label: 'Papan Peringkat', Icon: TrophyIcon, exact: false },
  ];

  const accountItems = [
    { to: '/AsesmenProASN/profil', label: 'Profil MyASN', Icon: UserIcon, exact: true },
    { to: `/AsesmenProASN/profil/${user.username}`, label: 'Profil Publik', Icon: ExternalLinkIcon, exact: true },
  ];

  const mobileTabs = [
    { to: '/AsesmenProASN', label: 'Beranda', Icon: HomeIcon, exact: true },
    { to: '/AsesmenProASN/simulasi', label: 'Simulasi', Icon: TargetIcon, exact: false },
    { to: '/AsesmenProASN/subtes', label: 'Subtes', Icon: LayersIcon, exact: false },
    { to: '/AsesmenProASN/leaderboard', label: 'Peringkat', Icon: TrophyIcon, exact: false },
    { to: '/AsesmenProASN/profil', label: 'Profil', Icon: UserIcon, exact: false },
  ];

  const isActive = (to: string, exact: boolean) =>
    exact ? loc.pathname === to : loc.pathname.startsWith(to);

  const pageTitle = (() => {
    if (loc.pathname.startsWith('/AsesmenProASN/admin')) return 'Panel Superadmin';
    if (loc.pathname.startsWith('/AsesmenProASN/simulasi')) return 'Simulasi Penuh ProASN';
    if (loc.pathname.startsWith('/AsesmenProASN/subtes')) return 'Drill Subtes & Profil Karier';
    if (loc.pathname.startsWith('/AsesmenProASN/leaderboard')) return 'Papan Peringkat Nasional';
    if (loc.pathname.startsWith('/AsesmenProASN/profil/')) return 'Profil Publik Peserta';
    if (loc.pathname.startsWith('/AsesmenProASN/profil')) return 'Rapor & Profil MyASN';
    if (loc.pathname.startsWith('/AsesmenProASN/hasil')) return 'Laporan Hasil Asesmen';
    return 'Dashboard ProASN Arena';
  })();

  return (
    <div className="min-h-[100dvh] flex bg-[var(--surface-page)] text-[var(--text-primary)]">
      {/* Desktop Flush Sticky Sidebar */}
      <aside
        aria-label="Sidebar navigasi akun"
        className={`hidden md:flex flex-col justify-between shrink-0 sticky top-0 h-[100dvh] bg-[var(--surface-sidebar)] border-r border-[var(--border-subtle)] shadow-[2px_0_18px_-6px_rgba(15,23,42,0.08)] transition-[width] duration-200 ease-[var(--ease-out)] ${
          collapsed ? 'w-[70px]' : 'w-[240px]'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Sidebar Brand Header */}
          <div className={`h-14 px-3.5 border-b border-[var(--border-subtle)] flex items-center ${collapsed ? 'justify-center gap-1' : 'justify-between'}`}>
            <Link to="/AsesmenProASN" aria-label="Beranda ProASN Arena" className="min-w-0">
              <BrandLockup compact={collapsed} markClassName="w-7 h-7" />
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapse}
                aria-expanded={!collapsed}
                aria-label="Ciutkan sidebar"
                title="Ciutkan sidebar"
                className="w-8 h-8 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center transition-colors duration-150"
              >
                <PanelLeftIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="px-2.5 pt-2.5 flex justify-center">
              <button
                type="button"
                onClick={toggleCollapse}
                aria-expanded={false}
                aria-label="Perluas sidebar"
                title="Perluas sidebar"
                className="w-10 h-9 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center transition-colors duration-150"
              >
                <PanelLeftIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Grouped Destinations */}
          <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
            <div className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Arena
                </div>
              )}
              {arenaItems.map((it) => {
                const active = isActive(it.to, it.exact);
                const Icon = it.Icon;
                return (
                  <Link
                    key={it.to}
                    to={it.to}
                    title={collapsed ? it.label : undefined}
                    aria-label={it.label}
                    aria-current={active ? 'page' : undefined}
                    className={`relative min-h-[42px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-sm transition-colors duration-150 ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold ring-1 ring-inset ring-[var(--accent-border)]/70'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{it.label}</span>}
                  </Link>
                );
              })}
            </div>

            <div className="space-y-1 pt-3 border-t border-[var(--border-subtle)]">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Akun & Rapor
                </div>
              )}
              {accountItems.map((it) => {
                const active = isActive(it.to, it.exact);
                const Icon = it.Icon;
                return (
                  <Link
                    key={it.to}
                    to={it.to}
                    title={collapsed ? it.label : undefined}
                    aria-label={it.label}
                    aria-current={active ? 'page' : undefined}
                    className={`relative min-h-[42px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-sm transition-colors duration-150 ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold ring-1 ring-inset ring-[var(--accent-border)]/70'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{it.label}</span>}
                  </Link>
                );
              })}
            </div>

            {isSuperadminUser && (
              <div className="space-y-1 pt-3 border-t border-[var(--border-subtle)]">
                {!collapsed && (
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                    Superadmin
                  </div>
                )}
                {(() => {
                  const active = isActive('/AsesmenProASN/admin', false);
                  return (
                    <Link
                      to="/AsesmenProASN/admin"
                      title={collapsed ? 'Panel Superadmin' : undefined}
                      aria-label="Panel Superadmin"
                      aria-current={active ? 'page' : undefined}
                      className={`relative min-h-[42px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-sm transition-colors duration-150 ${
                        collapsed ? 'justify-center' : ''
                      } ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold ring-1 ring-inset ring-[var(--accent-border)]/70'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium'
                      }`}
                    >
                      <ShieldCheckIcon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">Panel Superadmin</span>}
                    </Link>
                  );
                })()}
              </div>
            )}
          </nav>
        </div>

        {/* Sidebar Bottom Utility & Account Footer */}
        <div className="border-t border-[var(--border-subtle)] p-2.5 space-y-2">
          <div className={collapsed ? 'flex justify-center' : ''}>
            <ThemeToggle showLabel={!collapsed} />
          </div>

          <div className={collapsed ? 'flex justify-center' : ''}>
            <InstallAppButton collapsed={collapsed} className={collapsed ? '' : 'w-full'} />
          </div>

          <Link
            to="/AsesmenProASN/profil"
            title={collapsed ? `${user.name} (${user.xp} XP)` : undefined}
            className={`min-h-[44px] px-2 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center gap-2.5 interactive-row transition-colors duration-150 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <UserAvatar
              avatarType={user.avatarType}
              avatarValue={user.avatarValue}
              name={user.name}
              sizeClass="w-7 h-7"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{user.name}</span>
                  {isSuperadminUser && (
                    <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] text-[9px] font-bold uppercase shrink-0">
                      SA
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                  {user.xp} XP
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => logout()}
            title={collapsed ? 'Keluar Akun' : undefined}
            aria-label="Keluar Akun"
            className={`min-h-[40px] w-full px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--status-danger-text)] hover:bg-[var(--status-danger-soft)] transition-colors duration-150 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <LogOutIcon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-[100dvh] bg-arena-canvas pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0">
        {/* Mobile Compact Top Header */}
        <header
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          className="md:hidden sticky top-0 z-40 nav-elevated backdrop-blur-md border-b border-[var(--border-subtle)]"
        >
          <div className="h-14 px-3 sm:px-4 flex items-center justify-between gap-2">
            <Link to="/AsesmenProASN" aria-label="Beranda ProASN Arena" className="min-w-0 shrink">
              <BrandLockup markClassName="w-7 h-7" />
            </Link>
            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle />
              {isSuperadminUser && (
                <Link
                  to="/AsesmenProASN/admin"
                  className={`h-10 px-2 rounded-[var(--radius-sm)] border flex items-center justify-center gap-1 text-[11px] font-bold transition-colors duration-150 ${
                    isActive('/AsesmenProASN/admin', false)
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                  aria-label="Panel Superadmin"
                  title="Panel Superadmin"
                >
                  <ShieldCheckIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[400px]:inline">Admin</span>
                </Link>
              )}
              <Link
                to="/AsesmenProASN/profil"
                className="w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-center hover:bg-[var(--surface-subtle)] transition-colors duration-150"
                aria-label="Buka profil MyASN"
              >
                <UserAvatar
                  avatarType={user.avatarType}
                  avatarValue={user.avatarValue}
                  name={user.name}
                  sizeClass="w-7 h-7"
                />
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                aria-label="Keluar"
                className="w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--status-danger-text)] hover:bg-[var(--status-danger-soft)] flex items-center justify-center transition-colors duration-150"
              >
                <LogOutIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Compact Context Strip */}
        <div className="hidden md:flex h-12 px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/90 backdrop-blur-xs items-center justify-between gap-4 shrink-0">
          <div className="text-xs font-semibold text-[var(--text-secondary)] truncate">{pageTitle}</div>
          <div className="flex items-center gap-3 text-xs font-mono-num text-[var(--text-muted)] shrink-0">
            {isSuperadminUser && (
              <Link
                to="/AsesmenProASN/admin"
                className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-sans text-[11px] font-bold hover:opacity-90"
              >
                Superadmin
              </Link>
            )}
            <span>Target: <strong className="text-[var(--text-primary)]">{user.jenjangTarget}</strong></span>
            <span>|</span>
            <span><strong className="text-[var(--accent-text)]">{user.xp} XP</strong></span>
            <span>|</span>
            <span>Streak <strong className="text-[var(--text-primary)]">{user.streakBest}x</strong></span>
          </div>
        </div>

        <OfflineStatusBanner />

        <main id="main-content" className="flex-1">
          {children}
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-page)] py-4 px-4 sm:px-6 text-xs text-[var(--text-muted)]">
          <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Tryout Asesmen ProASN 2026 - projek iseng dari{' '}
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
              <Link to="/AsesmenProASN/simulasi" className="hover:text-[var(--text-primary)] hover:underline">
                Simulasi
              </Link>
              <Link to="/AsesmenProASN/subtes" className="hover:text-[var(--text-primary)] hover:underline">
                Subtes
              </Link>
              <Link to="/AsesmenProASN/leaderboard" className="hover:text-[var(--text-primary)] hover:underline">
                Peringkat
              </Link>
              <span>Portal latihan independen (bukan situs resmi BKN)</span>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile 5-Tab Bottom Bar (Logged-in mode keeps Profil tab) */}
      <nav
        aria-label="Navigasi mobile"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bar-glass backdrop-blur-md border-t border-[var(--border-subtle)]"
      >
        <div className="grid grid-cols-5 px-1">
          {mobileTabs.map((it) => {
            const active = isActive(it.to, it.exact);
            const Icon = it.Icon;
            return (
              <Link
                key={it.to}
                to={it.to}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-[11px] font-semibold transition-colors duration-150 active:scale-95 ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className={`px-2.5 py-1 rounded-full transition-colors duration-150 ${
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
    </div>
  );
};
