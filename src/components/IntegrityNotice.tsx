import React, { useState } from 'react';
import type { IntegrityEventItem } from '../lib/types';
import { AlertTriangleIcon, ShieldCheckIcon } from './Icons';

export function describeIntegrityEvent(eventType: string): { label: string; reason: string } {
  switch (eventType) {
    case 'tab_switch':
      return {
        label: 'Berpindah Tab / Aplikasi',
        reason: 'Meninggalkan layar ujian (tab disembunyikan atau beralih ke aplikasi lain saat timer subtes berjalan).',
      };
    case 'window_blur':
      return {
        label: 'Jendela Ujian Kehilangan Fokus',
        reason: 'Fokus layar keluar dari jendela ujian (membuka jendela lain, notifikasi/pop-up, atau split-screen).',
      };
    case 'copy_attempt':
      return {
        label: 'Percobaan Menyalin Soal',
        reason: 'Terdeteksi perintah salin/potong (Copy/Cut) pada teks soal yang diblokir selama ujian.',
      };
    case 'devtools_shortcut':
      return {
        label: 'Pintasan Inspeksi / DevTools',
        reason: 'Terdeteksi tombol pintasan inspeksi halaman atau lihat kode sumber (F12 / Ctrl+Shift+I / Ctrl+U).',
      };
    case 'fullscreen_exit':
      return {
        label: 'Keluar Mode Layar Penuh',
        reason: 'Terdeteksi keluar dari tampilan layar penuh saat ujian aktif.',
      };
    default:
      return {
        label: 'Aktivitas Pelanggaran Integritas',
        reason: 'Sistem mendeteksi aktivitas di luar ketentuan pengerjaan Simulasi Penuh.',
      };
  }
}

export function summarizeViolationReasons(events: IntegrityEventItem[]): string {
  if (!events || events.length === 0) return '';
  const counts = new Map<string, number>();
  for (const ev of events) {
    const { label } = describeIntegrityEvent(ev.eventType);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, cnt]) => `${cnt}x ${label}`)
    .join(', ');
}

function formatEventTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  try {
    return new Date(ts).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export interface IntegrityFlagNoticeProps {
  integrityStatus: string;
  violationCount: number;
  events?: IntegrityEventItem[];
  isGuest?: boolean;
  compact?: boolean;
  defaultExpanded?: boolean;
  titleId?: string;
}

export const IntegrityFlagNotice: React.FC<IntegrityFlagNoticeProps> = ({
  integrityStatus,
  violationCount,
  events = [],
  isGuest = false,
  compact = false,
  defaultExpanded = false,
  titleId,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (integrityStatus !== 'flagged') return null;

  const effectiveCount = Math.max(violationCount || 0, events.length);
  const summaryText = summarizeViolationReasons(events);
  const showList = !compact || expanded;

  return (
    <div
      role="alert"
      className="rounded-[var(--radius-md)] border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] p-3.5 sm:p-4 space-y-3 text-xs sm:text-sm text-[var(--text-primary)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <AlertTriangleIcon className="w-5 h-5 text-[var(--status-danger-text)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <h3
              id={titleId}
              className="font-display text-sm sm:text-base font-extrabold text-[var(--status-danger-text)] leading-snug"
            >
              Peringatan Integritas: Terdeteksi Dugaan Kecurangan (Flagged)
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Alasan terdeteksi: mencapai batas &gt;= 3 pelanggaran saat subtes aktif berjalan
              {summaryText ? ` (${summaryText})` : ''}.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger)] text-white text-[11px] font-mono-num font-bold whitespace-nowrap shrink-0">
          {effectiveCount} pelanggaran
        </span>
      </div>

      <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <div className="flex items-start gap-2">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--status-danger-text)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              <span className="font-bold text-[var(--status-danger-text)]">Tidak Masuk Papan Peringkat:</span>{' '}
              Hasil sesi ini tidak akan ditampilkan di Papan Peringkat (Leaderboard) publik dan tidak menambahkan XP.
            </p>
            <p>
              <span className="font-bold text-[var(--text-primary)]">Tetap Muncul di Profil Diri (Privat):</span>{' '}
              Skor akhir, Rapor MyASN, dan Pembahasan Soal tetap tersimpan dan muncul di{' '}
              <span className="font-semibold text-[var(--text-primary)]">Profil MyASN pribadi Anda</span> (bersifat
              privat dan hanya bisa dilihat oleh Anda sendiri, bukan pengguna lain).
              {isGuest && ' Hasil dan pembahasan tetap tersimpan di perangkat ini; masuk atau daftar akun gratis bila ingin memindahkannya ke Profil MyASN pribadi.'}
            </p>
          </div>
        </div>
      </div>

      {compact && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="min-h-[34px] px-3 py-1 rounded-[var(--radius-xs)] border border-[var(--status-danger-border)] bg-[var(--surface-card)] text-xs font-bold text-[var(--status-danger-text)] hover:bg-[var(--surface-subtle)] cursor-pointer touch-manipulation whitespace-nowrap"
          >
            {expanded
              ? 'Sembunyikan Daftar Pelanggaran'
              : `Lihat Daftar Pelanggaran (${events.length || effectiveCount})`}
          </button>
        </div>
      )}

      {showList && (
        <div className="space-y-2 pt-0.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--status-danger-text)]">
            Daftar Dugaan Pelanggaran ({events.length || effectiveCount})
          </div>
          {events.length > 0 ? (
            <ol className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {events.map((ev, idx) => {
                const desc = describeIntegrityEvent(ev.eventType);
                const clock = formatEventTime(ev.createdAt);
                return (
                  <li
                    key={ev.id || `${ev.eventType}_${idx}`}
                    className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-[var(--text-primary)]">
                        #{idx + 1}. {desc.label}
                      </span>
                      {clock && (
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">{clock}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{desc.reason}</p>
                    {ev.detail && (
                      <div className="text-[11px] font-mono-num text-[var(--accent-text)] break-words">{ev.detail}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              Tercatat {effectiveCount} kali pelanggaran integritas (perpindahan tab/aplikasi, kehilangan fokus layar,
              atau pintasan yang diblokir) selama subtes Simulasi Penuh berlangsung.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
