import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { MyAsnDetailReport, RiasecProfile, TalentDnaProfile } from '../lib/types';
import {
  JpmGauge,
  NineBoxTalentMatrix,
  RiasecHexagonChart,
  TalentDnaClusterBars,
} from '../components/MyAsnCharts';
import { MyAsnDetailKompetensi } from '../components/MyAsnDetailKompetensi';
import { FiguralSvg } from '../components/FiguralSvg';
import { AnimatedNumber, BurstConfetti } from '../components/MotionEffects';
import { CheckCircleIcon, ShieldCheckIcon, XCircleIcon } from '../components/Icons';

const POTENSI_LABELS: Record<string, string> = {
  figural_matriks: 'Matriks Figural 3x3',
  numerik: 'Numerik & Pola Angka',
  komparasi_angka: 'Komparasi Angka Cepat',
  figural_rotasi: 'Figural Rotasi',
  figural_pola: 'Figural Pola',
  verbal: 'Verbal & Logika',
  penalaran: 'Penalaran',
};

export const ResultReportPage: React.FC = () => {
  const { user } = useAuth();
  const { attemptId = '' } = useParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'myasn' | 'pembahasan'>('myasn');

  useEffect(() => {
    apiFetch(`/api/attempts/${attemptId}/result?review=1`)
      .then((res) => setData(res))
      .catch((e) => setError(e.message || 'Gagal memuat laporan hasil'))
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-sm font-medium text-[var(--text-muted)]">
        Menghitung rapor MyASN...
      </div>
    );
  }

  if (error || !data?.attempt) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="surface-panel p-6 text-center space-y-4">
          <h1 className="font-display text-lg font-bold text-[var(--status-danger-text)]">Laporan Tidak Dapat Diakses</h1>
          <p className="text-sm text-[var(--text-secondary)]">{error || 'Sesi tidak ditemukan'}</p>
          <Link to="/AsesmenProASN" className="btn btn-ink btn-sm">
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  const att = data.attempt;
  const isGuest: boolean = data.isGuest;
  const isOffline: boolean = Boolean(data.isOffline || attemptId.startsWith('off_att_'));
  const detail = att.detail as MyAsnDetailReport | null;
  const riasec = att.riasec as RiasecProfile | null;
  const talentDna = att.talentDna as TalentDnaProfile | null;
  const reviewItems: any[] = data.reviewItems || [];

  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 page-stage-enter';

  return (
    <div className={containerCls}>
      <header className="relative surface-panel border-t-2 border-t-[var(--accent-primary)] p-5 sm:p-6 space-y-4">
        <BurstConfetti triggerKey={att.scoreOverall !== null && att.scoreOverall >= 70 ? 1 : 0} variant="victory" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--accent-text)] uppercase tracking-wide">
                {att.mode.replace('_', ' ')}
              </span>
              {att.setId && (
                <>
                  <span>|</span>
                  <span className="font-mono-num uppercase">{att.setId}</span>
                </>
              )}
              <span>|</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Integritas: {att.integrityStatus}
              </span>
            </div>

            <h1 className="font-display text-[var(--text-h1)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
              Laporan Hasil Asesmen ProASN
            </h1>

            <p className="text-sm text-[var(--text-secondary)] font-mono-num">
              Terjawab {att.answeredCount} butir - Benar/Optimal {att.correctCount} - Total {att.pointsTotal} pts
            </p>
          </div>

          <div className="surface-subtle px-5 py-3.5 flex items-center gap-4 shrink-0">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Skor ProASN
              </div>
              <div className="text-3xl font-extrabold font-mono-num text-[var(--accent-text)] mt-0.5">
                {att.scoreOverall !== null ? <AnimatedNumber value={Math.round(att.scoreOverall)} suffix="%" durationMs={650} /> : 'Profil'}
              </div>
            </div>
          </div>
        </div>

        {isOffline ? (
          <div className="pt-3.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
            {data.syncedAt ? (
              <span className="text-[var(--accent-text)] font-medium">
                Hasil latihan offline ini sudah otomatis tersinkronisasi ke Profil MyASN & Leaderboard akun Anda.
              </span>
            ) : (
              <>
                <span className="text-[var(--text-secondary)]">
                  Sesi dikerjakan di Mode Offline. Hasil akan otomatis diunggah ke akun & Leaderboard saat perangkat kembali online dan login.
                </span>
                {isGuest && (
                  <Link to="/AsesmenProASN/login" className="btn btn-primary btn-sm shrink-0">
                    Login untuk Sinkronisasi
                  </Link>
                )}
              </>
            )}
          </div>
        ) : isGuest && (
          <div className="pt-3.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-[var(--text-secondary)]">
              Anda mengerjakan sebagai Guest. Buat akun gratis (tanpa verifikasi email) untuk menyimpan rapor MyASN dan masuk Leaderboard.
            </span>
            <Link to="/AsesmenProASN/register" className="btn btn-primary btn-sm shrink-0">
              Buat Akun Gratis
            </Link>
          </div>
        )}
      </header>

      <div role="tablist" aria-label="Tampilan laporan hasil" className="segmented-track grid grid-cols-2 w-full sm:w-fit sm:inline-flex">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'myasn'}
          onClick={() => setTab('myasn')}
          className="segmented-tab"
        >
          Rapor Profil MyASN
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pembahasan'}
          onClick={() => setTab('pembahasan')}
          className="segmented-tab"
        >
          Pembahasan Soal ({reviewItems.length})
        </button>
      </div>

      {tab === 'myasn' ? (
        <div className="space-y-5 enter-panel">
          {detail?.bknSummary && (
            <section aria-label="Ringkasan Capaian Layar Akhir ProASN" className="surface-panel p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  Ringkasan Capaian (Skala Layar Akhir ProASN BKN)
                </h2>
                <span className="text-xs text-[var(--text-muted)]">Integrasi MyASN dalam 2x24 jam pada tes resmi</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Tes Potensi</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.potensiScale40 !== null ? `${detail.bknSummary.potensiScale40} / 40` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.potensiCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Mansoskul</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.mansoskulScale36 !== null ? `${detail.bknSummary.mansoskulScale36} / 36` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.mansoskulCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Literasi Digital</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {detail.bknSummary.litdigScale12 !== null ? `${detail.bknSummary.litdigScale12} / 12` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--accent-text)]">
                    {detail.bknSummary.litdigCategory || 'Belum diisi'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Tripatha Karir ASN</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {riasec ? riasec.hollandCode : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Kode Dominan R/I/A/S/E/C
                  </div>
                </div>
                <div className="col-span-2 lg:col-span-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-page)] p-3 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">Hasil Talent DNA</div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {talentDna ? `${talentDna.totalTalentsMeasured} Talenta` : '-'}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    10 Teratas | 5 Terbawah
                  </div>
                </div>
              </div>
            </section>
          )}

          {detail && (
            <MyAsnDetailKompetensi
              detail={detail}
              riasec={riasec}
              activityTitle={`Profiling Talenta ProASN - ${(att.setId || att.mode.replace('_', ' ')).toUpperCase()}`}
              yearLabel={att.finishedAt ? String(new Date(att.finishedAt).getFullYear()) : '2026'}
              jpmPercent={att.jpmPercent}
            />
          )}

          {att.scoreOverall !== null && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between gap-4">
                <JpmGauge percent={att.jpmPercent} category={att.jpmCategory} />
                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] pt-3.5 border-t border-[var(--border-subtle)] text-center">
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Potensi</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scorePotensi !== null ? `${att.scorePotensi}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Mansoskul</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scoreMansoskul !== null ? `${att.scoreMansoskul}%` : '-'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">Lit. Digital</div>
                    <div className="text-lg font-extrabold font-mono-num text-[var(--text-primary)] mt-0.5">
                      {att.scoreLiterasi !== null ? `${att.scoreLiterasi}%` : '-'}
                    </div>
                  </div>
                </div>
                {detail?.potensiPsychogram?.some((p) => p.count > 0) && (
                  <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Psikogram Potensi (Skala 1 - 5)
                    </div>
                    {detail.potensiPsychogram
                      .filter((p) => p.count > 0)
                      .map((p) => (
                        <div key={p.key} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-[var(--text-secondary)]">
                              {POTENSI_LABELS[p.key] || p.key.replace('_', ' ')}
                            </span>
                            <span className="font-mono-num text-[var(--text-primary)]">
                              {p.scale5} / 5 ({p.pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent-primary)] rounded-full"
                              style={{ width: `${Math.min(100, p.pct ?? 0)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 surface-panel p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Pemetaan 9 Kotak Manajemen Talenta
                  </h2>
                  <span className="text-xs font-medium text-[var(--text-muted)]">Skema Manajemen Talenta BKN</span>
                </div>
                <NineBoxTalentMatrix
                  activeBox={att.nineBoxPos}
                  scorePotensi={att.scorePotensi}
                  scoreMansoskul={att.scoreMansoskul}
                  scoreOverall={att.scoreOverall}
                />
              </div>
            </div>
          )}

          {(riasec || talentDna) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {riasec && (
                <div className="lg:col-span-6 surface-panel p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Tripatha Karier & RIASEC
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-mono-num font-bold">
                      Kode: {riasec.hollandCode}
                    </span>
                  </div>
                  <RiasecHexagonChart riasec={riasec} />
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {riasec.topDimensions.map((d) => (
                      <div key={d.code} className="py-2 text-xs">
                        <div className="font-bold text-[var(--text-primary)]">
                          {d.code} - {d.name} ({d.pct}%)
                        </div>
                        <p className="text-[var(--text-secondary)] mt-0.5">{d.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {talentDna && (
                <div className="lg:col-span-6 surface-panel p-5 space-y-4">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Talent DNA ({talentDna.totalTalentsMeasured} Bakat Terukur)
                  </h2>
                  <TalentDnaClusterBars talentDna={talentDna} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <div>
                      <div className="text-xs font-bold text-[var(--status-success-text)] mb-1.5">
                        Top 10 Talenta Dominan
                      </div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {talentDna.top10.map((t, i) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="text-[var(--text-primary)] truncate">
                              {i + 1}. {t.label}
                            </span>
                            <span className="font-mono-num font-bold text-[var(--status-success-text)] shrink-0">
                              {t.score}%
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--status-warning-text)] mb-1.5">
                        Bottom 5 Area Rentan
                      </div>
                      <ol className="divide-y divide-[var(--border-subtle)] text-xs">
                        {talentDna.bottom5.map((t, i) => (
                          <li key={t.code} className="py-1 flex justify-between gap-2">
                            <span className="text-[var(--text-primary)] truncate">
                              {i + 1}. {t.label}
                            </span>
                            <span className="font-mono-num font-bold text-[var(--status-warning-text)] shrink-0">
                              {t.score}%
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 max-w-4xl enter-panel">
          {reviewItems.length === 0 ? (
            <div className="surface-panel p-8 text-center text-sm text-[var(--text-muted)]">
              Belum ada soal yang terjawab pada sesi ini.
            </div>
          ) : (
            reviewItems.map((it, idx) => (
              <article key={it.questionId + idx} className="surface-panel p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                  <span className="font-mono-num font-bold text-[var(--text-primary)]">
                    #{idx + 1} - {it.subCategory.replace('_', ' ')}
                  </span>
                  {it.questionType === 'riasec_pair' || it.questionType === 'likert_dna' ? (
                    <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-info-soft)] text-[var(--status-info-text)] font-semibold">
                      Pilihan Anda: {it.selectedDisplayKey || '-'}
                    </span>
                  ) : it.isCorrect ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-success-soft)] text-[var(--status-success-text)] font-semibold">
                      <CheckCircleIcon className="w-3.5 h-3.5" /> Benar ({it.selectedDisplayKey})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] font-semibold">
                      <XCircleIcon className="w-3.5 h-3.5" /> Anda: {it.selectedDisplayKey || '-'} | Kunci: {it.correctDisplayKey}
                    </span>
                  )}
                </div>

                {it.svgSpec && (
                  <FiguralSvg
                    spec={it.svgSpec}
                    className={it.svgSpec.kind === 'motif' ? 'w-32 h-32' : 'w-full max-w-lg'}
                  />
                )}

                <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                  {it.stem}
                </p>

                <div
                  className={
                    it.options.some((o: any) => o.svgSpec)
                      ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs'
                      : 'grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs'
                  }
                >
                  {it.options.map((o: any) => (
                    <div
                      key={o.key}
                      className={`p-2.5 rounded-[var(--radius-sm)] border ${
                        o.key === it.correctDisplayKey
                          ? 'bg-[var(--status-success-soft)] border-[var(--status-success-border)] font-semibold text-[var(--text-primary)]'
                          : o.key === it.selectedDisplayKey
                          ? 'bg-[var(--status-warning-soft)] border-[var(--status-warning-border)] font-semibold text-[var(--text-primary)]'
                          : 'bg-[var(--surface-page)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {o.svgSpec ? (
                        <div className="flex flex-col items-center gap-1">
                          <FiguralSvg spec={o.svgSpec} className="w-20 h-20" />
                          <span className="font-mono-num">{o.key}</span>
                        </div>
                      ) : (
                        <span>
                          <strong className="font-mono-num mr-1">{o.key}.</strong>
                          {o.text}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  <span className="font-bold text-[var(--text-primary)]">Pembahasan: </span>
                  {it.explanation}
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
};
