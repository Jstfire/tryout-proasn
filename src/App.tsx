import React from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { PwaProvider } from './context/PwaContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GuestProvider } from './context/GuestContext';
import { GuestClaimModal } from './components/GuestClaimModal';
import { usePageSeo } from './lib/seo';
import { Navbar } from './components/Navbar';
import { SidebarShell } from './components/SidebarShell';
import { OfflineStatusBanner } from './components/PwaControls';
import { HubPage } from './pages/HubPage';
import { ProAsnHomePage } from './pages/ProAsnHomePage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { SimulasiHubPage } from './pages/SimulasiHubPage';
import { SimulasiPembahasanPage } from './pages/SimulasiPembahasanPage';
import { SubtesDrillPage } from './pages/SubtesDrillPage';
import { ExamArenaPage } from './pages/ExamArenaPage';
import { ResultReportPage } from './pages/ResultReportPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MyProfilePage } from './pages/MyProfilePage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { SuperadminPage } from './pages/SuperadminPage';

const ProAsnLayout: React.FC = () => {
  const loc = useLocation();
  const { user } = useAuth();
  usePageSeo(loc.pathname);
  const isExamRoute = loc.pathname.startsWith('/AsesmenProASN/exam/');

  if (isExamRoute) {
    return (
      <div className="min-h-[100dvh] bg-[var(--surface-page)]">
        <Outlet />
      </div>
    );
  }

  // Logged-in mode uses persistent Sidebar Shell (with Profil); Guest mode uses Top Navbar (without Profil)
  if (user) {
    return (
      <SidebarShell>
        <GuestClaimModal />
        <Outlet />
      </SidebarShell>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-arena-canvas pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0 overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-[var(--radius-sm)] focus:bg-[var(--surface-ink)] focus:text-[var(--text-on-ink)] focus:text-sm focus:font-semibold"
      >
        Langsung ke konten utama
      </a>
      <Navbar />
      <OfflineStatusBanner />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-page)] py-4 px-4 sm:px-6 text-xs text-[var(--text-muted)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
  );
};

export function App() {
  return (
    <ThemeProvider>
      <PwaProvider>
        <AuthProvider>
          <BrowserRouter>
            <GuestProvider>
              <Routes>
                <Route path="/" element={<HubPage />} />
                <Route path="/AsesmenProASN" element={<ProAsnLayout />}>
                  <Route index element={<ProAsnHomePage />} />
                  <Route path="login" element={<LoginPage />} />
                  <Route path="register" element={<RegisterPage />} />
                  <Route path="simulasi" element={<SimulasiHubPage />} />
                  <Route path="simulasi/:setId/pembahasan" element={<SimulasiPembahasanPage />} />
                  <Route path="subtes" element={<SubtesDrillPage />} />
                  <Route path="exam/:attemptId" element={<ExamArenaPage />} />
                  <Route path="hasil/:attemptId" element={<ResultReportPage />} />
                  <Route path="leaderboard" element={<LeaderboardPage />} />
                  <Route path="profil" element={<MyProfilePage />} />
                  <Route path="profil/:username" element={<PublicProfilePage />} />
                  <Route path="admin" element={<SuperadminPage />} />
                </Route>
                <Route path="/asesmenproasn/*" element={<Navigate to="/AsesmenProASN" replace />} />
                <Route path="*" element={<Navigate to="/AsesmenProASN" replace />} />
              </Routes>
            </GuestProvider>
          </BrowserRouter>
        </AuthProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}

export default App;
