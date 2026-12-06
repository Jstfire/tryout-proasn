import React from 'react';
import { Link } from 'react-router-dom';
import { usePwa } from '../context/PwaContext';
import { DownloadIcon, RefreshCwIcon, ShieldCheckIcon, WifiOffIcon } from './Icons';

export const InstallAppButton: React.FC<{
  compact?: boolean;
  collapsed?: boolean;
  className?: string;
}> = ({ compact = false, collapsed = false, className = '' }) => {
  const { isStandalone, canInstall, isIosInstallable, triggerInstall } = usePwa();
  if (isStandalone || (!canInstall && !isIosInstallable)) return null;

  return (
    <button
      type="button"
      onClick={() => void triggerInstall()}
      title={collapsed ? 'Instal Aplikasi ProASN' : undefined}
      aria-label="Instal Aplikasi ProASN"
      className={`btn btn-secondary btn-sm whitespace-nowrap ${className}`}
    >
      <DownloadIcon className="w-4 h-4 shrink-0" />
      {!collapsed && <span>{compact ? 'Instal' : 'Instal Aplikasi'}</span>}
    </button>
  );
};

export const OfflineStatusBanner: React.FC = () => {
  const {
    isOnline,
    offlineMeta,
    pendingSyncCount,
    syncingResults,
    lastSyncedCount,
    lastSyncedGuestCount,
    syncNeedsLogin,
    syncResultsError,
    syncPendingResults,
  } = usePwa();

  if (!isOnline) {
    return (
      <div
        role="status"
        className="border-b border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] px-4 py-2 text-xs font-medium"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <WifiOffIcon className="w-4 h-4 shrink-0" />
            <span>
              {offlineMeta.ready
                ? `Mode Offline Aktif - ${offlineMeta.totalQuestions.toLocaleString('id-ID')} soal tersimpan siap dimainkan.`
                : 'Mode Offline Aktif - bank soal belum terunduh di perangkat ini.'}
              {pendingSyncCount > 0 &&
                ` (${pendingSyncCount} hasil latihan menunggu koneksi untuk diunggah otomatis.)`}
            </span>
          </span>
        </div>
      </div>
    );
  }

  if (!syncingResults && pendingSyncCount === 0 && lastSyncedCount === 0 && lastSyncedGuestCount === 0 && !syncResultsError) {
    return null;
  }

  const isDoneUserState = !syncingResults && pendingSyncCount === 0 && lastSyncedCount > 0;
  const isDoneGuestState = !syncingResults && pendingSyncCount === 0 && lastSyncedCount === 0 && lastSyncedGuestCount > 0;
  const isDoneState = isDoneUserState || isDoneGuestState;
  return (
    <div
      role="status"
      className={
        isDoneState && !syncResultsError
          ? 'border-b border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium'
          : 'border-b border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] px-4 py-2 text-xs font-medium'
      }
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <RefreshCwIcon className={`w-3.5 h-3.5 shrink-0 ${syncingResults ? 'animate-spin' : ''}`} />
          <span>
            {syncingResults
              ? `Mengunggah ${pendingSyncCount || ''} hasil latihan offline ke server...`
              : pendingSyncCount > 0 && syncNeedsLogin
              ? `${pendingSyncCount} hasil latihan offline siap diunggah. Login untuk masuk Profil & Leaderboard.`
              : pendingSyncCount > 0 && syncResultsError
              ? `Sinkronisasi tertunda: ${syncResultsError}`
              : pendingSyncCount > 0
              ? `${pendingSyncCount} hasil latihan offline menunggu sinkronisasi otomatis.`
              : isDoneUserState
              ? `${lastSyncedCount} hasil latihan offline berhasil diunggah otomatis ke Profil & Leaderboard.`
              : `${lastSyncedGuestCount} hasil latihan Guest offline berhasil disimpan ke server. Login untuk memindahkan ke Profil & Leaderboard Akun.`}
          </span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {pendingSyncCount > 0 && syncNeedsLogin ? (
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm">
              Login & Unggah
            </Link>
          ) : pendingSyncCount > 0 && !syncingResults ? (
            <button type="button" onClick={() => void syncPendingResults()} className="btn btn-secondary btn-sm">
              {syncResultsError ? 'Coba Lagi' : 'Unggah Sekarang'}
            </button>
          ) : isDoneGuestState ? (
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm">
              Login & Simpan ke Akun
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export const OfflineReadyCard: React.FC = () => {
  const {
    isOnline,
    isStandalone,
    canInstall,
    isIosInstallable,
    offlineMeta,
    syncingBank,
    syncError,
    syncOfflineBank,
    pendingSyncCount,
    syncingResults,
    lastSyncedCount,
    lastSyncedGuestCount,
    syncNeedsLogin,
    syncResultsError,
    syncPendingResults,
  } = usePwa();

  return (
    <section
      aria-label="Status mode offline dan instalasi aplikasi"
      className="surface-panel p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                {offlineMeta.ready
                  ? `Siap Offline: ${offlineMeta.totalQuestions.toLocaleString('id-ID')} Soal`
                  : syncingBank
                  ? 'Menyiapkan Bank Soal Offline...'
                  : 'Mode Offline Belum Tersimpan'}
              </span>
              {isStandalone && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] text-[11px] font-semibold whitespace-nowrap shrink-0">
                  Terinstal
                </span>
              )}
              {!isOnline && (
                <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] text-[11px] font-semibold whitespace-nowrap shrink-0">
                  Offline
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {offlineMeta.ready
                ? 'Seluruh 5 paket simulasi (16 subtes), Flash Card, Blitz Sprint, Pembahasan, dan Rapor 4-Tab MyASN dapat dijalankan tanpa koneksi internet.'
                : 'Simpan seluruh 3.105 soal ke perangkat agar tetap bisa latihan kapan saja tanpa internet.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0">
          {(canInstall || isIosInstallable) && !isStandalone && <InstallAppButton />}
          {isOnline && (
            <button
              type="button"
              disabled={syncingBank}
              onClick={() => void syncOfflineBank(true)}
              className="btn btn-primary btn-sm whitespace-nowrap"
            >
              <RefreshCwIcon className={`w-4 h-4 ${syncingBank ? 'animate-spin' : ''}`} />
              <span>
                {syncingBank
                  ? 'Mengunduh...'
                  : offlineMeta.ready
                  ? 'Perbarui Data'
                  : 'Unduh Offline'}
              </span>
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-3 py-2 text-xs font-medium"
        >
          {syncError}
        </div>
      )}

      {(pendingSyncCount > 0 || syncingResults || syncResultsError || lastSyncedCount > 0 || lastSyncedGuestCount > 0) && (
        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-[var(--text-primary)]">
              {syncingResults
                ? 'Sedang mengunggah hasil latihan offline ke server...'
                : pendingSyncCount > 0
                ? `${pendingSyncCount} hasil latihan offline belum tersinkronisasi`
                : lastSyncedCount > 0
                ? `${lastSyncedCount} hasil latihan offline berhasil diunggah otomatis`
                : `${lastSyncedGuestCount} hasil latihan Guest offline tersimpan ke database server`}
            </div>
            <div className="text-[var(--text-secondary)]">
              {syncResultsError
                ? syncResultsError
                : pendingSyncCount > 0 && syncNeedsLogin
                ? 'Login terlebih dahulu agar skor, XP, dan rapor offline otomatis masuk ke akun & Leaderboard.'
                : pendingSyncCount > 0 && !isOnline
                ? 'Akan terunggah otomatis begitu perangkat kembali terhubung ke internet.'
                : pendingSyncCount > 0
                ? 'Klik Unggah Hasil jika ingin memaksa sinkronisasi sekarang.'
                : lastSyncedCount > 0
                ? 'Rapor, XP, dan Leaderboard Anda sudah diperbarui.'
                : 'Hasil Guest sudah masuk Leaderboard Guest. Login untuk memindahkan ke akun Anda.'}
            </div>
          </div>
          {isOnline && pendingSyncCount > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              {syncNeedsLogin ? (
                <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm whitespace-nowrap">
                  Login & Unggah
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={syncingResults}
                  onClick={() => void syncPendingResults()}
                  className="btn btn-secondary btn-sm whitespace-nowrap"
                >
                  <RefreshCwIcon className={`w-3.5 h-3.5 ${syncingResults ? 'animate-spin' : ''}`} />
                  <span>Unggah Hasil ({pendingSyncCount})</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
