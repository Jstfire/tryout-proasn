import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGuest } from '../context/GuestContext';
import { apiFetch, formatMinutesLabel } from '../lib/api';
import type { SubtestMeta } from '../lib/types';

export const SubtesDrillPage: React.FC = () => {
  const { user } = useAuth();
  const { requestStartAttempt } = useGuest();
  const [subtests, setSubtests] = useState<SubtestMeta[]>([]);
  const [launching, setLaunching] = useState<string | null>(null);
  const [error, setError] = useState('');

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

      {error && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div style={{ '--stagger-i': 0 } as React.CSSProperties} className="surface-panel border-t-2 border-t-[var(--accent-primary)] p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="text-xs font-mono-num font-semibold text-[var(--accent-text)]">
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

        <div style={{ '--stagger-i': 1 } as React.CSSProperties} className="surface-panel border-t-2 border-t-[var(--myasn-blue)] p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="text-xs font-mono-num font-semibold text-[var(--myasn-blue-text)]">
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

        <div style={{ '--stagger-i': 2 } as React.CSSProperties} className="surface-panel border-t-2 border-t-[var(--game-gold)] p-5 flex flex-col justify-between gap-4 card-lift stagger-item">
          <div className="space-y-1.5">
            <span className="text-xs font-mono-num font-semibold text-[var(--status-warning-text)]">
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
                {list.map((st) => (
                  <div
                    key={st.id}
                    className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row transition-colors duration-100"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{st.title}</span>
                        <span className="text-xs font-mono-num text-[var(--text-muted)]">
                          {st.question_count} soal ({formatMinutesLabel(st.duration_sec)} resmi)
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
                        className="btn btn-ink btn-sm"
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
                        className="btn btn-secondary btn-sm"
                      >
                        {launching === `fc_${st.id}` ? 'Menyiapkan...' : 'Flash Card'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
