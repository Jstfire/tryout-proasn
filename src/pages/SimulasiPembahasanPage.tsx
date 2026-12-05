import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatMinutesLabel, saveAttemptNonce } from '../lib/api';
import { resolveCompetencyGroup } from '../lib/reviewTaxonomy';
import type { ExamSet, FiguralSpec, SubtestMeta } from '../lib/types';
import { Listbox } from '../components/Listbox';
import { FiguralSvg } from '../components/FiguralSvg';
import { AlertTriangleIcon, CheckCircleIcon, ChevronLeftIcon, ChevronRightIcon } from '../components/Icons';

interface PembahasanQuestion {
  id: string;
  orderInSubtest: number;
  subCategory: string;
  competencyTag: string;
  questionType: string;
  stem: string;
  svgSpec: FiguralSpec | null;
  options: Array<{ key: string; text: string; svgSpec?: any }>;
  correctOption: string | null;
  optionWeights: Record<string, number | string> | null;
  explanation: string;
  sourceRef: string;
}

export const SimulasiPembahasanPage: React.FC = () => {
  const { user } = useAuth();
  const { setId = 'set_1' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const nav = useNavigate();

  const subtestId = searchParams.get('subtestId') || 'pot_tes1_matriks';
  const [examSet, setExamSet] = useState<ExamSet | null>(null);
  const [subtests, setSubtests] = useState<SubtestMeta[]>([]);
  const [activeSub, setActiveSub] = useState<SubtestMeta | null>(null);
  const [questions, setQuestions] = useState<PembahasanQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeExamAttemptId, setActiveExamAttemptId] = useState<string | null>(null);
  const [startingExam, setStartingExam] = useState(false);
  const [selectedCompKey, setSelectedCompKey] = useState('all');
  const pillStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const activeEl = pillStripRef.current?.querySelector<HTMLElement>('[data-active-pill="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [subtestId, subtests.length]);

  useEffect(() => {
    setSelectedCompKey('all');
    setLoading(true);
    setError('');
    setActiveExamAttemptId(null);
    apiFetch<{
      set: ExamSet;
      subtests: SubtestMeta[];
      activeSubtest: SubtestMeta;
      questions: PembahasanQuestion[];
    }>(`/api/sets/${encodeURIComponent(setId)}/pembahasan?subtestId=${encodeURIComponent(subtestId)}`)
      .then((res) => {
        setExamSet(res.set);
        setSubtests(res.subtests);
        setActiveSub(res.activeSubtest);
        setQuestions(res.questions);
      })
      .catch((e: any) => {
        setError(e.message || 'Gagal memuat pembahasan paket ini');
        if (e.code === 'ACTIVE_EXAM_BLOCK') {
          setActiveExamAttemptId('active');
        }
      })
      .finally(() => setLoading(false));
  }, [setId, subtestId]);

  const startRandomizedExam = async () => {
    setStartingExam(true);
    try {
      const res = await apiFetch<{ attemptId: string; sessionNonce: string }>('/api/attempts/start', {
        method: 'POST',
        body: JSON.stringify({ mode: 'simulasi_penuh', setId }),
      });
      saveAttemptNonce(res.attemptId, res.sessionNonce);
      nav(`/AsesmenProASN/exam/${res.attemptId}`);
    } catch (e: any) {
      setError(e.message || 'Gagal memulai simulasi');
    } finally {
      setStartingExam(false);
    }
  };

  if (activeExamAttemptId) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="surface-panel p-6 text-center space-y-4">
          <AlertTriangleIcon className="w-10 h-10 text-[var(--status-warning-text)] mx-auto" />
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Mode Pembahasan Langsung Dikunci Sementara
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Anda masih memiliki sesi Simulasi Penuh yang aktif untuk paket ini. Selesaikan simulasi terlebih dahulu untuk menjaga integritas asesmen.
          </p>
          <Link to="/AsesmenProASN/simulasi" className="btn btn-ink btn-sm">
            Kembali ke Daftar Simulasi
          </Link>
        </div>
      </div>
    );
  }

  const enrichedQuestions = useMemo(
    () =>
      questions.map((q, idx) => ({
        q,
        seqNum: idx + 1,
        compGroup: resolveCompetencyGroup({
          sectionCode: activeSub?.section_code,
          subCategory: q.subCategory,
          competencyTag: q.competencyTag,
        }),
      })),
    [questions, activeSub?.section_code]
  );

  const competencyOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of enrichedQuestions) {
      const prev = counts.get(entry.compGroup.key);
      if (prev) prev.count += 1;
      else counts.set(entry.compGroup.key, { label: entry.compGroup.label, count: 1 });
    }
    return [
      { value: 'all', label: 'Semua Kompetensi / Aspek', meta: `${enrichedQuestions.length} soal` },
      ...Array.from(counts.entries()).map(([k, v]) => ({
        value: k,
        label: v.label,
        meta: `${v.count} soal`,
      })),
    ];
  }, [enrichedQuestions]);

  const groupedQuestions = useMemo(() => {
    const filtered =
      selectedCompKey === 'all'
        ? enrichedQuestions
        : enrichedQuestions.filter((e) => e.compGroup.key === selectedCompKey);
    const map = new Map<string, { key: string; label: string; items: typeof enrichedQuestions }>();
    for (const entry of filtered) {
      let grp = map.get(entry.compGroup.key);
      if (!grp) {
        grp = { key: entry.compGroup.key, label: entry.compGroup.label, items: [] };
        map.set(entry.compGroup.key, grp);
      }
      grp.items.push(entry);
    }
    return Array.from(map.values());
  }, [enrichedQuestions, selectedCompKey]);

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5 page-stage-enter';

  return (
    <div className={containerCls}>
      <header className="pb-5 border-b border-[var(--border-subtle)] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Link to="/AsesmenProASN/simulasi" className="hover:text-[var(--text-primary)]">
              Simulasi Penuh
            </Link>
            <span>/</span>
            <span>Mode Belajar (Tanpa Skor Leaderboard)</span>
          </div>
          <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
            {examSet ? examSet.title : `Pembahasan ${setId.toUpperCase()}`}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Pelajari kunci jawaban, bobot SJT, dan pembahasan seluruh {examSet?.total_questions ?? 621} butir soal. Saat memulai mode ujian, urutan soal dan opsi diacak ulang.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 w-full md:w-auto shrink-0">
          <Link to="/AsesmenProASN/simulasi" className="btn btn-secondary btn-sm">
            Ganti Paket
          </Link>
          <button
            type="button"
            disabled={startingExam}
            onClick={startRandomizedExam}
            className="btn btn-primary btn-sm whitespace-nowrap"
          >
            {startingExam ? (
              'Menyiapkan...'
            ) : (
              <>
                <span className="sm:hidden">Mulai Kerjakan</span>
                <span className="hidden sm:inline">Mulai Kerjakan (Acak)</span>
              </>
            )}
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>
      </header>

      <section className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="font-semibold text-[var(--text-secondary)]">
            Pilih Subtes (1 - {subtests.length || 16})
          </span>
          {activeSub && (
            <span className="font-mono-num text-[var(--accent-text)] font-semibold">
              {activeSub.question_count} Soal - Alokasi {formatMinutesLabel(activeSub.duration_sec)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Geser daftar subtes ke kiri"
            onClick={() => pillStripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
            className="hidden sm:inline-flex w-9 h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center shrink-0"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>
          <div ref={pillStripRef} className="flex gap-1.5 overflow-x-auto pb-1.5 snap-x flex-1">
            {subtests.map((st, idx) => {
              const active = st.id === (activeSub?.id || subtestId);
              return (
                <button
                  key={st.id}
                  type="button"
                  data-active-pill={active ? 'true' : undefined}
                  onClick={() => setSearchParams({ subtestId: st.id })}
                  className={`snap-start min-h-[38px] px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border shrink-0 transition-colors duration-150 ${
                    active
                      ? 'bg-[var(--surface-ink)] text-[var(--text-on-ink)] border-[var(--surface-ink)]'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {idx + 1}. {st.title.split(':')[0]} ({st.question_count})
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Geser daftar subtes ke kanan"
            onClick={() => pillStripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
            className="hidden sm:inline-flex w-9 h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center shrink-0"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>
      </section>

      {!loading && competencyOptions.length > 2 && (
        <div className="surface-panel p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="w-full sm:max-w-md">
            <Listbox
              id="study-competency"
              label="Filter Kompetensi pada Subtes Ini"
              value={selectedCompKey}
              options={competencyOptions}
              onChange={setSelectedCompKey}
            />
          </div>
          <div className="text-xs font-mono-num text-[var(--text-muted)] sm:pb-2.5">
            Menampilkan {groupedQuestions.reduce((acc, g) => acc + g.items.length, 0)} dari {questions.length} butir soal
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] text-[var(--status-danger-text)] px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="surface-panel p-8 text-center text-sm font-medium text-[var(--text-muted)]">
          Memuat kunci jawaban dan pembahasan subtes...
        </div>
      ) : (
        <div className="space-y-6 w-full">
          {groupedQuestions.map((grp) => (
            <section key={grp.key} className="space-y-3.5">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--myasn-blue-text)]">
                  Kompetensi / Aspek: {grp.label}
                </span>
                <span className="font-mono-num text-[var(--text-muted)] font-semibold">
                  {grp.items.length} butir
                </span>
              </div>

              {grp.items.map(({ q, seqNum, compGroup }) => (
                <article key={q.id} className="surface-panel p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-[var(--text-muted)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num font-bold text-[var(--text-primary)]">
                        Soal #{seqNum}
                      </span>
                      <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                        {compGroup.label}
                      </span>
                      {compGroup.detailBadge && (
                        <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--myasn-blue-soft)] text-[11px] font-semibold text-[var(--myasn-blue-text)]">
                          {compGroup.detailBadge}
                        </span>
                      )}
                    </div>
                    <span>{q.sourceRef}</span>
                  </div>

                  {q.svgSpec && (
                    <FiguralSvg
                      spec={q.svgSpec}
                      className={q.svgSpec.kind === 'motif' ? 'w-32 h-32' : 'w-full max-w-lg'}
                    />
                  )}

                  <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                    {q.stem}
                  </p>

                  <div
                    className={
                      q.options.some((o) => o.svgSpec)
                        ? q.options.length === 6
                          ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'
                          : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
                        : 'grid grid-cols-1 sm:grid-cols-2 gap-2'
                    }
                  >
                    {q.options.map((o) => {
                      const isKey = q.correctOption === o.key;
                      const weight = q.optionWeights?.[o.key];
                      return (
                        <div
                          key={o.key}
                          className={`rounded-[var(--radius-sm)] border p-3 text-xs sm:text-sm flex items-start justify-between gap-2 ${
                            isKey
                              ? 'bg-[var(--status-success-soft)] border-[var(--status-success-border)] text-[var(--text-primary)] font-semibold'
                              : 'bg-[var(--surface-page)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <div className="flex-1">
                            {o.svgSpec ? (
                              <div className="flex flex-col items-center gap-1">
                                <FiguralSvg spec={o.svgSpec} className="w-20 h-20" />
                                <span className="font-mono-num">{o.key}</span>
                              </div>
                            ) : (
                              <span>
                                <strong className="mr-1.5 font-mono-num">{o.key}.</strong>
                                {o.text}
                              </span>
                            )}
                          </div>
                          <div className="shrink-0 flex items-center gap-1.5">
                            {weight !== undefined && weight !== '-' && (
                              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                                {typeof weight === 'number' && q.questionType === 'sjt'
                                  ? `Bobot ${weight}`
                                  : q.questionType === 'likert_dna'
                                  ? `Skor ${weight}`
                                  : `Dimensi ${String(weight)}`}
                              </span>
                            )}
                            {isKey && <CheckCircleIcon className="w-4 h-4 text-[var(--status-success-text)]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    <span className="font-bold text-[var(--text-primary)]">
                      {q.correctOption ? `Kunci Jawaban ${q.correctOption}: ` : 'Panduan Penilaian: '}
                    </span>
                    {q.explanation}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
