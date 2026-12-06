import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGuest } from '../context/GuestContext';
import { apiFetch, formatMinutesLabel, saveAttemptNonce } from '../lib/api';
import { getFlashcardCardDurationSec } from '../../worker/lib/mode_timing';
import type { SubtestMeta } from '../lib/types';

const SUBTES_MODE_LABELS: Record<string, string> = {
  simulasi_penuh: 'Simulasi Penuh',
  flashcard: 'Flash Card',
  blitz_sprint: 'Blitz Sprint',
  subtes_drill: 'Drill Subtes',
  review_salah: 'Review Salah',
};

export const SubtesDrillPage: React.FC = () => {
  const { user } = useAuth();
  const { localAttempts, requestStartAttempt } = useGuest();
  const nav = useNavigate();
  const [subtests, setSubtests] = useState<SubtestMeta[]>([]);
  const [launching, setLaunching] = useState<string | null>(null);
  const [error, setError] = useState('');

  const practiceLocalAttempts = useMemo(
    () => localAttempts.filter((a) => a.mode !== 'simulasi_penuh'),
    [localAttempts]
  );

  const resumeLocalPractice = async (attId: string) => {
    try {
      const res = await apiFetch<{ status: string; sessionNonce?: string }>(`/api/attempts/${attId}/resume`, {
        method: 'POST',
      });
      if (res.status === 'completed') {
        nav(`/AsesmenProASN/hasil/${attId}`);
        return;
      }
      if (res.sessionNonce) saveAttemptNonce(attId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${attId}`);
    } catch (e: any) {
      setError(e.message || 'Gagal melanjutkan sesi');
    }
  };

  useEffect(() => {
    apiFetch<{ subtests: SubtestMeta[] }>('/api/sets')
      .then((res) => setSubtests(res.subtests))
      .catch((e) => setError(e.message));
  }, []);

  const startMode = async (
    mode: 'subtes_drill' | 'flashcard' | 'blitz_sprint',
    sectionOrSubtest?: string,
    questionCount?: number,
    tag = '',
    title?: string
  ) => {
    setError('');
    setLaunching(tag || mode);
    try {
      await requestStartAttempt({
        mode,
        sectionOrSubtest,
        questionCount,
        title,
        onError: (msg) => setError(msg),
      });
    } finally {
      setLaunching(null);
    }
  };

  const grouped = useMemo(() => {
    const groups = new Map<string, SubtestMeta[]>();
    for (const st of subtests) {
      const list = groups.get(st.section_title) || [];
      list.push(st);
      groups.set(st.section_title, list);
    }
    return Array.from(groups.entries());
  }, [subtests]);

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  return (
    <div className={containerCls}>
      <header className="space-y-1.5 max-w-3xl">
        <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
          Drill Subtes & Instrumen Profil Karier
        </h1>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          Latih salah satu subtes secara fokus atau kerjakan instrumen Tripatha Karier (RIASEC) dan Talent DNA secara terpisah untuk melengkapi profil MyASN Anda.
        </p>
      </header>

      {!user && (
        <section
          aria-label="Info penyimpanan lokal Mode Guest"
          className="surface-panel border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-bold text-[var(--accent-text)]">
                Mode Guest: Hasil Drill Subtes, Blitz Sprint &amp; Flash Card Tersimpan Sementara di Perangkat
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Sesi latihan Anda tetap dapat dibuka kembali dari perangkat ini. Masuk/daftar akun agar seluruh hasil &amp; profil RIASEC/Talent DNA tersimpan permanen di Profil MyASN dan masuk Leaderboard Akun Login.
              </p>
            </div>
            <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm shrink-0 w-fit">
              Login &amp; Simpan Hasil
            </Link>
          </div>
          {practiceLocalAttempts.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--surface-card)]">
              {practiceLocalAttempts.slice(0, 3).map((a) => (
                <div key={a.attemptId} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <span>{SUBTES_MODE_LABELS[a.mode] || a.mode}</span>
                      {a.subtestFilter && a.subtestFilter !== 'all' && (
                        <span className="text-[var(--text-muted)] font-normal">({a.subtestFilter.replace(/_/g, ' ')})</span>
                      )}
                      {a.attemptId.startsWith('off_att_') && (
                        <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-info-soft)] text-[10px] font-semibold text-[var(--status-info-text)] whitespace-nowrap shrink-0">
                          Offline
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                      {a.status === 'completed'
                        ? `${a.scoreOverall !== null && a.scoreOverall !== undefined ? `Skor ${Math.round(a.scoreOverall)}%` : 'Profil'} - ${a.pointsTotal ?? 0} pts`
                        : a.status === 'abandoned'
                        ? 'Diarsipkan (0 dijawab)'
                        : 'Sesi aktif di perangkat ini'}
                    </div>
                  </div>
                  {a.status === 'completed' ? (
                    <Link to={`/AsesmenProASN/hasil/${a.attemptId}`} className="btn btn-secondary btn-sm shrink-0 whitespace-nowrap">
                      Lihat Hasil
                    </Link>
                  ) : a.status === 'abandoned' ? (
                    <Link to={`/AsesmenProASN/hasil/${a.attemptId}`} className="btn btn-muted btn-sm shrink-0 whitespace-nowrap">
                      Rapor Arsip
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void resumeLocalPractice(a.attemptId)}
                      className="btn btn-ink btn-sm shrink-0 whitespace-nowrap"
                    >
                      Lanjutkan
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {error && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div style={{ '--stagger-i': 0 } as React.CSSProperties} className="surface-panel p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-xs font-mono-num font-semibold text-[var(--accent-text)]">
              168 Butir - Pemetaan Minat &amp; Keterampilan
            </span>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Tripatha Karier (RIASEC)
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Menghasilkan grafik heksagon RIASEC, kode 3 huruf (mis. SIE), dan preferensi 3 jalur karier ASN sesuai format 48-48-60-12 BKN.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={launching === 'tripatha'}
              onClick={() => startMode('subtes_drill', 'tripatha', 168, 'tripatha', 'Tripatha Karier (RIASEC) - 168 Butir')}
              className="btn btn-primary btn-sm w-full"
            >
              {launching === 'tripatha' ? 'Memuat...' : 'Mulai Tes (168)'}
            </button>
            <button
              type="button"
              disabled={launching === 'fc_tripatha'}
              onClick={() => startMode('flashcard', 'tripatha', 168, 'fc_tripatha', 'Flash Card Tripatha Karier')}
              className="btn btn-secondary btn-sm w-full"
            >
              {launching === 'fc_tripatha' ? 'Menyiapkan...' : 'Flash Card'}
            </button>
          </div>
        </div>

        <div style={{ '--stagger-i': 1 } as React.CSSProperties} className="surface-panel p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue-soft)] text-xs font-mono-num font-semibold text-[var(--myasn-blue-text)]">
              90 Butir - 45 Bakat Alami
            </span>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Talent DNA Lengkap
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Memetakan klaster Drive, Network, Action serta Top 10 Bakat Dominan dan Bottom 5 Area Rentan.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={launching === 'talent_dna'}
              onClick={() => startMode('subtes_drill', 'talent_dna', 90, 'talent_dna', 'Talent DNA Lengkap (90 Butir)')}
              className="btn btn-ink btn-sm w-full"
            >
              {launching === 'talent_dna' ? 'Memuat...' : 'Mulai Tes (90)'}
            </button>
            <button
              type="button"
              disabled={launching === 'fc_talent_dna'}
              onClick={() => startMode('flashcard', 'talent_dna', 90, 'fc_talent_dna', 'Flash Card Talent DNA')}
              className="btn btn-secondary btn-sm w-full"
            >
              {launching === 'fc_talent_dna' ? 'Menyiapkan...' : 'Flash Card'}
            </button>
          </div>
        </div>

        <div style={{ '--stagger-i': 2 } as React.CSSProperties} className="md:col-span-2 lg:col-span-1 surface-panel p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-warning-soft)] text-xs font-mono-num font-semibold text-[var(--status-warning-text)]">
              25 Soal - 5 x 5 Cepat
            </span>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Blitz Sprint Adaptasi
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Latihan intensif perpindahan 5 jenis subtes agar tidak kehilangan tempo saat pergantian sesi resmi.
            </p>
          </div>
          <button
            type="button"
            disabled={launching === 'blitz'}
            onClick={() => startMode('blitz_sprint', undefined, undefined, 'blitz', 'Blitz Sprint Adaptasi (25 Soal)')}
            className="btn btn-secondary btn-sm w-full"
          >
            {launching === 'blitz' ? 'Memulai...' : 'Mulai Blitz Sprint'}
          </button>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[var(--text-h2)] font-bold text-[var(--text-primary)]">
          Daftar {subtests.length || 16} Subtes Individual
        </h2>

        <div className="space-y-5">
          {grouped.map(([sectionTitle, list]) => (
            <div key={sectionTitle} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
                {sectionTitle}
              </h3>
              <div className="surface-panel divide-y divide-[var(--border-subtle)] overflow-hidden">
                {list.map((st) => {
                  const fcSec = getFlashcardCardDurationSec(st);
                  return (
                  <div
                    key={st.id}
                    className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row transition-colors duration-100"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{st.title}</span>
                        <span className="text-xs font-mono-num text-[var(--text-muted)]">
                          {st.question_count} soal ({formatMinutesLabel(st.duration_sec)} resmi | ~{fcSec} dtk/soal)
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {st.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={launching === `drill_${st.id}`}
                        onClick={() =>
                          startMode(
                            'subtes_drill',
                            st.id,
                            Math.min(20, st.question_count),
                            `drill_${st.id}`,
                            `Drill Subtes: ${st.title}`
                          )
                        }
                        className="btn btn-ink btn-sm whitespace-nowrap sm:min-w-[116px]"
                      >
                        Drill {Math.min(20, st.question_count)} Soal
                      </button>
                      <button
                        type="button"
                        disabled={launching === `fc_${st.id}`}
                        onClick={() =>
                          startMode(
                            'flashcard',
                            st.id,
                            Math.min(30, st.question_count),
                            `fc_${st.id}`,
                            `Flash Card: ${st.title}`
                          )
                        }
                        className="btn btn-secondary btn-sm whitespace-nowrap sm:min-w-[136px]"
                      >
                        {launching === `fc_${st.id}` ? 'Menyiapkan...' : `Flash (${fcSec}s/soal)`}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
